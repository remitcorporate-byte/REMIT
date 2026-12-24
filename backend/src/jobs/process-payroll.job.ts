import { prisma } from '../lib/prisma';
import { paystackService } from '../services/paystack.service';
import { notificationService } from '../services/notification.service';
import { generatePayrollTransferReference } from '../utils/formatters';
import { getNextPaymentDate } from '../utils/dateHelpers';
import { auditService } from '../services/audit.service';
import { decryptField } from '../utils/crypto';
import { classifyTransferError } from '../utils/transferErrors';
import { walletCost } from '../payroll/payrollMoney';
import { releaseFunds } from '../services/walletReservation';


interface ProcessPayrollData {
  payrollId: string;
  companyId: string;
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

function getErrorDetail(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof error.response === 'object' &&
    error.response !== null &&
    'data' in error.response
  ) {
    return error.response.data;
  }

  return getErrorMessage(error);
}

const WAITING_FOR_PAYSTACK = 'Waiting for enough money in the Paystack balance';

/**
 * Wallet money and the Paystack balance are different things: deposits take time
 * to settle, and payouts can move them to a bank. Starting a run Paystack cannot
 * cover would pay some people and reject the rest, so the whole run waits, with
 * its money still reserved, and the scheduler tries again.
 */
async function holdForPaystackBalance(payrollId: string, companyId: string): Promise<boolean> {
  const due = await prisma.payroll.findFirst({
    where: { id: payrollId, companyId, status: 'SCHEDULED', scheduledDate: { lte: new Date() } },
    select: { failureReason: true, payrollEmployees: { where: { status: 'PENDING' }, select: { amount: true } } },
  });
  if (!due) return false;

  const feePerTransfer = Number(process.env.PAYSTACK_TRANSFER_FEE_ALLOWANCE_KOBO || 10_000);
  const needed = due.payrollEmployees.reduce((sum, row) => sum + row.amount + feePerTransfer, 0);
  try {
    const available = await paystackService.availableBalance();
    if (available >= needed) return false;
    console.error(`[ProcessPayroll] Payroll ${payrollId} is on hold: needs ${needed} kobo in Paystack, has ${available}. Top up the Paystack balance.`);
  } catch (error) {
    console.error(`[ProcessPayroll] Payroll ${payrollId} is on hold: Paystack balance check failed:`, getErrorMessage(error));
  }

  // Tell people once, not on every scheduler pass.
  const first = await prisma.payroll.updateMany({
    where: { id: payrollId, status: 'SCHEDULED', OR: [{ failureReason: null }, { failureReason: { not: WAITING_FOR_PAYSTACK } }] },
    data: { failureReason: WAITING_FOR_PAYSTACK },
  });
  if (first.count === 1) {
    await auditService.record({ companyId, action: 'PAYROLL_ON_HOLD', entityType: 'Payroll', entityId: payrollId, metadata: { needed } });
    await notificationService.notifyCompanyAdmins({
      companyId,
      type: 'PAYROLL_SCHEDULED',
      title: 'Payroll delayed',
      message: 'Your payroll is approved and its money is still set aside, but Paystack cannot send it yet. Nobody has been paid. We will keep trying automatically.',
    });
  }
  return true;
}

