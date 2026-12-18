import type { Page, RequestOptions } from '../types/common';
import type {
  CreateWithdrawalParams,
  CreateWithdrawalQuoteParams,
  ListWithdrawalsParams,
  Withdrawal,
  WithdrawalQuote,
} from '../types/withdrawals';
import { idSegment, Resource } from './base';

export class WithdrawalsResource extends Resource {
  /**
   * Prices a withdrawal: the network fee and what leaves each balance. The
   * quote reserves nothing and expires in about a minute; a new quote with
   * the same `reference` replaces it.
   */
  quote(params: CreateWithdrawalQuoteParams, options?: RequestOptions): Promise<WithdrawalQuote> {
    return this.postOne('/v2/withdrawal-quotes', params, options);
  }

  /** Creates the withdrawal a quote describes and debits the balance. */
  create(params: CreateWithdrawalParams, options?: RequestOptions): Promise<Withdrawal> {
    return this.postOne('/v2/withdrawals', params, options);
  }

  get(id: string, options?: RequestOptions): Promise<Withdrawal> {
    return this.getOne(`/v2/withdrawals/${idSegment(id)}`, options);
  }

  list(params: ListWithdrawalsParams = {}, options?: RequestOptions): Promise<Page<Withdrawal>> {
    return this.getPage('/v2/withdrawals', params, options);
  }

  listAll(
    params: ListWithdrawalsParams = {},
    options?: RequestOptions,
  ): AsyncGenerator<Withdrawal, void, undefined> {
    return this.iterate('/v2/withdrawals', params, options);
  }
}
