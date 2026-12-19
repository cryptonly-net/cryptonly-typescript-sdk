import { InvoiceStatus, isInvoicePayable, isInvoicePaymentSettled } from './status';

const NOW = new Date('2026-12-18T12:00:00.000Z');
const LATER = '2026-12-18T13:00:00.000Z';
const EARLIER = '2026-12-18T11:00:00.000Z';

describe('isInvoicePayable', () => {
  it('is true before the first payment and while the rest is awaited', () => {
    expect(isInvoicePayable({ status: InvoiceStatus.CREATED, expiresAt: LATER }, NOW)).toBe(true);
    expect(
      isInvoicePayable({ status: InvoiceStatus.PARTIALLY_PAID_WAITING, expiresAt: LATER }, NOW),
    ).toBe(true);
  });

  it('is false once the invoice expired', () => {
    expect(
      isInvoicePayable({ status: InvoiceStatus.PARTIALLY_PAID_WAITING, expiresAt: EARLIER }, NOW),
    ).toBe(false);
  });

  it('is false for every other status', () => {
    for (const status of Object.values(InvoiceStatus)) {
      if (status === InvoiceStatus.CREATED || status === InvoiceStatus.PARTIALLY_PAID_WAITING) {
        continue;
      }
      expect(isInvoicePayable({ status, expiresAt: LATER }, NOW)).toBe(false);
    }
  });
});

describe('isInvoicePaymentSettled', () => {
  it('does not count an invoice still waiting for the rest', () => {
    expect(isInvoicePaymentSettled(InvoiceStatus.PARTIALLY_PAID_WAITING)).toBe(false);
    expect(isInvoicePaymentSettled(InvoiceStatus.PARTIALLY_PAID)).toBe(true);
  });
});
