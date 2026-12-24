import crypto from 'node:crypto';
import axios, { AxiosRequestConfig } from 'axios';
import { prisma } from '../src/lib/prisma';
import { recoverPlanPayments, remindPlanRenewals } from '../src/plans/planPayments';
import { addMonth } from '../src/plans/plans';
import { hashToken, platformToken } from '../src/platform/tokens';

/** Walks one company through Starter, paying for Plus, renewing, lapsing and staff changes, through the real API. */
const BASE_URL = process.env.BASE_URL || 'http://localhost:5000/api/v1';
let passed = 0;
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAILED: ${message}`);
  passed += 1;
  console.log(`  ok: ${message}`);
}
const as = (token: string): AxiosRequestConfig => ({ headers: { Authorization: `Bearer ${token}` }, validateStatus: () => true });

async function staffToken(role: 'SUPER_ADMIN' | 'SUPPORT_AGENT') {
  const stamp = `${role}_${Date.now()}`.toLowerCase();
  const user = await prisma.platformUser.create({ data: { email: `${stamp}@example.com`, firstName: 'Staff', lastName: 'Tester', role } });
  const session = await prisma.platformSession.create({
    data: { userId: user.id, refreshTokenHash: hashToken(stamp), familyId: stamp, expiresAt: new Date(Date.now() + 3_600_000) },
  });
  return platformToken(user.id, session.id);
}

async function main() {
  const stamp = Date.now();
  const password = 'Plan-Test-123!';
  const person = (n: number, extra = {}) => ({
    firstName: 'Plan', lastName: `Tester${n}`, email: `plan_${stamp}_${n}@example.com`, bankName: 'GTBank', bankCode: '058',
    accountNumber: String(1_000_000_000 + (stamp % 100_000_000) + n), salary: 12_000_000, paymentFrequency: 'MONTHLY', ...extra,
  });
  const registered = await axios.post(`${BASE_URL}/auth/register`, { email: `plan_owner_${stamp}@example.com`, password, firstName: 'Plan', lastName: 'Owner', companyName: `Plans ${stamp}` });
  const owner = as(registered.data.data.token);
  const companyId = registered.data.data.user.companyId as string;
  const plan = async () => (await axios.get(`${BASE_URL}/company/plan`, owner)).data.data;

  console.log('Starter');
  check(registered.data.data.user.company.plan === 'STARTER', 'a new company starts on Starter');
  check((await plan()).tier.STARTER === 500_000 && (await plan()).tier.PLUS === 800_000, 'a small company sees NGN 5,000 and NGN 8,000');
  for (const extra of [{ payeEnabled: true }, { pensionEnabled: true }]) {
    const refused = await axios.post(`${BASE_URL}/employees`, person(1, extra), owner);
    check(refused.status === 403 && refused.data.code === 'PLAN_UPGRADE_REQUIRED', `adding someone with ${Object.keys(extra)[0]} is refused`);
  }
  const added = await axios.post(`${BASE_URL}/employees`, person(2), owner);
  check(added.status === 201, 'adding someone without tax or pension works');
  const employee = `${BASE_URL}/employees/${added.data.data.id}`;
  check((await axios.put(employee, { payeEnabled: true }, owner)).status === 403, 'switching tax on later is refused');
  check((await axios.put(employee, { salary: 13_000_000, payeEnabled: false, pensionEnabled: false }, owner)).status === 200, 'ordinary edits still work');
  await axios.put(`${BASE_URL}/company`, { name: 'Renamed', plan: 'PLUS' }, owner);
  check((await plan()).plan === 'STARTER', 'a company cannot put itself on Plus');

  console.log('Paying for Plus');
  const DAY = 86_400_000;
  const hrEmail = `plan_hr_${stamp}@example.com`;
  await axios.post(`${BASE_URL}/team/invite`, { email: hrEmail, password, firstName: 'Plan', lastName: 'HR', role: 'HR' }, owner);
  const hr = as((await axios.post(`${BASE_URL}/auth/login`, { email: hrEmail, password })).data.data.token);
  const checkout = async (who = owner) => axios.post(`${BASE_URL}/company/plan/checkout`, {}, who);
  const verify = (reference: string, who = owner) => axios.get(`${BASE_URL}/company/plan/verify/${reference}`, who);
  const webhook = (data: object) => {
    const body = JSON.stringify({ event: 'charge.success', data });
    const signature = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!).update(body).digest('hex');
    return axios.post(`${BASE_URL}/webhooks/paystack`, body, { headers: { 'Content-Type': 'application/json', 'x-paystack-signature': signature }, validateStatus: () => true });
  };
  const same = (a: unknown, b: Date) => Math.abs(new Date(a as string).getTime() - b.getTime()) < 60_000;
  const setPaidUntil = (date: Date) => prisma.company.update({ where: { id: companyId }, data: { planPaidUntil: date, planReminder: 0 } });
  const walletBefore = await prisma.wallet.findUniqueOrThrow({ where: { companyId } });

  check((await checkout(hr)).status === 403, 'HR cannot pay for a plan');
  const first = (await checkout()).data.data;
  check(first.amount === 800_000 && first.authorizationUrl.includes(first.reference), 'the owner is sent to Paystack for NGN 8,000');
  check((await plan()).plan === 'STARTER', 'opening Paystack does not give Plus');
  check((await webhook({ reference: first.reference, amount: 100, currency: 'NGN' })).status >= 400 && (await plan()).plan === 'STARTER', 'paying too little does not give Plus');
  check((await webhook({ reference: first.reference, amount: 800_000, currency: 'USD' })).status >= 400 && (await plan()).plan === 'STARTER', 'another currency does not give Plus');
  const other = await axios.post(`${BASE_URL}/auth/register`, { email: `plan_other_${stamp}@example.com`, password, firstName: 'Other', lastName: 'Owner', companyName: `Other ${stamp}` });
  check((await verify(first.reference, as(other.data.data.token))).status === 404, 'another company cannot use the payment');
  const paid = await Promise.all([verify(first.reference), verify(first.reference), webhook({ reference: first.reference, amount: 800_000, fees: 22_000, currency: 'NGN' }), webhook({ reference: first.reference, amount: 800_000, currency: 'NGN' })]);
  check(paid.every((r) => r.status === 200), 'the return page and the Paystack message can arrive together');
  const on = await plan();
  check(on.plan === 'PLUS' && on.status === 'ACTIVE' && same(on.paidUntil, addMonth(new Date())), 'Plus is on at once, for one month from today');
  check(on.payments.length === 1 && on.payments[0].amount === 800_000, 'one payment is recorded');
  check((await prisma.wallet.findUniqueOrThrow({ where: { companyId } })).balance === walletBefore.balance, 'plan money never reaches the salary wallet');
  check((await axios.get(`${BASE_URL}/auth/me`, owner)).data.data.company.plan === 'PLUS', 'people already signed in see Plus');
  const taxed = await axios.put(employee, { salary: 12_000_000, payeEnabled: true, pensionEnabled: true, annualRent: 250_000_000 }, owner);
  check(taxed.status === 200 && taxed.data.data.pay.net === 11_009_000, 'tax and pension switch on and change take-home pay');

  console.log('Renewing');
  const [b, c] = [(await checkout()).data.data, (await checkout()).data.data];
  await Promise.all([verify(b.reference), verify(c.reference)]);
  check(same((await plan()).paidUntil, addMonth(addMonth(new Date(on.paidUntil)))), 'two payments at the same moment add two months');
  const late = new Date(Date.now() - 3 * DAY);
  await setPaidUntil(late);
  check((await plan()).status === 'GRACE' && (await plan()).plan === 'PLUS', 'three days late, Plus still works');
  await verify((await checkout()).data.data.reference);
  check(same((await plan()).paidUntil, addMonth(late)), 'a slightly late renewal keeps the old billing date');

  console.log('Not renewing');
  const count = (title: string) => prisma.notification.count({ where: { companyId, title: { startsWith: title }, user: { role: 'OWNER' } } });
  await setPaidUntil(new Date(Date.now() + 5 * DAY));
  await Promise.all([remindPlanRenewals(), remindPlanRenewals()]);
  check(await count('Your Plus plan ends on') === 1, 'the owner is reminded once before the end');
  await prisma.company.update({ where: { id: companyId }, data: { planPaidUntil: new Date(Date.now() - DAY) } });
  await remindPlanRenewals();
  await remindPlanRenewals();
  check(await count('Your Plus plan has ended') === 1, 'and once when it ends');
  await setPaidUntil(new Date(Date.now() - 8 * DAY));
  const ended = await plan();
  check(ended.plan === 'STARTER' && ended.status === 'ENDED', 'after seven extra days Plus locks');
  const draft = () => axios.post(`${BASE_URL}/payrolls/drafts`, { scheduledDate: new Date(Date.now() + DAY).toISOString(), employeeIds: [added.data.data.id] }, owner);
  const stopped = await draft();
  check(stopped.status === 403 && /Renew it/.test(stopped.data.error), 'a payroll with tax stops with a reason, instead of paying a different amount');
  check((await axios.put(employee, { salary: 12_500_000 }, owner)).status === 200, 'other changes to that person still save');
  const closed = (await checkout()).data.data.reference;
  await prisma.planPayment.update({ where: { reference: closed }, data: { createdAt: new Date(Date.now() - 5 * 60_000) } });
  await recoverPlanPayments();
  check((await plan()).status === 'ACTIVE' && same((await plan()).paidUntil, addMonth(new Date())), 'someone who paid and closed the page still gets Plus, from today');
  check((await draft()).status === 201, 'and payroll works again');

  console.log('Staff');
  const [admin, agent] = [as(await staffToken('SUPER_ADMIN')), as(await staffToken('SUPPORT_AGENT'))];
  const change = (to: string, who = admin) => axios.post(`${BASE_URL}/platform/companies/${companyId}/plan`, { plan: to }, who);
  check((await change('PLUS', agent)).status === 403 && (await change('PLUS', owner)).status === 401, 'support agents and company owners cannot give plans away');
  check((await change('STARTER')).status === 409, 'staff cannot take away a month that was paid for');
  await setPaidUntil(new Date(Date.now() - 8 * DAY));
  check((await change('PLUS')).status === 200 && (await plan()).status === 'OPEN', 'a super admin can give Plus with no end date');
  const blocked = await change('STARTER');
  check(blocked.status === 409 && /1 employee still has/.test(blocked.data.error), 'a company using tax cannot drop to Starter by accident');
  await axios.put(employee, { payeEnabled: false, pensionEnabled: false }, owner);
  check((await change('STARTER')).status === 200 && (await plan()).status === 'STARTER', 'with both off it can move back');

  console.log('Prices follow company size');
  await prisma.employee.createMany({ data: Array.from({ length: 10 }, (_, i) => ({ ...person(100 + i), paymentFrequency: 'MONTHLY' as const, companyId, accountName: 'Test', nextPaymentDate: new Date() })) });
  check((await plan()).employees === 11 && (await plan()).tier.PLUS === 1_500_000, 'the eleventh employee moves the company to the next price');
  await prisma.employee.createMany({ data: Array.from({ length: 90 }, (_, i) => ({ ...person(200 + i), paymentFrequency: 'MONTHLY' as const, companyId, accountName: 'Test', nextPaymentDate: new Date() })) });
  check((await plan()).tier === null && (await checkout()).status === 400, 'above 100 people the price is agreed, so there is nothing to pay online');
  console.log(`Plan tests passed (${passed} checks).`);
}

main()
  .catch((error) => { console.error(error.response?.data || error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
