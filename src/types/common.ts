/** Networks the API names; an asset on a network is always `asset` + `network`. */
export type Network =
  | 'tron'
  | 'ethereum'
  | 'bsc'
  | 'base'
  | 'polygon'
  | 'avalanche'
  | 'arbitrum'
  | 'solana'
  | 'bitcoin'
  | 'litecoin';

/** Who pays a fee. */
export type FeePayer = 'merchant' | 'customer';

/** Which API created a resource. Its webhooks use that version. */
export type ApiVersion = 1 | 2;

/** Your own data on a resource: up to 20 string values, returned as sent. */
export type Metadata = Record<string, string>;

/** An amount of a crypto asset. Amounts are decimal strings, never floats. */
export interface AssetAmount {
  asset: string;
  amount: string;
}

/** An amount in the paid asset with its value in `valueCurrency`. */
export interface ValuedAmount {
  /** In the paid asset. */
  amount: string;
  /** The same amount in `valueCurrency`; null while there is no rate to value it at. */
  value: string | null;
}

export interface Pagination {
  /** Pass it as `cursor` to get the next page; null on the last page. */
  nextCursor: string | null;
  hasMore: boolean;
}

/** One page of a list, newest first. */
export interface Page<T> {
  data: T[];
  pagination: Pagination;
}

/** What every list accepts. */
export interface ListParams {
  /** Items per page, 1 to 100. Defaults to 20. */
  limit?: number;
  /** `pagination.nextCursor` of the previous page. Keep the same filters. */
  cursor?: string;
}

/** Per-call options. */
export interface RequestOptions {
  /**
   * Sent as `Idempotency-Key` on a POST. A retry with the same key and body
   * within 24 hours gets the first response instead of acting twice. When you
   * leave it out the SDK generates one, so its own retries are safe; pass
   * yours to make a retry after a crash of your process safe too.
   */
  idempotencyKey?: string;
  /** Aborts the call, including its retries. */
  signal?: AbortSignal;
  /** Milliseconds one attempt may take; overrides the client `timeout`. */
  timeout?: number;
}
