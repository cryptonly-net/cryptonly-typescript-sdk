/** Blockchain network a crypto currency lives on. Echoed from the server enum. */
export type SupportedNetwork =
  | 'Tron'
  | 'Ethereum'
  | 'BNB'
  | 'Base'
  | 'BTC'
  | 'LTC'
  | 'Solana';

/** Token standard for non-native crypto assets. Omitted for chain-native coins. */
export type TokenType = 'erc20' | 'trc20' | 'bep20' | 'spl';

/**
 * Network fee the payer covers on each deposit: the blockchain fee of moving
 * the funds off the dedicated deposit address, and AML screening. Withheld
 * from the received amount before the commission, and added on top of
 * invoice amounts at checkout.
 */
export interface MerchantDepositNetworkFee {
  /** Fee in the currency units. */
  amount: number;
  /** ISO 8601. Fees refresh every few minutes. */
  quotedAt: string;
}

/**
 * One crypto currency from the merchant's perspective.
 *
 * `depositCommission` is the organisation's own rate, in percent (`0.5`
 * means 0.5%).
 */
export interface MerchantCurrency {
  code: string;
  name: string;
  network: SupportedNetwork;
  tokenType?: TokenType;
  decimalPlaces: number;
  /** Smallest accepted deposit; always above `depositNetworkFee.amount`. */
  minDepositAmount: number;
  /**
   * Current payer network fee (blockchain fee and AML screening). `null`
   * while no live quote exists; new deposits in this currency are refused
   * until one does.
   */
  depositNetworkFee: MerchantDepositNetworkFee | null;
  minWithdrawalAmount: number;
  /** The organisation's deposit commission in percent: `0.5` means 0.5%. */
  depositCommission: number;
  /** Smart contract address for token currencies; `null` for native coins. */
  contractAddress: string | null;
  imageUrl: string | null;
  /** Optional regex (as a string) for client-side address pre-validation. */
  addressMask: string | null;
  /**
   * Whether payers of this account can use the currency (checkout, deposits).
   * Withdrawals and conversions stay available when it is false.
   */
  depositEnabled: boolean;
}

/** `GET /currencies` response wrapper: `{ data: MerchantCurrency[] }`. */
export interface MerchantCurrencyListResponse {
  data: MerchantCurrency[];
}

/** Optional filter for `GET /currencies`. */
export interface ListMerchantCurrenciesQuery {
  network?: SupportedNetwork;
}

/** One fiat (settlement) currency. Used as `fiatCurrencyCode` on `POST /invoice`. */
export interface MerchantFiatCurrency {
  code: string;
  name: string;
  decimalPlaces: number;
  minInvoiceAmount: number;
}

/** `GET /currencies/fiat` response wrapper: `{ data: MerchantFiatCurrency[] }`. */
export interface MerchantFiatCurrencyListResponse {
  data: MerchantFiatCurrency[];
}
