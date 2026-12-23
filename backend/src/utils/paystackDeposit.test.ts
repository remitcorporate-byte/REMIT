import { describe, expect, it } from 'vitest';
import { depositDescription, settleDeposit } from './paystackDeposit';

describe('settleDeposit', () => {
  it('credits only what is left after the fee', () => {
    expect(settleDeposit(1_000_000, { amount: 1_000_000, fees: 25_000 })).toEqual({ credit: 975_000, fee: 25_000 });
  });
  it('credits the full deposit when the customer covered the fee', () => {
    expect(settleDeposit(1_000_000, { amount: 1_025_381, fees: 25_381 })).toEqual({ credit: 1_000_000, fee: 0 });
  });
  it('credits the full deposit when no fee is reported', () => {
    expect(settleDeposit(1_000_000, { amount: '1000000', fees: null })).toEqual({ credit: 1_000_000, fee: 0 });
  });
  it.each([
    [{ amount: 999_999, fees: 0 }], [{ amount: 1_000_001 }], [{ amount: 1_500_000, fees: 25_000 }], [{ amount: undefined }], [{ amount: null }], [{ amount: 1_000_000, fees: -1 }],
    [{ amount: 1_000_000, fees: 'x' }], [{ amount: 1_000_000, fees: 2_000_000 }],
  ])('refuses %j', (provider) => expect(settleDeposit(1_000_000, provider)).toBeNull());
  it('names the fee in naira', () => {
    expect(depositDescription(25_050)).toContain('₦250.50');
    expect(depositDescription(0)).toBe('Wallet deposit via Paystack');
  });
});
