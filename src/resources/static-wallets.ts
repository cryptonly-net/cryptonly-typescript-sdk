import { send } from '../http/transport';
import type { Page, RequestOptions } from '../types/common';
import type {
  CreatedStaticWallet,
  CreateStaticWalletParams,
  ListStaticWalletsParams,
  StaticWallet,
  UpdateStaticWalletParams,
} from '../types/static-wallets';
import { idSegment, Resource } from './base';

/** Permanent addresses, one per payer and network. Payments to them are deposits. */
export class StaticWalletsResource extends Resource {
  /**
   * Returns the wallet in use for this `reference` and `network`, unchanged,
   * or creates one; `isNew` says which. Check `status` before you show the
   * address. A blocked wallet does not count: the call creates a new one.
   * `customerId`, `metadata` and `webhookUrl` only apply to a new wallet.
   *
   * The call is safe to repeat, so it takes no `idempotencyKey`: a replayed
   * answer could hold a wallet that was blocked since.
   */
  async create(
    params: CreateStaticWalletParams,
    options?: Omit<RequestOptions, 'idempotencyKey'>,
  ): Promise<CreatedStaticWallet> {
    const { status, body } = await send<{ data: StaticWallet }>(this.ctx, {
      method: 'POST',
      path: '/v2/static-wallets',
      body: params,
      options,
      withoutIdempotencyKey: true,
    });
    return { ...body.data, isNew: status === 201 };
  }

  get(id: string, options?: RequestOptions): Promise<StaticWallet> {
    return this.getOne(`/v2/static-wallets/${idSegment(id)}`, options);
  }

  /** One page of static wallets, newest first. */
  list(
    params: ListStaticWalletsParams = {},
    options?: RequestOptions,
  ): Promise<Page<StaticWallet>> {
    return this.getPage('/v2/static-wallets', params, options);
  }

  listAll(
    params: ListStaticWalletsParams = {},
    options?: RequestOptions,
  ): AsyncGenerator<StaticWallet, void, undefined> {
    return this.iterate('/v2/static-wallets', params, options);
  }

  /** Changes `metadata` and `webhookUrl`, whatever the status. */
  update(
    id: string,
    params: UpdateStaticWalletParams,
    options?: RequestOptions,
  ): Promise<StaticWallet> {
    return this.patchOne(`/v2/static-wallets/${idSegment(id)}`, params, options);
  }

  /**
   * Turns the wallet off. Payments are still credited until `creditedUntil`,
   * 8 hours from now; stop showing the address. Repeating it changes nothing.
   */
  disable(id: string, options?: RequestOptions): Promise<StaticWallet> {
    return this.postOne(`/v2/static-wallets/${idSegment(id)}/disable`, undefined, options);
  }

  /**
   * Turns a disabled wallet on again, with the same address. Payments sent
   * after `creditedUntil` are not credited by this. Refused when the limit is
   * reached (`staticWallet.limitReached`) or the reference or the customer is
   * blocked (`staticWallet.referenceBlocked`, `staticWallet.customerBlocked`).
   */
  enable(id: string, options?: RequestOptions): Promise<StaticWallet> {
    return this.postOne(`/v2/static-wallets/${idSegment(id)}/enable`, undefined, options);
  }
}
