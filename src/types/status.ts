/** Statuses of an invoice. */
export const InvoiceStatus = {
  CREATED: 'created',
  PROCESSING: 'processing',
  PAID: 'paid',
  PARTIALLY_PAID: 'partially_paid',
  OVERPAID: 'overpaid',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
  FAILED: 'failed',
  SUSPENDED: 'suspended',
} as const;

export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

/** Whether money arrived for the invoice: paid in full, in part or in excess. */
export function isInvoicePaymentSettled(status: InvoiceStatus): boolean {
  return (
    status === InvoiceStatus.PAID ||
    status === InvoiceStatus.PARTIALLY_PAID ||
    status === InvoiceStatus.OVERPAID
  );
}

/** Statuses of a deposit, and of a payment toward an invoice. */
export const DepositStatus = {
  CREATED: 'created',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  SUSPENDED: 'suspended',
  FAILED: 'failed',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
} as const;

export type DepositStatus = (typeof DepositStatus)[keyof typeof DepositStatus];

/** Statuses of a withdrawal. */
export const WithdrawalStatus = {
  CREATED: 'created',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

export type WithdrawalStatus = (typeof WithdrawalStatus)[keyof typeof WithdrawalStatus];
