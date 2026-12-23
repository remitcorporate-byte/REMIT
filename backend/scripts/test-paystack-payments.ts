/**
 * Money-safety checks against a fake Paystack. Start the API with
 * USE_PAYSTACK_MOCK=false, PAYSTACK_BASE_URL=http://127.0.0.1:5999 and a
 * PAYSTACK_SECRET_KEY that does not begin with sk_test_, then run this script
 * with the same environment and BASE_URL.
 */
import crypto from 'node:crypto';
import http from 'node:http';
import axios, { AxiosRequestConfig } from 'axios';
import { prisma } from '../src/lib/prisma';
import { processPayroll } from '../src/jobs/process-payroll.job';
import { reconcilePendingTransfers } from '../src/jobs/transfer-reconciliation.job';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:5970/api/v1';
const PROVIDER = new URL(process.env.PAYSTACK_BASE_URL || '');
if (PROVIDER.hostname !== '127.0.0.1') throw new Error('PAYSTACK_BASE_URL must be the local fake');

type Transfer = { reference: string; amount: number; recipient: string; code: string; status: string };
const fake = {
  balance: 1e12, fees: 0, resolve: 'ok' as 'ok' | 'missing' | 'down', recipientsDown: false,
  transfer: 'pending' as 'pending' | 'otp' | 'reject' | 'drop' | 'badRecipient',
  transfers: new Map<string, Transfer>(), recipients: new Map<string, string>(), payments: new Map<string, number>(), requests: 0,
};
const server = http.createServer(async (req, res) => {
  let raw = ''; for await (const part of req) raw += part;
  const body = raw ? JSON.parse(raw) : {};
  const url = new URL(req.url || '/', 'http://x');
  const send = (code: number, data: unknown, message = 'ok') => {
    res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify({ status: code < 400, message, data }));
  };
  if (url.pathname === '/balance') return send(200, [{ currency: 'NGN', balance: fake.balance }]);
  if (url.pathname === '/bank/resolve') return fake.resolve === 'ok' ? send(200, { account_name: `NAME ${url.searchParams.get('account_number')}` }) : send(fake.resolve === 'down' ? 503 : 422, null, 'Could not resolve account name');
  if (url.pathname === '/transferrecipient') {
    if (fake.recipientsDown) return send(503, null, 'down');
    const code = `RCP_${crypto.randomUUID()}`; fake.recipients.set(code, body.account_number); return send(201, { recipient_code: code });
  }
  if (url.pathname === '/transaction/initialize') { fake.payments.set(body.reference, Number(body.amount)); return send(200, { authorization_url: 'http://x', reference: body.reference }); }
  if (url.pathname.startsWith('/transaction/verify/')) {
    const reference = url.pathname.split('/').pop()!; return send(200, { reference, status: 'success', currency: 'NGN', amount: fake.payments.get(reference), fees: fake.fees });
  }
  if (url.pathname === '/transfer') {
    fake.requests++;
    if (fake.transfer === 'drop') return void req.socket.destroy();
    if (fake.transfer === 'reject') return send(400, null, 'Your balance is not enough to fulfil this request');
    if (fake.transfer === 'badRecipient') return send(400, null, 'Recipient specified is invalid');
    if (fake.transfers.has(body.reference)) return send(400, null, 'Duplicate Transfer Reference');
    const row = { reference: body.reference, amount: body.amount, recipient: body.recipient, code: `TRF_${crypto.randomUUID()}`, status: fake.transfer };
    fake.transfers.set(row.reference, row);
    return send(200, { transfer_code: row.code, status: row.status, reference: row.reference });
  }
  if (url.pathname.startsWith('/transfer/verify/')) {
    const row = fake.transfers.get(decodeURIComponent(url.pathname.split('/').pop()!));
    return row ? send(200, { reference: row.reference, transfer_code: row.code, status: row.status, amount: row.amount, currency: 'NGN' }) : send(404, null, 'Transfer not found');
  }
  send(404, null, 'unknown path');
});

