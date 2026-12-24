import { prisma } from '../src/lib/prisma';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { getPermissions, Permission } from '../src/auth/permissions';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5000/api/v1';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  console.log('Starting role-permission tests...');
  const timestamp = Date.now();
  const password = 'Role-Test-123!';
  const ownerEmail = `role_owner_${timestamp}@example.com`;

  const registration = await axios.post(`${BASE_URL}/auth/register`, {
    email: ownerEmail,
    password,
    firstName: 'Role',
    lastName: 'Owner',
    companyName: `Role Matrix ${timestamp}`,
  });
  const ownerToken = registration.data.data.token as string;
  const ownerAuth = auth(ownerToken);
  const companyId = registration.data.data.user.companyId as string;

  const invitedRoles: Array<Exclude<Role, 'OWNER' | 'EMPLOYEE'>> = [
    'ADMIN',
    'HR',
    'VIEWER',
  ];
  const credentials = new Map<Role, { email: string; token: string; id: string }>();
  credentials.set('OWNER', {
    email: ownerEmail,
    token: ownerToken,
    id: registration.data.data.user.id,
  });

  for (const role of invitedRoles) {
    const email = `role_${role.toLowerCase()}_${timestamp}@example.com`;
    const invited = await axios.post(
      `${BASE_URL}/team/invite`,
      {
        email,
        password,
        firstName: role,
        lastName: 'Tester',
        role,
      },
      ownerAuth
    );
    const login = await axios.post(`${BASE_URL}/auth/login`, { email, password });
    credentials.set(role, {
      email,
      token: login.data.data.token,
      id: invited.data.data.id,
    });
  }

  const employeeEmail = `role_employee_${timestamp}@example.com`;
  const empUser = await prisma.user.create({
    data: {
      email: employeeEmail,
      password: await bcrypt.hash(password, 12),
      firstName: 'Employee',
      lastName: 'Tester',
      role: 'EMPLOYEE',
      companyId,
    },
  });
  const employeeLogin = await axios.post(`${BASE_URL}/auth/login`, {
    email: employeeEmail,
    password,
  });
  credentials.set('EMPLOYEE', {
    email: employeeEmail,
    token: employeeLogin.data.data.token,
    id: empUser.id,
  });

  for (const role of ['OWNER', 'ADMIN', 'HR', 'VIEWER', 'EMPLOYEE'] as Role[]) {
    const credential = credentials.get(role);
    assert(credential, `Missing test credential for ${role}`);
    const me = await axios.get(`${BASE_URL}/auth/me`, auth(credential.token));
    const actual = [...(me.data.data.permissions as Permission[])].sort();
    const expected = [...getPermissions(role)].sort();
    assert(
      JSON.stringify(actual) === JSON.stringify(expected),
      `${role} received the wrong effective permissions`
    );
    if (role === 'VIEWER' || role === 'EMPLOYEE') {
      assert(me.data.data.company?.wallet === null, `${role} should not receive wallet on /auth/me`);
    }
  }

  const admin = credentials.get('ADMIN')!;
  const hr = credentials.get('HR')!;
  const viewer = credentials.get('VIEWER')!;
  const employee = credentials.get('EMPLOYEE')!;

  // Admin decides payroll but cannot prepare it or edit people
  const missing = '00000000-0000-0000-0000-000000000000';
  await expectStatus('admin approve reaches lookup', 'put', `/payrolls/${missing}/approve`, admin.token, 404, {});
  await expectStatus('admin wallet', 'get', '/wallet', admin.token, 200);
  await expectStatus('admin payroll create denied', 'post', '/payrolls/drafts', admin.token, 403, {});
  await expectStatus('admin employee create denied', 'post', '/employees', admin.token, 403, {});
  await expectStatus('admin deposit denied', 'post', '/wallet/deposit', admin.token, 403, { amount: 100000 });
  await expectStatus('admin team denied', 'get', '/team', admin.token, 403);
  await expectStatus('hr approve denied', 'put', `/payrolls/${missing}/approve`, hr.token, 403, {});

  await expectStatus('admin tax schedule reaches lookup', 'get', `/payrolls/${missing}/schedules/paye`, admin.token, 404);

  // HR runs people and payroll, but not the workspace itself
  await expectStatus('hr employee list', 'get', '/employees?limit=10', hr.token, 200);
  await expectStatus('hr banks list', 'get', '/employees/banks', hr.token, 200);
  await expectStatus('hr wallet', 'get', '/wallet', hr.token, 200);
  await expectStatus('hr transactions', 'get', '/transactions?limit=10', hr.token, 200);
  await expectStatus('hr payroll create reaches validation', 'post', '/payrolls/drafts', hr.token, 400, {});
  await expectStatus('hr team denied', 'get', '/team', hr.token, 403);
  await expectStatus('hr audit denied', 'get', '/company/audit-log', hr.token, 403);
  await expectStatus('hr system status denied', 'get', '/company/system-status', hr.token, 403);

  // Viewer checks
  await expectStatus('viewer employee list denied', 'get', '/employees?limit=10', viewer.token, 403);
  await expectStatus('viewer tax schedule denied', 'get', `/payrolls/${missing}/schedules/paye`, viewer.token, 403);
  await expectStatus('viewer pay preview denied', 'post', '/employees/pay-preview', viewer.token, 403, { salary: 100 });
  await expectStatus('viewer team denied', 'get', '/team', viewer.token, 403);
  await expectStatus('viewer system status denied', 'get', '/company/system-status', viewer.token, 403);
  await expectStatus('viewer payroll list', 'get', '/payrolls?limit=10', viewer.token, 200);
  await expectStatus('viewer transactions list', 'get', '/transactions?limit=10', viewer.token, 200);
  await expectStatus('viewer wallet denied', 'get', '/wallet', viewer.token, 403);
  await expectStatus('viewer company write denied', 'put', '/company', viewer.token, 403, {});
  await expectStatus('viewer support create denied', 'post', '/support/tickets', viewer.token, 403, {});

  // Employee checks
  await expectStatus('employee alerts', 'get', '/notifications?limit=10', employee.token, 200);
  await expectStatus('employee dashboard denied', 'get', '/company/dashboard', employee.token, 403);
  await expectStatus('employee team denied', 'get', '/team', employee.token, 403);
  await expectStatus('employee payroll denied', 'get', '/payrolls?limit=10', employee.token, 403);

  console.log('Role-permission tests passed.');
}

function auth(token: string) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function expectStatus(
  label: string,
  method: 'get' | 'post' | 'put',
  path: string,
  token: string,
  expectedStatus: number,
  data?: unknown
) {
  const response = await axios.request({
    method,
    url: `${BASE_URL}${path}`,
    headers: auth(token).headers,
    data,
    validateStatus: () => true,
  });
  assert(
    response.status === expectedStatus,
    `${label} expected HTTP ${expectedStatus}; received ${response.status}`
  );
}

main()
  .catch((error: unknown) => {
    const detail =
      typeof error === 'object' && error !== null && 'response' in error
        ? (error as { response?: { data?: unknown } }).response?.data
        : undefined;
    console.error(
      'Role-permission test failed:',
      detail || (error instanceof Error ? error.message : error)
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
