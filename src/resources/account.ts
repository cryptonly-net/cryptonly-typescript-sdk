import type { Account, Asset, Balance, Currency, ListAssetsParams } from '../types/account';
import type { RequestOptions } from '../types/common';
import { Resource } from './base';

export class AccountResource extends Resource {
  /** The account the API key belongs to, with its fees. Needs no scope. */
  get(options?: RequestOptions): Promise<Account> {
    return this.getOne('/v2/account', options);
  }
}

export class BalancesResource extends Resource {
  /** The balance of every asset of the account. */
  list(options?: RequestOptions): Promise<Balance[]> {
    return this.getOne('/v2/balances', options);
  }
}

export class AssetsResource extends Resource {
  /** Crypto assets with the networks they move on, their minimums and fees. */
  list(params: ListAssetsParams = {}, options?: RequestOptions): Promise<Asset[]> {
    return this.getOne('/v2/assets', options, params);
  }
}

export class CurrenciesResource extends Resource {
  /** Fiat currencies an invoice can be priced in. */
  list(options?: RequestOptions): Promise<Currency[]> {
    return this.getOne('/v2/currencies', options);
  }
}
