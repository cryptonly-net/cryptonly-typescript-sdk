/** Statuses of an invoice. */
export const InvoiceStatus = {
  CREATED: 'created',
  PROCESSING: 'processing',
  PAID: 'paid',
  /** Less than the amount arrived; the customer can pay the rest (`due`) until `expiresAt`. */
  PARTIALLY_PAID_WAITING: 'partially_paid_waiting',
  /** Less than the amount arrived and nothing more can. Final. */
  PARTIALLY_PAID: 'partially_paid',
  OVERPAID: 'overpaid',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
  /** Final. With `statusReason: 'complianceRejected'` a compliance review rejected the payment. */
  FAILED: 'failed',
  /** A payment is held for a compliance review. Ends in a paid status or `failed`. */
  SUSPENDED: 'suspended',
} as const;

export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

/**
 * Whether the invoice ended with money received: paid in full, in part or in
 * excess. False for `partially_paid_waiting`, which is not final.
 */
export function isInvoicePaymentSettled(status: InvoiceStatus): boolean {
  return (
    status === InvoiceStatus.PAID ||
    status === InvoiceStatus.PARTIALLY_PAID ||
    status === InvoiceStatus.OVERPAID
  );
}

/**
 * Whether the customer can still pay the invoice on its payment page: nothing
 * arrived yet (`created`) or part did and the rest is awaited
 * (`partially_paid_waiting`), and the invoice has not expired.
 */
export function isInvoicePayable(
  invoice: { status: InvoiceStatus; expiresAt: string },
  now: Date = new Date(),
): boolean {
  return (
    (invoice.status === InvoiceStatus.CREATED ||
      invoice.status === InvoiceStatus.PARTIALLY_PAID_WAITING) &&
    Date.parse(invoice.expiresAt) > now.getTime()
  );
}

/** Statuses of a deposit, and of a payment toward an invoice. */
export const DepositStatus = {
  CREATED: 'created',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  /** Held for a compliance review. Ends in `completed` or `failed`. */
  SUSPENDED: 'suspended',
  /** Not credited. Final. */
  FAILED: 'failed',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
} as const;

export type DepositStatus = (typeof DepositStatus)[keyof typeof DepositStatus];

/** Statuses of a static wallet. */
export const StaticWalletStatus = {
  /** Payments are credited. */
  ACTIVE: 'active',
  /** Payments are on hold. Stop showing the address until it is active again. */
  FROZEN: 'frozen',
  /** You turned it off. Payments are credited until `creditedUntil`. */
  DISABLED: 'disabled',
  /** Permanently closed. Create the wallet again to get a new address. */
  BLOCKED: 'blocked',
} as const;

export type StaticWalletStatus = (typeof StaticWalletStatus)[keyof typeof StaticWalletStatus];

/** Statuses of a withdrawal. */
export const WithdrawalStatus = {
  CREATED: 'created',
  /** Held for a compliance review before it is sent. Ends in `processing` or `failed`. */
  SUSPENDED: 'suspended',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

export type WithdrawalStatus = (typeof WithdrawalStatus)[keyof typeof WithdrawalStatus];
