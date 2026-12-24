import type { ReactNode } from 'react'

export type LegalPath = '/privacy' | '/cookies' | '/terms'
type Section = { title: string; body: ReactNode }
type LegalDocument = { title: string; intro: string; sections: Section[] }

export const EFFECTIVE_DATE = '24 December 2026'
const EMAIL = 'paymeoofficial@gmail.com'
const Email = () => <a href={`mailto:${EMAIL}`}>{EMAIL}</a>

function List({ items }: { items: ReactNode[] }) {
  return <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="legal-table" tabIndex={0} role="region" aria-label={head.join(', ')}>
      <table>
        <thead><tr>{head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

const privacy: LegalDocument = {
  title: 'Privacy policy',
  intro: 'What Paymeo collects, why we need it, who we share it with, and what you can ask us to do with it.',
  sections: [
    { title: 'Who we are', body: <>
      <p>Paymeo is a payroll service for companies in Nigeria, run by Apex Ledger Concept (“Paymeo”, “we”, “us”). This policy follows the Nigeria Data Protection Act 2023 (“the Act”) and the directive issued under it in 2025.</p>
      <p>For company accounts, sign-ins and support, we decide how personal data is used. For employee and salary records, the employer decides, and we handle the data on the employer's instructions.</p>
    </> },
    { title: 'If you are an employee', body: <p>Your employer gives us your details so it can pay you. Please ask your employer first if something is wrong or you want to see your records. You can also write to us, and we will work with your employer to answer you.</p> },
    { title: 'What we collect', body: <>
      <h3>Employees</h3>
      <List items={['Name, email address and phone number', 'Job title and department', 'Salary, pay dates and payment history', 'Bank name, account number and account name', 'If the employer uses tax or pension calculation: tax ID, yearly rent, pension provider and pension PIN']} />
      <h3>Company owners and staff who use Paymeo</h3>
      <List items={['Name, work email address, role and password', 'Company name, email address, phone number and address', 'What you do in Paymeo, such as preparing or approving a payroll', 'Messages you send to support']} />
      <h3>Technical data</h3>
      <List items={['IP address', 'Browser and device details', 'When you signed in and were last active']} />
      <p>We don't receive or store card details. You enter those on Paystack's own payment page.</p>
    </> },
    { title: 'Why we use it, and our legal basis', body: <Table head={['What we do', 'Legal basis']} rows={[
      ['Set up and run a company account', 'Our contract with the company'],
      ['Keep employee records, pay salaries and make payslips', 'The employer’s contract with its employees'],
      ['Work out tax and pension, and prepare the schedules', 'The employer’s legal duties'],
      ['Keep accounts secure, prevent fraud and record who did what', 'Our legitimate interest in keeping money and data safe'],
      ['Answer support requests and fix problems', 'Our contract, and our legitimate interest in running a good service'],
      ['Remember light or dark mode', 'Your consent, which you can withdraw at any time'],
    ]} /> },
    { title: 'Who we share it with', body: <>
      <List items={[
        <><strong>Paystack</strong>, to take payments from companies, check bank accounts and send salaries.</>,
        <><strong>Banks</strong>, to complete those payments.</>,
        <><strong>Hosting and email providers</strong>, who store data and send messages for us.</>,
        <><strong>Regulators, courts and law enforcement</strong>, when the law requires it.</>,
      ]} />
      <p>People in the employer's company can also see records, depending on the role the company gives them. We don't sell personal data, and we don't use advertising or analytics services.</p>
    </> },
    { title: 'Data stored outside Nigeria', body: <p>Some of our hosting and email providers keep data outside Nigeria, including in Europe. We send them only what they need to provide the service. The Act sets rules for these transfers, and you can ask us where your data is held and what protects it.</p> },
    { title: 'How long we keep it', body: <>
      <List items={[
        'Company, employee and payroll records: while the company uses Paymeo, and afterwards for as long as tax, pension, employment or accounting law requires.',
        'Sign-in and activity records: for as long as we need them for security and to show who approved a payment.',
        'Support messages: for as long as we need them to deal with the request and any later question about it.',
      ]} />
      <p>When we no longer have a lawful reason to keep data, we delete it or make it anonymous.</p>
    </> },
    { title: 'How we protect it', body: <>
      <List items={['Bank account numbers, tax IDs and pension PINs are encrypted in our database.', 'Passwords are stored in a scrambled form that we can’t read.', 'Data is encrypted while it travels between your device and Paymeo.', 'Each role sees only what it needs, and important actions are recorded.']} />
      <p>No system is completely secure. If a breach is likely to put people at risk, we will tell the Nigeria Data Protection Commission within 72 hours of finding out. If the risk to you is high, you will be told straight away. Where the data belongs to an employer's records, we will tell the employer so it can do the same.</p>
    </> },
    { title: 'Your rights', body: <>
      <p>You can ask us to:</p>
      <List items={['confirm whether we hold data about you, and give you a copy', 'correct data that is wrong, out of date or incomplete', 'delete data we no longer have a lawful reason to keep', 'limit how we use your data while a question is being settled', 'stop using your data, where you object and we have no overriding reason to continue', 'send your data to you, or to another service, in a commonly used format']} />
      <p>If you gave consent, you can withdraw it at any time. That doesn't affect what we did before you withdrew it.</p>
      <p>We don't make decisions about you by computer alone. A person approves every payroll.</p>
      <p>To use any of these rights, email <Email />. We may need to check who you are first. Some records, such as proof of salary and tax payments, may have to be kept by law even if you ask us to delete them.</p>
    </> },
    { title: 'Complaints', body: <p>Please tell us first, so we can try to put it right. You can also complain to the Nigeria Data Protection Commission at <a href="https://ndpc.gov.ng" target="_blank" rel="noopener noreferrer">ndpc.gov.ng</a>.</p> },
    { title: 'Cookies and other websites', body: <p>Our <a href="/cookies">cookie policy</a> lists everything we save on your device. Paymeo also links to other websites, such as Paystack. They have their own privacy policies, and we don't control them.</p> },
    { title: 'Changes to this policy', body: <p>If we change this policy, we will update the date at the top. If the change is important, we will tell you in Paymeo or by email before it takes effect.</p> },
    { title: 'Contact us', body: <p>Apex Ledger Concept (Paymeo)<br />Email: <Email /></p> },
  ],
}

const cookies: LegalDocument = {
  title: 'Cookie policy',
  intro: 'The few things Paymeo saves on your device, and how to change your choice.',
  sections: [
    { title: 'What we save', body: <>
      <p>A cookie is a small file a website saves on your device. We use one cookie, and we keep a few settings in your browser's storage, which works in a similar way. All of them are set by Paymeo, which is run by Apex Ledger Concept.</p>
      <Table head={['Name', 'What it does', 'How long it stays', 'Type']} rows={[
        [<code>paymeo_rt</code>, 'Keeps you signed in securely', 'Up to 30 days, or until you sign out', 'Needed'],
        [<code>paymeo_has_session</code>, 'Tells the page to check if you are already signed in', 'Until you sign out', 'Needed'],
        [<code>paymeo-cookie-choice</code>, 'Remembers your answer to the cookie notice', 'Until you clear your browser data', 'Needed'],
        [<code>paymeo-theme</code>, 'Remembers light or dark mode', 'Until you decline or clear your browser data', 'Optional, only if you accept'],
      ]} />
      <p>We don't use advertising, analytics or tracking cookies. If that changes, we will update this page and ask you first.</p>
    </> },
    { title: 'Paystack', body: <p>When a company adds money, it goes to Paystack's own payment page. Paystack may set its own cookies there, under its own policy.</p> },
    { title: 'Blocking cookies in your browser', body: <p>You can delete or block cookies in your browser settings. If you block the ones marked “Needed”, you won't be able to stay signed in.</p> },
    { title: 'Questions', body: <p>Email <Email />. Our <a href="/privacy">privacy policy</a> explains how we handle personal data.</p> },
  ],
}

const terms: LegalDocument = {
  title: 'Terms of use',
  intro: 'The agreement between your company and Paymeo when you use the service.',
  sections: [
    { title: 'About these terms', body: <p>Paymeo is run by Apex Ledger Concept (“Paymeo”, “we”, “us”). By creating a workspace, you agree to these terms for your company and confirm that you are allowed to do so. If you don't agree, please don't use Paymeo.</p> },
    { title: 'What Paymeo does', body: <>
      <p>Paymeo helps your company keep employee records, prepare and approve payroll, pay salaries through Paystack and make payslips. It can also work out tax and pension amounts.</p>
      <p>Paymeo is not a bank. Payments are processed by Paystack, and Paystack's terms also apply to them.</p>
    </> },
    { title: 'Your account', body: <List items={['Give correct details about yourself and your company, and keep them up to date.', 'Keep your password and approval codes private.', 'Give each person the right role. Your company is responsible for what its users do in Paymeo.', 'Tell us straight away if you think someone else has used your account.']} /> },
    { title: 'Paying salaries', body: <List items={[
      'Your company must add enough money to cover the salaries and any Paymeo fee before a payroll can be paid.',
      'Check names, bank accounts and amounts before you approve. We send what your company approves.',
      'A salary sent to the wrong account because of details your company gave us may not be recoverable. Tell us quickly and we will help where we can.',
      'Banks and Paystack can delay or reject a payment. If a salary payment fails and the money comes back, it returns to your Paymeo balance, along with any Paymeo fee for that payment.',
    ]} /> },
    { title: 'Tax and pension', body: <p>Paymeo works out tax and pension from the details your company enters. Your company is still responsible for checking the amounts, sending returns and paying the tax office and pension providers on time. Paymeo doesn't give tax or legal advice.</p> },
    { title: 'Plans', body: <p>Your company needs a paid plan to pay people through Paymeo. Starter covers salary payments. Plus adds tax and pension tools. You pay for 1, 3, 6 or 12 months before they start. The price depends on your plan and how many active employees your company has, and we show the total and any discount before you pay. Plans don't renew by themselves. If you don't renew, your plan keeps working for 7 more days. After that you can't prepare payrolls, or use tax and pension, until you pay again. Your records stay available. If you move from Starter to Plus, we turn the Starter time you paid for and haven't used into extra Plus time of the same value. If we change a price or discount, it applies from your next payment.</p> },
    { title: 'Fees', body: <p>Paystack may take a fee from money your company adds. If it does, we show the fee on that transaction. If a payroll has a Paymeo fee, we show it before the payroll is approved. We will tell you before we introduce or change a Paymeo fee, and it won't apply to a payroll your company has already approved.</p> },
    { title: 'Your Paymeo balance', body: <p>Your balance shows money your company has added to pay salaries. It is not a savings or bank account and earns no interest. Paystack holds and moves the money.</p> },
    { title: 'Personal data', body: <>
      <p>Your company decides which employee data to put in Paymeo. It must have a lawful reason to share that data, and must tell its employees about it.</p>
      <p>We handle employee data for your company, and we will:</p>
      <List items={['use it only to provide Paymeo, as your company instructs, or where the law requires', 'keep it secure and limit who can see it', 'help your company answer employees who use their data rights', 'tell your company without delay if we find a breach affecting its data', 'give your company the information it reasonably needs to show it follows the law', 'tell your company when we start using a new provider to handle its data', 'return or delete the data when your company leaves, except what the law requires us to keep']} />
      <p>Our <a href="/privacy">privacy policy</a> explains this in more detail.</p>
    </> },
    { title: 'What you must not do', body: <List items={['Pay people who don’t work for your company, or use Paymeo for fraud or money laundering.', 'Try to get into accounts or data that aren’t yours.', 'Disrupt, copy or resell the service.']} /> },
    { title: 'Suspending or closing an account', body: <p>You can stop using Paymeo at any time. We may suspend an account if we see fraud, a security risk or a serious breach of these terms, or if the law or Paystack requires it. Where we can, we will tell you why.</p> },
    { title: 'Our responsibility', body: <p>We will provide Paymeo with reasonable care, but we can't promise it will always be available or free of errors. We aren't responsible for losses caused by wrong details your company gave us, or by banks, Paystack or other services we don't control. Nothing in these terms removes a responsibility that the law doesn't let us remove.</p> },
    { title: 'Changes to these terms', body: <p>We may update these terms. If a change is important, we will tell you in Paymeo or by email before it takes effect.</p> },
    { title: 'Law and contact', body: <p>Nigerian law applies to these terms. If something goes wrong, email <Email /> first so we can try to settle it.</p> },
  ],
}

export const legalDocuments: Record<LegalPath, LegalDocument> = { '/privacy': privacy, '/cookies': cookies, '/terms': terms }

/** The path without a trailing slash, when it is one of the legal pages. */
export function legalPathFrom(pathname: string): LegalPath | null {
  const path = pathname.replace(/\/+$/, '')
  return path in legalDocuments ? (path as LegalPath) : null
}
