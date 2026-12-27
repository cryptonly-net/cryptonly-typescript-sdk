import type { StaticWalletStatus } from './status';
import type { ApiVersion, ListParams, Metadata, Network, ValuedAmount } from './common';

/** `customerId`, `metadata` and `webhookUrl` are ignored when the wallet exists already. */
export interface CreateStaticWalletParams {
  /**
   * Your identifier of the payer, up to 255 characters. Use one reference per
   * payer: when payments to an address are put on hold, all of them are.
   * It must not start or end with whitespace.
   */
  reference: string;
  /** The address takes every asset of this network. `solana` is not available yet. */
  network: Network;
  /** Your identifier of the customer, copied to the wallet's deposits. It cannot be changed later. */
  customerId?: string;
  metadata?: Metadata;
  /**
   * HTTPS address that receives the webhooks of the wallet and its deposits.
   * Defaults to the deposit address set in the dashboard.
   */
  webhookUrl?: string;
}

/** A field you leave out stays as it is. */
export interface UpdateStaticWalletParams {
  /** Replaces the stored metadata; `{}` clears it. */
  metadata?: Metadata;
  /** `null` goes back to the default address set in the dashboard. */
  webhookUrl?: string | null;
}

/** An asset a static wallet takes, with its current terms. */
export interface StaticWalletAsset {
  asset: string;
  /** Smallest payment that is credited, in the asset. */
  minimumAmount: string;
  /** Taken from each payment, valued in USD. Null while there is no exchange rate for the asset. */
  networkFee: ValuedAmount | null;
}

/** A permanent address of one payer. Every payment to it becomes a deposit. */
export interface StaticWallet {
  id: string;
  accountId: string;
  /** Your identifier of the payer. One wallet is in use per account, reference and network. */
  reference: string;
  customerId: string | null;
  network: Network;
  address: string;
  /** Show the address only while it is `active`. */
  status: StaticWalletStatus;
  /** Until when payments to a wallet you disabled are credited; null otherwise. */
  creditedUntil: string | null;
  assets: StaticWalletAsset[];
  metadata: Metadata;
  webhookUrl: string | null;
  apiVersion: ApiVersion;
  lastDepositAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** What `staticWallets.create` returns. */
export interface CreatedStaticWallet extends StaticWallet {
  /**
   * True when this call created the wallet, false when it was in use already
   * and is returned unchanged. Set by the SDK from the HTTP status.
   */
  isNew: boolean;
}

export interface ListStaticWalletsParams extends ListParams {
  /** Only wallets with this reference: one in use per network, and blocked ones. */
  reference?: string;
  customerId?: string;
  network?: Network;
  status?: StaticWalletStatus;
  createdFrom?: string;
  createdTo?: string;
}
