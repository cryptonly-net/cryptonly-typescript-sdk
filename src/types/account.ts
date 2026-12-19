import type { AssetAmount, FeePayer, Network } from './common';

/** The account the API key belongs to, with the fees it is charged. */
export interface Account {
  id: string;
  name: string;
  fees: {
    commission: {
      /** Commission on received payments, as a fraction: `"0.005"` is 0.5%. Null until it is set. */
      rate: string | null;
      /**
       * Who pays the commission on invoices that do not set `commissionPaidBy`.
       * A customer who pays it also pays the auto-conversion commission
       * (`conversion.autoRate`) of a payment the account converts.
       */
      paidBy: FeePayer;
    };
    conversion: {
      /**
       * Commission on deposits converted as they are credited. Paid by whoever
       * pays the commission (`commission.paidBy`).
       */
      autoRate: string;
      /** Commission on conversions made in the dashboard or to cover a withdrawal. */
      manualRate: string;
    };
  };
  autoConversion: {
    /**
     * `off`: credits stay in the paid asset. `all`: every credit is converted
     * into `toAsset`. `perAsset`: only the assets listed in `rules`.
     */
    mode: 'off' | 'all' | 'perAsset';
    toAsset: string | null;
    rules: { fromAsset: string; toAsset: string }[];
  };
  /**
   * How much less than its amount an invoice may receive and still be `paid`,
   * as a fraction: `"0.001"` is 0.1%. Set in the dashboard, from 0 to 5%; each
   * invoice keeps the value it was created with.
   */
  underpaymentTolerance: string;
}

/** The balance of one asset. */
export type Balance = AssetAmount;

/** An asset on one network. */
export interface AssetNetwork {
  network: Network;
  /** Token standard; null for the network's own coin. */
  standard: string | null;
  contractAddress: string | null;
  /** Decimal places of amounts of the asset on this network. */
  decimals: number;
  /** Regular expression a withdrawal address must match. */
  addressPattern: string | null;
  imageUrl: string | null;
  deposit: {
    /** Whether payers of this account can use the asset on this network. */
    enabled: boolean;
    /** Smallest deposit that is credited, already raised to cover the network fee. */
    minimumAmount: string;
    /** What a payer is charged on top of an invoice; null while no quote is available. */
    networkFee: { amount: string; quotedAt: string } | null;
  };
  withdrawal: {
    minimumAmount: string;
  };
  /** The code API v1 used for this asset on this network, e.g. `USDT_TRC20`. */
  v1Code: string;
}

/** A crypto asset and the networks it moves on. */
export interface Asset {
  asset: string;
  name: string;
  /** Decimal places of balances in this asset. */
  decimals: number;
  imageUrl: string | null;
  networks: AssetNetwork[];
}

export interface ListAssetsParams {
  asset?: string;
  network?: Network;
}

/** A fiat currency an invoice can be priced in. */
export interface Currency {
  /** Fiat currency code, e.g. `USD`. */
  currency: string;
  name: string;
  decimals: number;
  minimumInvoiceAmount: string;
}
