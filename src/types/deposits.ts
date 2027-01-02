import type { DepositStatus } from './status';
import type { ApiVersion, ListParams, Metadata, Network } from './common';
import type { PaymentFees } from './payments';

export interface CreateDepositParams {
  /** Asset to receive, e.g. `USDT`. See `assets.list()`. */
  asset: string;
  network: Network;
  /**
   * Your own identifier, unique within the account. A second deposit with the
   * same reference is refused with 409 `deposit.referenceTaken`.
   */
  reference?: string;
  /** Your identifier of the customer. */
  customerId?: string;
  metadata?: Metadata;
  /** HTTPS address that receives this deposit's webhooks. Defaults to the one set in the dashboard. */
  webhookUrl?: string;
}

/** A payment without an invoice: to an address opened for it, or to a static wallet. */
export interface Deposit extends PaymentFees {
  id: string;
  accountId: string;
  /** Your identifier of the deposit; null for a payment to a static wallet. */
  reference: string | null;
  /** The static wallet the payment arrived on; null for any other deposit. */
  staticWallet: { id: string; reference: string } | null;
  status: DepositStatus;
  /**
   * Why the deposit is `suspended` (`complianceReview`), `cancelled` or
   * `failed`. `complianceRejected`: the review rejected the payment.
   * `belowMinimum`: a payment to a static wallet too small to credit. Null
   * otherwise, and for a payment to a static wallet that is on hold or was not
   * accepted.
   */
  statusReason: string | null;
  asset: string;
  /** Where the payment arrived; the network you requested until then. */
  network: Network;
  /** The network you requested, when the payment arrived on another one; null otherwise. */
  requestedNetwork: Network | null;
  address: string | null;
  /** Smallest amount that is credited, in the asset. */
  minimumAmount: string;
  txHash: string | null;
  customerId: string | null;
  metadata: Metadata;
  webhookUrl: string | null;
  apiVersion: ApiVersion;
  /** Null for a payment to a static wallet. */
  expiresAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListDepositsParams extends ListParams {
  reference?: string;
  /** Only payments to this static wallet. */
  staticWalletId?: string;
  /** Only deposits of this customer. */
  customerId?: string;
  status?: DepositStatus;
  asset?: string;
  createdFrom?: string;
  createdTo?: string;
}
