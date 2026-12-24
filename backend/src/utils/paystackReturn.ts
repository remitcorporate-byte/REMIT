import { Request } from 'express';

const validReference = /^[A-Za-z0-9_-]{1,100}$/;

/** The app screen that asked for the payment. The scheme must match `scheme` in mobile/app.json. */
export function paystackReturnLocation(reference: unknown): string | null {
  if (typeof reference !== 'string' || !validReference.test(reference)) return null;
  return `paymeo://${reference.startsWith('PLAN') ? 'plan' : 'wallet'}?reference=${encodeURIComponent(reference)}`;
}

/** Where Paystack sends someone after paying: back to the app on a phone, or to a page on the website. */
export function paymentCallbackUrl(req: Request, webPath: string, frontendUrl: string, apiPublicUrl?: string): string | undefined {
  if (req.get('X-Client') === 'mobile') {
    const base = (apiPublicUrl?.trim() || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    // Paystack appends the reference to this URL after checkout.
    return `${base}/api/v1/wallet/paystack-return`;
  }
  return frontendUrl ? `${frontendUrl}${webPath}` : undefined;
}