let passed = 0;
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAILED: ${message}`);
  passed++; console.log(`  ok  ${message}`);
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(message: string, test: () => Promise<boolean>) {
  for (let i = 0; i < 60; i++) { if (await test()) return check(true, message); await wait(100); }
  check(false, message);
}
function webhook(event: string, data: unknown) {
  const raw = JSON.stringify({ event, data });
  const signature = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY || '').update(raw).digest('hex');
  return axios.post(`${BASE_URL}/webhooks/paystack`, raw, { headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, validateStatus: () => true });
}

async function main() {
  await new Promise<void>((resolve) => server.listen(Number(PROVIDER.port), '127.0.0.1', resolve));
  const stamp = Date.now();
  const email = `paystack_${stamp}@example.com`;
  const registered = await axios.post(`${BASE_URL}/auth/register`, { email, password: 'Owner-Test-123!', firstName: 'Pay', lastName: 'Stack', companyName: `Pay ${stamp}` });
  const auth: AxiosRequestConfig = { headers: { Authorization: `Bearer ${registered.data.data.token}` }, validateStatus: () => true };
  const companyId = (await prisma.user.findUniqueOrThrow({ where: { email } })).companyId!;
  const wallet = () => prisma.wallet.findUniqueOrThrow({ where: { companyId } });
  const deposit = async (amount: number) => (await axios.post(`${BASE_URL}/wallet/deposit`, { amount }, auth)).data.data.reference as string;
  let n = 0;
  const employeeBody = (salary: number) => ({ firstName: 'Ada', lastName: `Staff${++n}`, email: `ada_${stamp}_${n}@example.com`, bankName: 'GTBank', bankCode: '058', accountNumber: String(1_000_000_000 + n), salary, paymentFrequency: 'MONTHLY' });
  const addEmployee = async (salary: number) => (await axios.post(`${BASE_URL}/employees`, employeeBody(salary), auth)).data.data as { id: string };
  const submitted = async (employeeIds: string[]) => {
    const draft = await axios.post(`${BASE_URL}/payrolls/drafts`, { scheduledDate: new Date(Date.now() - 1000).toISOString(), employeeIds }, auth);
    const id = draft.data.data.id as string; await axios.put(`${BASE_URL}/payrolls/${id}/submit`, {}, auth); return id;
  };
  const approve = (id: string) => axios.put(`${BASE_URL}/payrolls/${id}/approve`, {}, auth);
  const cancel = (id: string) => axios.put(`${BASE_URL}/payrolls/${id}/cancel`, {}, auth);
  const retry = (id: string) => axios.put(`${BASE_URL}/payrolls/${id}/retry`, {}, auth);
  const row = (payrollId: string) => prisma.transaction.findFirst({ where: { payrollEmployee: { payrollId } } });
  const state = async (id: string) => (await prisma.payroll.findUniqueOrThrow({ where: { id } })).status;
  const sentFor = async (payrollId: string, wanted: number) => { const pe = await prisma.payrollEmployee.findFirstOrThrow({ where: { payrollId } }); return [...fake.transfers.keys()].filter((key) => key.startsWith(`pay_${pe.id}`.slice(0, 20))).length === wanted; };

  console.log('Deposits and fees');
  fake.fees = 200_000;
  const first = await deposit(10_000_000);
  await axios.get(`${BASE_URL}/wallet/verify/${first}`, auth);
  check((await wallet()).balance === 9_800_000, 'wallet gets the deposit minus the fee');
  await webhook('charge.success', { reference: first, status: 'success', amount: 10_000_000, fees: 200_000, currency: 'NGN' });
  check((await wallet()).balance === 9_800_000, 'the later webhook does not credit it twice');
  const second = await deposit(1_000_000);
  await webhook('charge.success', { reference: second, status: 'success', amount: 1_020_000, fees: 20_000, currency: 'NGN' });
  check((await wallet()).balance === 10_800_000, 'a fee paid by the customer leaves the full deposit');
  fake.fees = 0;
  const big = await deposit(5_000_000_000);
  await axios.get(`${BASE_URL}/wallet/verify/${big}`, auth);
  const shown = await axios.get(`${BASE_URL}/wallet`, auth);
  check((await wallet()).balance === 5_010_800_000 && JSON.stringify(shown.data).includes('5010800000'), 'a NGN 50 million deposit works and is returned as a number');

  console.log('Bank details');
  fake.resolve = 'missing';
  check((await axios.post(`${BASE_URL}/employees`, employeeBody(100_000), auth)).status === 400, 'an unknown account is refused');
  fake.resolve = 'down';
  check((await axios.post(`${BASE_URL}/employees`, employeeBody(100_000), auth)).status === 503, 'nothing is saved when Paystack cannot check');
  fake.resolve = 'ok';
  const mover = await addEmployee(100_000);
  const before = await prisma.employee.findUniqueOrThrow({ where: { id: mover.id } });
  check(before.paystackRecipientCode, 'a new employee gets a recipient');
  fake.recipientsDown = true;
  const moved = await axios.put(`${BASE_URL}/employees/${mover.id}`, { accountNumber: '2222222222' }, auth);
  fake.recipientsDown = false;
  check(moved.status === 200 && !(await prisma.employee.findUniqueOrThrow({ where: { id: mover.id } })).paystackRecipientCode, 'a bank change drops the old recipient even if Paystack is failing');
  const movedRun = await submitted([mover.id]); await approve(movedRun);
  await until('that salary goes to the new account', async () => { const t = await row(movedRun); const sent = t?.paystackReference && fake.transfers.get(t.paystackReference); return Boolean(sent && fake.recipients.get(sent.recipient) === '2222222222'); });

  console.log('Retries');
  const staff = await addEmployee(200_000);
  const failed = await submitted([staff.id]); await approve(failed);
  await until('transfer sent', async () => Boolean((await row(failed))?.paystackTransferId));
  const start = await row(failed); const old = fake.transfers.get(start!.paystackReference!)!;
  old.status = 'failed';
  await webhook('transfer.failed', { reference: old.reference, transfer_code: old.code, amount: old.amount, currency: 'NGN' });
  check(await state(failed) === 'FAILED', 'a failed transfer fails the payroll');
  const refunded = (await wallet()).balance;
  check((await retry(failed)).status === 200, 'retry accepted');
  await until('the retry sends a new transfer with a new reference', async () => { const t = await row(failed); return Boolean(t?.paystackTransferId && t.paystackReference !== old.reference && fake.transfers.has(t.paystackReference!)); });
  await webhook('transfer.failed', { reference: old.reference, transfer_code: old.code, amount: old.amount, currency: 'NGN' });
  check((await row(failed))?.status === 'PENDING', 'a repeated old failure event does not touch the new transfer');
  const now = fake.transfers.get((await row(failed))!.paystackReference!)!; now.status = 'success';
  await webhook('transfer.success', { reference: now.reference, transfer_code: now.code, amount: now.amount, currency: 'NGN' });
  check(await state(failed) === 'COMPLETED' && (await wallet()).balance === refunded - 200_000, 'the retry completes and the wallet is charged once');

  fake.transfer = 'reject';
  const rejected = await submitted([staff.id]); await approve(rejected);
  await until('a rejected transfer fails the payroll', async () => await state(rejected) === 'FAILED');
  fake.transfer = 'pending'; await retry(rejected);
  await until('its retry is sent exactly once', () => sentFor(rejected, 1));

  fake.transfer = 'badRecipient';
  const stale = await submitted([staff.id]); await approve(stale);
  await until('an unknown recipient fails the payroll', async () => await state(stale) === 'FAILED');
  check(!(await prisma.employee.findUniqueOrThrow({ where: { id: staff.id } })).paystackRecipientCode, 'and its code is forgotten');
  fake.transfer = 'pending'; await retry(stale);
  await until('the retry makes a new recipient', async () => Boolean((await row(stale))?.paystackTransferId));

  console.log('Lost requests');
  fake.transfer = 'drop';
  const lost = await submitted([staff.id]); await approve(lost);
  await until('a dropped request stays pending', async () => Boolean((await row(lost))?.reconciliationError));
  fake.transfer = 'pending';
  const lostRow = (await row(lost))!;
  for (let i = 0; i < 3; i++) await reconcilePendingTransfers({ transactionIds: [lostRow.id] });
  check((await row(lost))?.status === 'PENDING', 'three "not found" answers are not enough to refund');
  await reconcilePendingTransfers({ transactionIds: [lostRow.id] });
  check((await row(lost))?.status === 'FAILED' && await state(lost) === 'FAILED', 'the fourth refunds it');
  // The request did arrive after all, just very late.
  fake.transfers.set(lostRow.paystackReference!, { reference: lostRow.paystackReference!, amount: 200_000, recipient: 'x', code: `TRF_late_${stamp}`, status: 'success' });
  await retry(lost);
  await until('its retry is refused as a duplicate, not paid twice', async () => Boolean((await row(lost))?.reconciliationError) && await sentFor(lost, 1));
  // The API's own scheduler may be checking the same row, so allow for either one.
  await until('and it settles as paid', async () => { await reconcilePendingTransfers({ transactionIds: [lostRow.id] }); return (await row(lost))?.status === 'SUCCESS'; });

  console.log('Paystack balance and one-time codes');
  fake.balance = 1000;
  const held = await submitted([staff.id]); const requests = fake.requests; await approve(held);
  await until('a payroll Paystack cannot cover waits', async () => Boolean((await prisma.payroll.findUniqueOrThrow({ where: { id: held } })).failureReason));
  await processPayroll({ payrollId: held, companyId });
  check(await state(held) === 'SCHEDULED' && fake.requests === requests && (await wallet()).reservedBalance === 200_000, 'nobody is paid and the money stays reserved');
  check(await prisma.auditLog.count({ where: { entityId: held, action: 'PAYROLL_ON_HOLD' } }) === 1, 'the company is told once');
  fake.balance = 1e12; fake.transfer = 'otp';
  await processPayroll({ payrollId: held, companyId });
  check(/confirmation at Paystack/.test((await prisma.payroll.findUniqueOrThrow({ where: { id: held } })).failureReason || ''), 'a transfer held for a code is reported');
  fake.transfer = 'pending';

  console.log('Approve and cancel together');
  const reserved = (await wallet()).reservedBalance;
  for (let i = 0; i < 5; i++) {
    const id = await submitted([staff.id]);
    // A future date keeps the run from starting, so only the reservation matters.
    await prisma.payroll.update({ where: { id }, data: { scheduledDate: new Date(Date.now() + 86_400_000) } });
    await Promise.all([approve(id), approve(id), cancel(id)]);
    if (await state(id) === 'SCHEDULED') await cancel(id);
    if (await state(id) !== 'CANCELLED') check(false, 'race ends cancelled');
  }
  check((await wallet()).reservedBalance === reserved, 'five races leave no money stuck in reserve');
  const whale = await addEmployee(3_000_000_000);
  const [a, b] = [await submitted([whale.id]), await submitted([whale.id])];
  await prisma.payroll.updateMany({ where: { id: { in: [a, b] } }, data: { scheduledDate: new Date(Date.now() + 86_400_000) } });
  const codes = (await Promise.all([approve(a), approve(b)])).map((r) => r.status).sort();
  check(codes.join() === '200,400', 'two payrolls cannot both reserve the same NGN 30 million');

  console.log('Webhook volume');
  const statuses = await Promise.all(Array.from({ length: 150 }, () => webhook('transfer.success', { reference: 'unknown' })));
  check(statuses.every((r) => r.status === 200), '150 webhooks in a burst are all accepted');
  const health = await Promise.all(Array.from({ length: 150 }, () => axios.get(`${BASE_URL}/ready`, { validateStatus: () => true })));
  check(health.every((r) => r.status === 200), '150 health checks are never answered with 429');
  const normal = await Promise.all(Array.from({ length: 150 }, () => axios.get(`${BASE_URL}/wallet`, auth)));
  check(normal.some((r) => r.status === 429), 'ordinary requests are still limited');
  console.log(`\n${passed} checks passed`);
}

main().catch((error) => { console.error(error?.response?.data || error); process.exitCode = 1; })
  .finally(async () => { server.close(); server.closeAllConnections(); await prisma.$disconnect(); });
