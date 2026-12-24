import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import config from '../config';
import { parseSender, sendEmail } from './email.service';

vi.mock('axios', () => ({ default: { post: vi.fn().mockResolvedValue({ status: 201 }) } }));

describe('sendEmail', () => {
  beforeEach(() => {
    vi.mocked(axios.post).mockClear();
    config.email.from = 'Paymeo <no-reply@paymeo.app>';
    config.email.brevoApiKey = '';
    config.email.resendApiKey = '';
  });

  it('sends through Brevo, ahead of Resend, with the body escaped', async () => {
    config.email.brevoApiKey = 'brevo-key';
    config.email.resendApiKey = 'resend-key';
    await sendEmail({ to: 'a@b.co', subject: 'Code', text: 'Your code is 123\n<b>&' });
    expect(axios.post).toHaveBeenCalledTimes(1);
    const [url, body, options] = vi.mocked(axios.post).mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(body).toEqual({
      sender: { name: 'Paymeo', email: 'no-reply@paymeo.app' },
      to: [{ email: 'a@b.co' }],
      subject: 'Code',
      textContent: 'Your code is 123\n<b>&',
      htmlContent: '<p>Your code is 123<br>&lt;b&gt;&amp;</p>',
    });
    expect(options?.headers).toMatchObject({ 'api-key': 'brevo-key' });
  });

  it('keeps using Resend until Brevo is set up', async () => {
    config.email.resendApiKey = 'resend-key';
    await sendEmail({ to: 'a@b.co', subject: 'Code', text: 'Hi' });
    expect(vi.mocked(axios.post).mock.calls[0][0]).toBe('https://api.resend.com/emails');
  });

  it('reads a sender with or without a name', () => {
    expect(parseSender('no-reply@paymeo.app')).toEqual({ email: 'no-reply@paymeo.app' });
    expect(parseSender('<no-reply@paymeo.app>')).toEqual({ email: 'no-reply@paymeo.app' });
  });
});
