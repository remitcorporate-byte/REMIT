const kobo = (value: unknown) => (value === undefined || value === null ? NaN : Number(value));

/**
 * Works out what a paid deposit is worth to the wallet. Paystack takes its fee
 * from the payment, so crediting the full amount would promise money that never
 * arrives. When the customer covers the fee, `amount` includes it and the wallet
 * still gets everything that was asked for.
 */
export function settleDeposit(expected: number, provider: { amount?: unknown; fees?: unknown }) {
  const paid = kobo(provider.amount);
  if (!Number.isSafeInteger(paid) || paid < expected) return null;
  const fees = provider.fees === undefined || provider.fees === null ? 0 : kobo(provider.fees);
  if (!Number.isSafeInteger(fees) || fees < 0 || fees > paid) return null;
  // Paying more than was asked is only expected when it covers the fee (NGN 1 for rounding).
  if (paid > expected && (fees === 0 || paid - expected > fees + 100)) return null;
  const credit = Math.min(expected, paid - fees);
  return { credit, fee: expected - credit };
}

export function depositDescription(fee: number) {
  const naira = (fee / 100).toLocaleString('en-NG', { minimumFractionDigits: fee % 100 ? 2 : 0 });
  return fee > 0 ? `Wallet deposit via Paystack (₦${naira} Paystack fee)` : 'Wallet deposit via Paystack';
}
