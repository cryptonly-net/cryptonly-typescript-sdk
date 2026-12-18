import type { RequestOptions } from '../types/common';
import type { ListX402SettlementsParams, X402Settlement, X402SettlementList } from '../types/x402';
import { idSegment, Resource } from './base';

/**
 * x402 payments settled for the account. These routes have no API version
 * and page by number.
 */
export class X402SettlementsResource extends Resource {
  list(
    query: ListX402SettlementsParams = {},
    options?: RequestOptions,
  ): Promise<X402SettlementList> {
    return this.getList('/x402/settlements', query, options);
  }

  get(id: string, options?: RequestOptions): Promise<X402Settlement> {
    return this.getOne(`/x402/settlements/${idSegment(id)}`, options);
  }
}
