import type { Page, RequestOptions } from '../types/common';
import type { CreateDepositParams, Deposit, ListDepositsParams } from '../types/deposits';
import { idSegment, Resource } from './base';

export class DepositsResource extends Resource {
  /** Opens an address that receives one asset, without an invoice. */
  create(params: CreateDepositParams, options?: RequestOptions): Promise<Deposit> {
    return this.postOne('/v2/deposits', params, options);
  }

  get(id: string, options?: RequestOptions): Promise<Deposit> {
    return this.getOne(`/v2/deposits/${idSegment(id)}`, options);
  }

  list(params: ListDepositsParams = {}, options?: RequestOptions): Promise<Page<Deposit>> {
    return this.getPage('/v2/deposits', params, options);
  }

  listAll(
    params: ListDepositsParams = {},
    options?: RequestOptions,
  ): AsyncGenerator<Deposit, void, undefined> {
    return this.iterate('/v2/deposits', params, options);
  }
}
