import 'dotenv/config';
import readline from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { stdin, stdout } from 'node:process';
import { prisma } from '../src/lib/prisma';
import { passwordSchema } from '../src/controllers/auth.controller';

async function main() {
  const existing = await prisma.platformUser.count({ where: { role: 'SUPER_ADMIN' } });
  if (existing && !process.argv.includes('--force')) throw new Error('A Super Admin already exists. Use --force only when intentional.');
  const terminal = readline.createInterface({ input: stdin, output: stdout });
  try {
    const email = (process.env.PLATFORM_ADMIN_EMAIL || await terminal.question('Email: ')).trim().toLowerCase();
    const firstName = (process.env.PLATFORM_ADMIN_FIRST_NAME || await terminal.question('First name: ')).trim();
    const lastName = (process.env.PLATFORM_ADMIN_LAST_NAME || await terminal.question('Last name: ')).trim();
    const password = process.env.PLATFORM_ADMIN_PASSWORD || await terminal.question('Password: ');
    if (!email.includes('@') || !firstName || !lastName) throw new Error('Email and names are required');
    passwordSchema.parse(password);
    await prisma.platformUser.create({ data: { email, firstName, lastName, password: await bcrypt.hash(password, 12), role: 'SUPER_ADMIN', passwordChangedAt: new Date() } });
    stdout.write(`Created Super Admin ${email}\n`);
  } finally { terminal.close(); }
}
main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
