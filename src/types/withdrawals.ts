import type { WithdrawalStatus } from './status';
import type {
  ApiVersion,
  AssetAmount,
  ListParams,
  Metadata,
  Network,
  ValuedAmount,
} from './common';
import type { Conversion, NetworkFee } from './payments';

export interface CreateWithdrawalQuoteParams {
  asset: string;
  network: Network;
  /** Address the funds are sent to. */
  address: string;
  /** What the address receives, in the asset. */
  amount: string;
  /**
   * Your own identifier for the withdrawal, unique within the account. A new
   * quote for the same reference replaces the previous one; once a withdrawal
   * was created from it the reference is taken.
   */
  reference: string;
  /** Let another asset be converted to cover what the balance in the withdrawal asset lacks. */
  allowConversion?: boolean;
}

interface WithdrawalTerms {
  reference: string;
  asset: string;
  network: Network;
  address: string;
  /** What the address receives, in the asset. */
  amount: string;
  /** Set when another asset is converted to cover a shortfall of the withdrawal asset. */
  conversion: Conversion | null;
  /**
   * What leaves the balances, one entry per asset: the amount plus the
   * network fee in the withdrawal asset, and the other asset when a
   * conversion covers a shortfall.
   */
  debits: AssetAmount[];
  /** Currency of every `value` here. */
  valueCurrency: string;
}

/** The terms of a withdrawal, valid until `expiresAt`. Nothing is reserved. */
export interface WithdrawalQuote extends WithdrawalTerms {
  /** Pass it to `withdrawals.create({ quoteId })`. */
  id: string;
  /** Network fee the withdrawal is charged. It is the most the transfer can cost. */
  networkFee: ValuedAmount;
  expiresAt: string;
}

export interface CreateWithdrawalParams {
  quoteId: string;
  metadata?: Metadata;
  /** HTTPS address that receives this withdrawal's webhooks. Defaults to the one set in the dashboard. */
  webhookUrl?: string;
}

export interface Withdrawal extends WithdrawalTerms {
  id: string;
  accountId: string;
  status: WithdrawalStatus;
  /**
   * Why the withdrawal is `suspended` (`complianceReview`), or `failed` because
   * the review rejected it (`complianceRejected`); null otherwise.
   */
  statusReason: string | null;
  txHash: string | null;
  networkFee: NetworkFee;
  quoteId: string | null;
  metadata: Metadata;
  webhookUrl: string | null;
  createdVia: 'api' | 'dashboard' | null;
  apiVersion: ApiVersion;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListWithdrawalsParams extends ListParams {
  reference?: string;
  status?: WithdrawalStatus;
  asset?: string;
  createdFrom?: string;
  createdTo?: string;
}
