import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { planHas, planState } from './plans';

export class PlanUpgradeError extends AppError {
  code = 'PLAN_UPGRADE_REQUIRED';
  constructor(message: string) {
    super(message, 403);
  }
}

type Deductions = { payeEnabled?: boolean; pensionEnabled?: boolean };

async function stateOf(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { plan: true, planPaidUntil: true } });
  return company ? planState(company) : null;
}

/** Refuses to switch tax or pension on without Plus. What is already on, or being switched off, is left alone. */
export async function assertDeductionsAllowed(companyId: string, wanted: Deductions, saved?: Deductions) {
  const turningOn = (wanted.payeEnabled && !saved?.payeEnabled) || (wanted.pensionEnabled && !saved?.pensionEnabled);
  if (!turningOn) return;
  const state = await stateOf(companyId);
  if (!state || !planHas(state.plan, 'deductions')) {
    throw new PlanUpgradeError('You need the Plus plan to use tax and pension.');
  }
}

/** A lapsed plan stops the payroll instead of quietly paying people a different amount. */
export async function assertDeductionsPaid(companyId: string, employees: Deductions[]) {
  const count = employees.filter((person) => person.payeEnabled || person.pensionEnabled).length;
  if (count === 0) return;
  const state = await stateOf(companyId);
  if (!state || !planHas(state.plan, 'deductions')) {
    throw new PlanUpgradeError(
      `Your Plus plan has ended. Renew it to pay the ${count === 1 ? 'person' : `${count} people`} here with tax or pension, or switch tax and pension off for them first.`
    );
  }
}
