import { prisma } from '../src/lib/prisma';

/** Test companies need a plan before they can run payroll. This is what staff do when they give Plus free. */
export const givePlus = (companyId: string) => prisma.company.update({ where: { id: companyId }, data: { plan: 'PLUS', planPaidUntil: null } });
