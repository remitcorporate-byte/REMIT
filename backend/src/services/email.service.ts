import axios from 'axios';
import fs from 'node:fs';
import config from '../config';

export type EmailInput = { to: string; subject: string; text: string; html?: string };

/** Splits "Paymeo <no-reply@paymeo.app>" into the name and address Brevo wants. */
export function parseSender(from: string) {
  const match = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return match ? { ...(match[1] ? { name: match[1] } : {}), email: match[2].trim() } : { email: from.trim() };
}

/** Brevo needs an HTML body. Links stay as plain text so Brevo cannot route reset links through its click tracker. */
export function textToHtml(text: string) {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<p>${escaped.replace(/\n/g, '<br>')}</p>`;
}

export async function sendEmail(input: EmailInput) {
  if (config.email.brevoApiKey) {
    await axios.post(
      'https://api.brevo.com/v3/smtp/email',
      {
        sender: parseSender(config.email.from),
        to: [{ email: input.to }],
        subject: input.subject,
        textContent: input.text,
        htmlContent: input.html || textToHtml(input.text),
      },
      { headers: { 'api-key': config.email.brevoApiKey, 'Content-Type': 'application/json' }, timeout: 15_000 },
    );
    return;
  }
  // Keeps email working until BREVO_API_KEY is set on the server.
  if (config.email.resendApiKey) {
    await axios.post(
      'https://api.resend.com/emails',
      { from: config.email.from, to: [input.to], subject: input.subject, text: input.text, html: input.html },
      { headers: { Authorization: `Bearer ${config.email.resendApiKey}`, 'Content-Type': 'application/json' } },
    );
    return;
  }
  if (config.env === 'production') throw new Error('Email delivery is misconfigured: set BREVO_API_KEY');
  const message = `[Email] to=${input.to} subject=${input.subject}\n${input.text}`;
  console.log(message);
  // Test runners may capture stdout through a buffered pipe. Keep the exact
  // same development fallback available to the local E2E harness immediately.
  if (config.env === 'test' && process.env.SERVER_LOG) {
    try { fs.appendFileSync(process.env.SERVER_LOG, `${message}\n`); } catch { /* stdout remains the fallback */ }
  }
}
