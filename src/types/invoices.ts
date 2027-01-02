import type { DepositStatus, InvoiceStatus } from './status';
import type { ApiVersion, FeePayer, ListParams, Metadata, Network } from './common';
import type { PaymentFees } from './payments';

export interface InvoiceItem {
  name: string;
  quantity: number;
  /** Price of one unit, in the invoice currency. */
  unitPrice: string;
}

export interface CreateInvoiceUrls {
  /** HTTPS address that receives this invoice's webhooks. Defaults to the one set in the dashboard. */
  webhook?: string;
  /** Where the payment page sends the customer after a payment. */
  success?: string;
  /** Where the payment page sends the customer when the payment failed or fell short. */
  failure?: string;
  /** Where the payment page sends the customer back to, e.g. from an expired invoice. */
  return?: string;
}

export interface CreateInvoiceParams {
  /**
   * What the customer owes, in `currency`, as a decimal string. Send
   * `amount`, `items`, or both; when both are sent they must add up.
   */
  amount?: string;
  /** Fiat currency of the invoice, e.g. `USD`. See `currencies.list()`. */
  currency: string;
  /**
   * Your own identifier, unique within the account. A second invoice with the
   * same reference is refused with 409 `invoice.referenceTaken`, and the error
   * carries the existing invoice id in `details.existingId`.
   */
  reference?: string;
  /** Number shown to the customer on the payment page. */
  number?: string;
  description?: string;
  items?: InvoiceItem[];
  /** Your identifier of the customer. */
  customerId?: string;
  metadata?: Metadata;
  /**
   * Who pays the commission on this invoice, and the auto-conversion
   * commission of a payment the account converts. Defaults to the account
   * setting.
   */
  commissionPaidBy?: FeePayer;
  /** How long the invoice can be paid. Defaults to 24 hours. */
  expiresInMinutes?: number;
  urls?: CreateInvoiceUrls;
  /** Whether AI agents may pay the invoice over x402. Defaults to true. */
  x402?: boolean;
}

export interface InvoiceUrls {
  /** The hosted payment page. Send the customer here. */
  payment: string;
  /** Where an AI agent pays the invoice over x402; null when that is off. */
  x402: string | null;
  webhook: string | null;
  success: string | null;
  failure: string | null;
  return: string | null;
}

/** One crypto payment toward an invoice. */
export interface Payment extends PaymentFees {
  id: string;
  status: DepositStatus;
  channel: 'address' | 'x402';
  asset: string;
  network: Network;
  /** Address the customer pays to; null for an x402 payment. */
  address: string | null;
  txHash: string | null;
  /** Locked price of one unit of the asset in the invoice currency. */
  rate: string | null;
  /** What the customer was asked to send, in the asset. */
  expected: string;
  /** The parts of `expected`. They add up to it. */
  expectedBreakdown: {
    /** The invoice amount at the locked rate. */
    invoice: string;
    networkFee: string;
    /** The commission, when the customer pays it; otherwise zero. */
    commission: string;
    /**
     * The auto-conversion commission, when the customer pays the commission
     * and the account converts this asset; otherwise zero.
     */
    conversionCommission: string;
  };
  /** The payment arrived after the invoice had expired. */
  afterExpiry: boolean;
  createdAt: string;
  completedAt: string | null;
}

export interface Invoice {
  id: string;
  accountId: string;
  reference: string | null;
  number: string | null;
  status: InvoiceStatus;
  /**
   * Why the invoice is `suspended` (`complianceReview`), or `failed` because
   * the review rejected its payment (`complianceRejected`); null otherwise.
   */
  statusReason: string | null;
  /** What the customer owes, in `currency`. */
  amount: string;
  /** Fiat currency of `amount`, `paid`, `due` and `overpaid`. */
  currency: string;
  /** Value received toward the invoice, without the network fee. */
  paid: string;
  /** What is still missing. */
  due: string;
  /** What was received beyond `amount`. */
  overpaid: string;
  commissionPaidBy: FeePayer;
  /**
   * How much less than `amount` the invoice may receive and still be `paid`,
   * as a fraction: `"0.001"` is 0.1%. The account setting at the time the
   * invoice was created; you are credited what arrived.
   */
  underpaymentTolerance: string;
  description: string | null;
  items: InvoiceItem[];
  customerId: string | null;
  metadata: Metadata;
  urls: InvoiceUrls;
  /**
   * Crypto payments received, newest first: the completed ones, and any held by
   * a compliance review (`suspended`) or rejected by it (`failed`). Empty until
   * a payment completes; more than one when the customer paid the rest of an
   * underpaid invoice.
   */
  payments: Payment[];
  createdVia: 'api' | 'dashboard' | null;
  apiVersion: ApiVersion;
  /** Moves to 15 minutes after a short payment that arrives with less time left. */
  expiresAt: string;
  /** Time of the last payment, set once the invoice is `paid`, `partially_paid` or `overpaid`. */
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListInvoicesParams extends ListParams {
  /** Only the invoice with this reference. An unused reference gives an empty list. */
  reference?: string;
  status?: InvoiceStatus;
  /** Created at or after this time (ISO 8601). */
  createdFrom?: string;
  /** Created before this time (ISO 8601). */
  createdTo?: string;
}
