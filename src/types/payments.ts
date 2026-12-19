import type { AssetAmount, FeePayer, ValuedAmount } from './common';

/** The network fee of a payment. */
export interface NetworkFee extends ValuedAmount {
  /**
   * `customer`: added on top of the invoice amount the customer sends.
   * `merchant`: taken from what arrived (deposits without an invoice, withdrawals).
   */
  paidBy: FeePayer;
}

/** The Cryptonly commission on a payment. */
export interface Commission extends ValuedAmount {
  /** The rate the commission came to, as a fraction: `"0.005"` is 0.5%. */
  rate: string | null;
  /**
   * `merchant`: taken from what the customer sent. `customer`: added on top
   * of the invoice amount, so the invoice amount is credited in full.
   */
  paidBy: FeePayer;
}

export interface ConversionCommission extends ValuedAmount {
  /** As a fraction. `"0"` between USDT and USDC. */
  rate: string | null;
  /**
   * `merchant`: taken from what was credited. `customer`: added on top of the
   * invoice amount when the customer pays the commission, so the invoice
   * amount is converted in full.
   */
  paidBy: FeePayer;
}

/** A conversion of one asset into another. */
export interface Conversion {
  /** What went into the conversion. */
  from: AssetAmount;
  /** Taken from `from`, in its asset. `paidBy` says who paid it. */
  commission: ConversionCommission;
  /** `from` minus `commission`: what was converted. */
  converted: AssetAmount;
  /** Units of `to.asset` per unit of `converted.asset`. */
  rate: string | null;
  /** What came out of the conversion. */
  to: AssetAmount;
}

/**
 * Where the money of a payment went, in order:
 * `received` → `networkFee` → `commission` → `net` → `conversion` → `credited`.
 */
export interface PaymentFees {
  /** Amount that arrived on-chain, in the paid asset. Null until a transaction is seen. */
  received: string | null;
  networkFee: NetworkFee;
  /** Null until the payment completes. */
  commission: Commission | null;
  /**
   * `received` minus `networkFee` minus `commission`. It includes a conversion
   * commission the customer paid on top, which `conversion.commission` then
   * takes. Null until the payment completes.
   */
  net: ValuedAmount | null;
  /** Set when the account converted `net` into another asset as it was credited. */
  conversion: Conversion | null;
  /** What the balance received: `net`, or `conversion.to` after a conversion. */
  credited: AssetAmount | null;
  /** Currency of every `value`: the invoice currency, or USD for a deposit without an invoice. */
  valueCurrency: string;
}