export async function processPayroll(data: ProcessPayrollData) {
  const { payrollId, companyId } = data;

  const active = await prisma.company.findUnique({ where: { id: companyId }, select: { isActive: true } });
  if (!active?.isActive) { console.log(`[ProcessPayroll] Skipping suspended company ${companyId}`); return; }

  if (await holdForPaystackBalance(payrollId, companyId)) return;

  console.log(`[ProcessPayroll] Starting payroll ${payrollId}`);

  try {
    const started = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const claim = await tx.payroll.updateMany({
        where: {
          id: payrollId,
          companyId,
          status: 'SCHEDULED',
          scheduledDate: { lte: now },
          company: { isActive: true },
        },
        data: {
          status: 'PROCESSING',
          processingStartedAt: now,
          processingHeartbeatAt: now,
          processingAttempt: { increment: 1 },
          failureReason: null,
        },
      });

      if (claim.count !== 1) {
        console.log(`[ProcessPayroll] Payroll ${payrollId} was already claimed or is not due`);
        return false;
      }

      const payroll = await tx.payroll.findUnique({
        where: { id: payrollId },
        include: {
          payrollEmployees: {
            where: { status: 'PENDING' },
            select: { amount: true, serviceFee: true },
          },
        },
      });

      if (!payroll) {
        throw new Error('Payroll not found');
      }

      const pendingAmount = walletCost(payroll.payrollEmployees);

      if (!payroll.reservationReleasedAt) {
        await releaseFunds(tx, companyId, pendingAmount);

        await tx.payroll.update({
          where: { id: payrollId },
          data: { reservationReleasedAt: now },
        });
      }

      return true;
    });

    if (!started) return;

    // Get payroll with employees
    const payroll = await prisma.payroll.findUnique({
      where: { id: payrollId },
      include: {
        payrollEmployees: {
          where: { status: 'PENDING' },
          include: { employee: true },
        },
      },
    });

    if (!payroll) {
      throw new Error('Payroll not found');
    }

    const pendingAmount = walletCost(payroll.payrollEmployees);

    if (pendingAmount === 0) {
      await prisma.payroll.update({
        where: { id: payrollId },
        data: { status: 'COMPLETED', processedDate: new Date() },
      });
      return;
    }

    // Check wallet balance
    const wallet = await prisma.wallet.findUnique({
      where: { companyId },
    });

    const availableBalance = wallet ? wallet.balance - wallet.reservedBalance : 0;

    if (!wallet || availableBalance < pendingAmount) {
      throw new Error(
        `Insufficient balance. Required: ${pendingAmount}, Available: ${availableBalance}`
      );
    }

    let successCount = 0;
    let failCount = 0;
    let unknownCount = 0;
    let otpCount = 0;

    // Process each employee
    for (const pe of payroll.payrollEmployees) {
      const employee = pe.employee;

      try {
        await heartbeatPayroll(payrollId);
        console.log(`[ProcessPayroll] Processing employee: ${employee.firstName} ${employee.lastName} (${employee.id})`);

        const accountNumber = decryptField(employee.accountNumber);

        // Ensure employee has a Paystack recipient code
        let recipientCode: string = employee.paystackRecipientCode || '';
        if (!recipientCode) {
          console.log(`[ProcessPayroll] Creating Paystack recipient for ${employee.id}...`);
          const recipient = await paystackService.createTransferRecipient({
            name: employee.accountName,
            accountNumber,
            bankCode: employee.bankCode,
          });
          recipientCode = recipient.data.recipient_code;
          console.log(`[ProcessPayroll] Recipient created: ${recipientCode}`);

          // Only save it if the bank details have not been changed in the meantime.
          await prisma.employee.updateMany({
            where: { id: employee.id, accountNumber: employee.accountNumber, bankCode: employee.bankCode },
            data: { paystackRecipientCode: recipientCode },
          });
        }

        const deterministicReference = generatePayrollTransferReference(pe.id);
        console.log(`[ProcessPayroll] Initiating transfer with reference: ${deterministicReference}`);

        // Reuse the row and reference on retries. A pending row means the wallet
        // was already debited and must never be debited again.
        const transaction = await prisma.$transaction(async (tx) => {
          const existing = await tx.transaction.findUnique({
            where: { payrollEmployeeId: pe.id },
          });

          if (existing?.status === 'SUCCESS') {
            await tx.payrollEmployee.update({ where: { id: pe.id }, data: { status: 'SUCCESS' } });
            return existing;
          }
          if (existing?.status === 'PENDING') return existing;

          const debited = await tx.wallet.updateMany({
            where: { id: wallet.id, balance: { gte: pe.amount + pe.serviceFee } },
            data: { balance: { decrement: pe.amount + pe.serviceFee } },
          });
          if (debited.count !== 1) throw new Error(`Insufficient balance for employee ${employee.id}`);

          if (existing) {
            return tx.transaction.update({
              where: { id: existing.id },
              data: {
                status: 'PENDING',
                // Paystack will not reuse a reference it has already processed, so a
                // transfer it knows about needs a new one. If it never confirmed one,
                // keep the reference: a duplicate is then refused, not paid twice.
                paystackReference: existing.paystackTransferId
                  ? `${deterministicReference.slice(0, 44)}_r${payroll.processingAttempt}`
                  : existing.paystackReference || deterministicReference,
                paystackTransferId: null,
                reconciliationAttempt: 0,
                reconciliationStartedAt: null,
                reconciliationCheckedAt: null,
                reconciliationError: null,
              },
            });
          }

          return tx.transaction.create({
            data: {
              companyId,
              walletId: wallet.id,
              employeeId: employee.id,
              payrollEmployeeId: pe.id,
              type: 'PAYROLL_DEBIT',
              amount: pe.amount,
              fee: pe.serviceFee,
              status: 'PENDING',
              description: `Payroll payment to ${employee.firstName} ${employee.lastName}`,
              paystackReference: deterministicReference,
            },
          });
        });

        // Preserve a legacy pending reference if one already exists; new rows
        // always use the deterministic payroll-employee reference.
        const reference = transaction.paystackReference || deterministicReference;

        if (transaction.status === 'SUCCESS') {
          successCount++;
          continue;
        }
        if (transaction.paystackTransferId) {
          // Paystack returned a transfer code previously; reconciliation owns
          // this pending provider state and we must not submit it twice.
          unknownCount++;
          continue;
        }

        // Initiate Paystack transfer
        console.log(`[ProcessPayroll] Sending Paystack transfer request...`);
        try {
          const transferResponse = await paystackService.initiateTransfer({
            amount: pe.amount,
            recipientCode,
            reason: `Salary payment - ${employee.firstName} ${employee.lastName}`,
            reference,
          });

          if (transferResponse?.status === false) {
            const rejected = new Error(transferResponse.message || 'Paystack rejected transfer');
            Object.assign(rejected, { response: { status: 400, data: transferResponse } });
            throw rejected;
          }

          const transferCode = transferResponse?.data?.transfer_code;
          if (transferCode) {
            await prisma.transaction.updateMany({
              where: { id: transaction.id, status: 'PENDING' },
              data: { paystackTransferId: transferCode },
            });
          }

          if (String(transferResponse?.data?.status || '').toLowerCase() === 'otp') {
            // Accepted but not sent: Paystack wants a person to type a code.
            otpCount++;
            await prisma.transaction.updateMany({
              where: { id: transaction.id, status: 'PENDING' },
              data: { reconciliationError: 'Paystack is holding this transfer for a one-time code' },
            });
          }

          if (process.env.USE_PAYSTACK_MOCK === 'true') {
            await prisma.$transaction(async (tx) => {
              await tx.transaction.updateMany({
                where: { id: transaction.id, status: 'PENDING' },
                data: { status: 'SUCCESS', paystackTransferId: `TRF_mock_${Date.now()}` },
              });
              await tx.payrollEmployee.update({
                where: { id: pe.id },
                data: { status: 'SUCCESS' },
              });
              await tx.employee.update({
                where: { id: employee.id },
                data: {
                  nextPaymentDate: getNextPaymentDate(new Date(), employee.paymentFrequency),
                },
              });
            });
          }
        } catch (transferError: unknown) {
          console.error(
            `[ProcessPayroll] Transfer call failed for ${employee.id}:`,
            getErrorDetail(transferError)
          );

          if (classifyTransferError(transferError) === 'definitive') {
            // A code made with the test key is unknown to the live key. Forget it so
            // a retry makes a fresh one from the saved bank details.
            if (/recipient/i.test(JSON.stringify(getErrorDetail(transferError)) || '')) {
              await prisma.employee.updateMany({
                where: { id: employee.id, paystackRecipientCode: recipientCode },
                data: { paystackRecipientCode: null },
              });
            }
            await prisma.$transaction(async (tx) => {
              const transition = await tx.transaction.updateMany({
                where: { id: transaction.id, status: 'PENDING' },
                data: { status: 'FAILED', reconciliationCheckedAt: new Date() },
              });
              if (transition.count !== 1) return;
              await tx.wallet.update({
                where: { id: wallet.id },
                data: { balance: { increment: pe.amount + pe.serviceFee } },
              });
              await tx.transaction.create({
                data: {
                  companyId,
                  walletId: wallet.id,
                  employeeId: employee.id,
                  type: 'REFUND',
                  amount: pe.amount,
                  fee: pe.serviceFee,
                  status: 'SUCCESS',
                  description: `Refund for rejected transfer: ${reference}`,
                },
              });
              await tx.payrollEmployee.update({ where: { id: pe.id }, data: { status: 'FAILED' } });
            });
            throw transferError;
          }

          // Timeouts, network failures, 5xx responses, and unknown responses
          // remain pending for transfer reconciliation. Keep one deterministic
          // transfer per row.
          // TODO: Paystack bulk transfers remain optional and are intentionally not implemented.
          await prisma.transaction.updateMany({
            where: { id: transaction.id, status: 'PENDING' },
            data: {
              reconciliationStartedAt: null,
              reconciliationCheckedAt: null,
              reconciliationError: getErrorMessage(transferError),
            },
          });
          unknownCount++;
          continue;
        }

        console.log(`[ProcessPayroll] Transfer initiated successfully for ${employee.id}`);
        await heartbeatPayroll(payrollId);

        successCount++;
      } catch (error: unknown) {
        console.error(
          `[ProcessPayroll] Failed for employee ${employee.id}:`,
          getErrorDetail(error)
        );
        const latest = await prisma.payrollEmployee.findUnique({
          where: { id: pe.id },
          select: { status: true },
        });

        if (latest?.status === 'PENDING') {
          await prisma.payrollEmployee.update({
            where: { id: pe.id },
            data: { status: 'FAILED' },
          });
        }

        failCount++;
      }
    }

    if (otpCount > 0) {
      console.error(`[ProcessPayroll] ${otpCount} transfers in payroll ${payrollId} are held for OTP. Turn off "Confirm transfers before sending" in the Paystack dashboard, then finalize these transfers there.`);
    }

    const remainingPending = await prisma.payrollEmployee.count({
      where: { payrollId, status: 'PENDING' },
    });
    const finalStatus = remainingPending > 0 ? 'PROCESSING' : failCount > 0 ? 'FAILED' : 'COMPLETED';

    await prisma.payroll.update({
      where: { id: payrollId },
      data: {
        status: finalStatus,
        ...(finalStatus !== 'PROCESSING' && { processedDate: new Date() }),
        processingHeartbeatAt: null,
        failureReason: failCount > 0 ? `${failCount} employee transfer${failCount === 1 ? '' : 's'} failed` : otpCount > 0 ? `${otpCount} transfer${otpCount === 1 ? ' is' : 's are'} waiting for confirmation at Paystack` : unknownCount > 0 ? `${unknownCount} employee transfer${unknownCount === 1 ? ' needs' : 's need'} reconciliation` : null,
      },
    });

    await auditService.record({
      companyId,
      action: 'PAYROLL_PROCESSING_FINISHED',
      entityType: 'Payroll',
      entityId: payrollId,
      metadata: { successCount, failCount, finalStatus },
    });

    const notifType =
      finalStatus === 'FAILED'
        ? 'PAYROLL_FAILED'
        : finalStatus === 'COMPLETED'
          ? 'PAYROLL_COMPLETED'
          : 'PAYROLL_SCHEDULED';
    const title =
      finalStatus === 'FAILED'
        ? 'Payroll Failed'
        : finalStatus === 'COMPLETED'
          ? 'Payroll Completed'
          : 'Payroll Transfers Initiated';
    const message =
      finalStatus === 'PROCESSING'
        ? `Payroll transfer requests were initiated for ${successCount} employees and are awaiting Paystack confirmation.`
        : finalStatus === 'COMPLETED'
          ? `Payroll processed successfully. ${successCount} employees paid.`
          : `Payroll failed. ${successCount} transfer requests initiated, ${failCount} failed.`;

    await notificationService.notifyCompanyAdmins({
      companyId,
      type: notifType,
      title,
      message,
    });

    console.log(
      `[ProcessPayroll] Payroll ${payrollId} done: ${successCount} success, ${failCount} failed`
    );
  } catch (error) {
    console.error(`[ProcessPayroll] Payroll ${payrollId} failed:`, error);
    const errorMessage = getErrorMessage(error);
    const unresolvedCount = await prisma.transaction.count({
      where: {
        type: 'PAYROLL_DEBIT',
        status: 'PENDING',
        payrollEmployee: { payrollId },
      },
    });
    const unresolved = unresolvedCount > 0;

    await prisma.payroll.updateMany({
      where: { id: payrollId, status: 'PROCESSING' },
      data: {
        status: unresolved ? 'PROCESSING' : 'FAILED',
        ...(unresolved ? {} : { processedDate: new Date() }),
        processingHeartbeatAt: null,
        failureReason: unresolved ? `Transfer state requires reconciliation: ${errorMessage}` : errorMessage,
      },
    });

    await auditService.record({
      companyId,
      action: 'PAYROLL_PROCESSING_FAILED',
      entityType: 'Payroll',
      entityId: payrollId,
      metadata: { error: errorMessage },
    });

    await notificationService.notifyCompanyAdmins({
      companyId,
      type: unresolved ? 'PAYROLL_SCHEDULED' : 'PAYROLL_FAILED',
      title: unresolved ? 'Payroll Awaiting Reconciliation' : 'Payroll Failed',
      message: unresolved ? `Payroll has transfers awaiting Paystack reconciliation: ${errorMessage}` : `Payroll processing failed: ${errorMessage}`,
    });

    throw error;
  }
}

async function heartbeatPayroll(payrollId: string) {
  await prisma.payroll.updateMany({
    where: { id: payrollId, status: 'PROCESSING' },
    data: { processingHeartbeatAt: new Date() },
  });
}
