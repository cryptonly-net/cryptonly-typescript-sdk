import type { Page, RequestOptions } from '../types/common';
import type { CreateInvoiceParams, Invoice, ListInvoicesParams } from '../types/invoices';
import { idSegment, Resource } from './base';

export class InvoicesResource extends Resource {
  /**
   * Creates an invoice priced in a fiat currency. Send the customer to
   * `invoice.urls.payment`, where they pick an asset and pay.
   */
  create(params: CreateInvoiceParams, options?: RequestOptions): Promise<Invoice> {
    return this.postOne('/v2/invoices', params, options);
  }

  get(id: string, options?: RequestOptions): Promise<Invoice> {
    return this.getOne(`/v2/invoices/${idSegment(id)}`, options);
  }

  /** One page of invoices, newest first. */
  list(params: ListInvoicesParams = {}, options?: RequestOptions): Promise<Page<Invoice>> {
    return this.getPage('/v2/invoices', params, options);
  }

  /** Every invoice that matches, for `for await`. */
  listAll(
    params: ListInvoicesParams = {},
    options?: RequestOptions,
  ): AsyncGenerator<Invoice, void, undefined> {
    return this.iterate('/v2/invoices', params, options);
  }

  /** The invoice with this reference, or null. References are unique within the account. */
  async findByReference(reference: string, options?: RequestOptions): Promise<Invoice | null> {
    const page = await this.list({ reference, limit: 1 }, options);
    return page.data[0] ?? null;
  }

  /**
   * Cancels an invoice nobody has paid yet and returns it. Cancelling a
   * cancelled invoice returns it unchanged; an invoice with a payment is
   * refused with 409 `invoice.cannotCancel`.
   */
  cancel(id: string, options?: RequestOptions): Promise<Invoice> {
    return this.postOne(`/v2/invoices/${idSegment(id)}/cancel`, undefined, options);
  }
}
