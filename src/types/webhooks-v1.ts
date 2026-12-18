/**
 * The bodies of API v1 webhooks.
 *
 * An invoice, deposit or withdrawal created through API v1 keeps sending
 * webhooks in this format for its whole life, so a handler that has moved to
 * API v2 still receives them for older resources. `verifyWebhook` returns
 * them as `{ version: 1, envelope }`. Amounts here are JSON numbers.
 */
import type { DepositStatus, InvoiceStatus, WithdrawalStatus } from './status';

/** Fee breakdown of a completed payment in an API v1 webhook. */
export interface WebhookV1Settlement {
  amountPaid: number;
  amountPaidUsd: number;
  commissionAmount: number;
  commissionAmountUsd: number;
  /** Fee of the payer's own inbound transaction, paid by the payer's wallet. */
  networkFeeAmount: number;
  networkFeeAmountUsd: number;
  networkFeeCurrencyCode: string;
  /**
   * `amountPaid` minus the withheld network fee and `commissionAmount`, in the
   * paid currency. The withheld fee is `amountPaid - netAmount - commissionAmount`.
   */
  netAmount: number;
  netAmountUsd: number;
  /** Present when the credit was auto-converted; the balance received `toAmount` of `toAssetCode`. */
  conversion?: {
    toAssetCode: string;
    toAmount: number;
    /** In the paid currency, conversion commission included. */
    fromAmount: number;
    commissionAmount: number;
    commissionAmountUsd: number;
  };
  txHash?: string;
  completedAt: string;
}

export interface WebhookV1Invoice {
  id: string;
  accountId: string;
  orderId?: string;
  amount: number;
  fiatCurrencyCode: string;
  items: { name: string; quantity: number; cost: number }[];
  status: InvoiceStatus;
  /** Status immediately before this change. */
  previousStatus?: InvoiceStatus;
  /** A code such as `USDT_TRC20`; set once the customer picked a currency. */
  cryptoCurrencyCode?: string;
  cryptoAmountExpected?: number;
  cryptoAmountReceived?: number;
  address?: string;
  txHash?: string;
  settlement?: WebhookV1Settlement;
  description?: string;
  number?: string;
  webhookUrl?: string;
  returnUrl?: string;
  successUrl?: string;
  failedUrl?: string;
  expiresAt: string;
  createdAt: string;
  paidAt?: string;
  customerId?: string;
  customPayload?: string;
  paymentPageUrl: string;
  x402Url?: string;
  paymentChannel?: 'address' | 'x402';
  source?: 'api' | 'admin_panel';
}

export interface WebhookV1Deposit {
  id: string;
  accountId: string;
  orderId?: string;
  customerId?: string;
  status: DepositStatus;
  previousStatus?: DepositStatus;
  cryptoCurrencyCode: string;
  address?: string;
  depositTransactionHash?: string | null;
  actuallyReceivedAmount?: number | null;
  actuallyReceivedAmountUsd?: number | null;
  settlement?: WebhookV1Settlement;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookV1Withdrawal {
  id: string;
  orderId: string;
  accountId: string;
  cryptoCurrencyCode: string;
  address: string;
  amount: number;
  transactionHash?: string | null;
  status: WithdrawalStatus;
  previousStatus?: WithdrawalStatus;
  convertId: string | null;
  feeAmount: number;
  feeAmountUsd: number;
  amountUsd: number;
  debitedAmount: number;
  customData?: Record<string, unknown>;
  webhookUrl?: string;
  source?: 'api' | 'admin_panel';
  createdAt: string;
  updatedAt: string;
  quoteId: string | null;
  transferId: string | null;
}

interface V1Envelope<TEvent extends string, TData> {
  event: TEvent;
  data: TData;
  /** When this attempt was sent; it changes on every retry. */
  timestamp: string;
}

/** An API v1 webhook body: `{event, data, timestamp}`. Branch on `event`. */
export type WebhookV1Envelope =
  | V1Envelope<'invoice.statusChanged', WebhookV1Invoice>
  | V1Envelope<'deposit.statusChanged', WebhookV1Deposit>
  | V1Envelope<'withdrawal.statusChanged', WebhookV1Withdrawal>;
