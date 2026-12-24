import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { PLAN_NAME, planState } from './plans';

export class PlanError extends AppError {
  constructor(public code: 'PLAN_UPGRADE_REQUIRED' | 'PLAN_PAYMENT_REQUIRED', message: string) {
    super(message, 403);
  }
}

type Deductions = { payeEnabled?: boolean; pensionEnabled?: boolean };

async function stateOf(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { plan: true, planPaidUntil: true } });
  if (!company) throw new AppError('Company not found', 404);
  return planState(company);
}

/** Refuses to switch tax or pension on without Plus. What is already on, or being switched off, is left alone. */
export async function assertDeductionsAllowed(companyId: string, wanted: Deductions, saved?: Deductions) {
  const turningOn = (wanted.payeEnabled && !saved?.payeEnabled) || (wanted.pensionEnabled && !saved?.pensionEnabled);
  if (turningOn && !(await stateOf(companyId)).hasPlus) {
    throw new PlanError('PLAN_UPGRADE_REQUIRED', 'You need the Plus plan to use tax and pension.');
  }
}

/** Payroll needs a paid plan, and Plus when anyone in it has tax or pension. It stops rather than paying a different amount. */
export async function assertPayrollAllowed(companyId: string, employees: Deductions[] = []) {
  const state = await stateOf(companyId);
  if (state.status === 'UNPAID') {
    throw new PlanError('PLAN_PAYMENT_REQUIRED', 'Choose a plan before you pay people. The company owner can do this on the Plan page.');
  }
  if (!state.usable) {
    throw new PlanError('PLAN_PAYMENT_REQUIRED', `Your ${PLAN_NAME[state.plan]} plan has ended. The company owner can renew it on the Plan page.`);
  }
  const count = employees.filter((person) => person.payeEnabled || person.pensionEnabled).length;
  if (count > 0 && !state.hasPlus) {
    throw new PlanError('PLAN_UPGRADE_REQUIRED', `${count} ${count === 1 ? 'person here has' : 'people here have'} tax or pension switched on, which needs Plus. Move to Plus, or switch it off for them first.`);
  }
}
