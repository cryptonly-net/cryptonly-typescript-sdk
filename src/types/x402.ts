/**
 * `submitted`: broadcast, not confirmed yet. `confirmed`: on chain.
 * `credited` (balance mode only): confirmed and credited to the account
 * balance. `failed`: see `errorReason`.
 */
export type X402SettlementStatus = 'submitted' | 'confirmed' | 'credited' | 'failed';

/** `paid`: confirmed or credited. `pending`: submitted. */
export type X402SettlementOutcome = 'paid' | 'pending' | 'failed';

/**
 * `wallet`: paid to a verified merchant wallet. `balance` (Base): paid to
 * the account's settlement address and credited to its balance.
 */
export type X402PayoutMode = 'wallet' | 'balance';

/**
 * `facilitator`: settled through `/x402/settle`. `chain`: a transfer to the
 * settlement address that did not go through `/x402/settle`.
 */
export type X402SettlementOrigin = 'facilitator' | 'chain';

/** One x402 settlement from `GET /x402/settlements`. */
export interface X402Settlement {
  id: string;
  status: X402SettlementStatus;
  accountId: string;
  payoutMode: X402PayoutMode;
  origin: X402SettlementOrigin;
  /** CAIP-2, e.g. `eip155:8453`. */
  network: string;
  /** Token contract. */
  asset: string;
  /** Atomic units of `asset`. */
  amount: string;
  payer: string;
  payTo: string;
  /** Empty until the settlement is broadcast. */
  transaction: string;
  /** Set when `status` is `failed`. */
  errorReason: string | null;
  /** Cryptonly fee, atomic units of `feeCurrency`; `0` within the free tier. */
  fee: string;
  /** Wallet mode: USDC, charged to the x402 credits. Balance mode: the settled asset. */
  feeCurrency: string | null;
  /** `resource.url` from the payment. */
  resourceUrl: string | null;
  resourceId: string | null;
  createdAt: string;
  confirmedAt: string | null;
  creditedAt: string | null;
}

/**
 * A page of x402 settlements. These routes have no API version and page by
 * number, unlike the cursor lists of API v2.
 */
export interface X402SettlementList {
  data: X402Settlement[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface ListX402SettlementsParams {
  page?: number;
  limit?: number;
  status?: X402SettlementStatus;
  /** Combines with `status`: both must match. */
  outcome?: X402SettlementOutcome;
  /** Payments for one resource. */
  resourceId?: string;
  /** ISO 8601. Settlements created at or after this instant. */
  from?: string;
  /** ISO 8601. Settlements created at or before this instant. */
  to?: string;
  payer?: string;
  payTo?: string;
  /** Transaction hash, exact match. */
  transaction?: string;
}
