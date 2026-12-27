import { request, requestData, TransportContext } from '../http/transport';
import type { ListParams, Page, RequestOptions } from '../types/common';

/** @internal What the resource clients share. */
export abstract class Resource {
  constructor(protected readonly ctx: TransportContext) {}

  protected getOne<T>(path: string, options?: RequestOptions, query?: object): Promise<T> {
    return requestData<T>(this.ctx, { method: 'GET', path, query, options });
  }

  protected postOne<T>(path: string, body: unknown, options?: RequestOptions): Promise<T> {
    return requestData<T>(this.ctx, { method: 'POST', path, body, options });
  }

  protected patchOne<T>(path: string, body: unknown, options?: RequestOptions): Promise<T> {
    return requestData<T>(this.ctx, { method: 'PATCH', path, body, options });
  }

  /** A list answer as it arrived: `data` with its paging fields beside it. */
  protected getList<L extends { data: unknown }>(
    path: string,
    query: object,
    options?: RequestOptions,
  ): Promise<L> {
    return request<L>(this.ctx, { method: 'GET', path, query, options });
  }

  protected getPage<T>(path: string, query: object, options?: RequestOptions): Promise<Page<T>> {
    return this.getList<Page<T>>(path, query, options);
  }

  /** Every item of a list, fetched page by page as the loop asks for more. */
  protected async *iterate<T, P extends ListParams>(
    path: string,
    params: P,
    options?: RequestOptions,
  ): AsyncGenerator<T, void, undefined> {
    let cursor = params.cursor;
    for (;;) {
      const page = await this.getPage<T>(path, { ...params, cursor }, options);
      yield* page.data;
      if (!page.pagination.hasMore || !page.pagination.nextCursor) return;
      cursor = page.pagination.nextCursor;
    }
  }
}

/** @internal Ids go into the path; anything unexpected is encoded. */
export function idSegment(id: string): string {
  if (typeof id !== 'string' || id === '') {
    throw new TypeError('id must be a non-empty string');
  }
  return encodeURIComponent(id);
}
