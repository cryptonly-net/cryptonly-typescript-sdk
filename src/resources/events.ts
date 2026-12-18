import type { Page, RequestOptions } from '../types/common';
import type { EventRecord, ListEventsParams } from '../types/events';
import { idSegment, Resource } from './base';

export class EventsResource extends Resource {
  /**
   * Webhook events of the account, newest first, with the state of their
   * delivery. After downtime, list `{ status: 'failed' }` and handle or
   * resend what you missed.
   */
  list(params: ListEventsParams = {}, options?: RequestOptions): Promise<Page<EventRecord>> {
    return this.getPage('/v2/events', params, options);
  }

  listAll(
    params: ListEventsParams = {},
    options?: RequestOptions,
  ): AsyncGenerator<EventRecord, void, undefined> {
    return this.iterate('/v2/events', params, options);
  }

  get(id: string, options?: RequestOptions): Promise<EventRecord> {
    return this.getOne(`/v2/events/${idSegment(id)}`, options);
  }

  /**
   * Sends the event to its address once more, now, and returns it with the
   * outcome in `delivery`. The webhook carries the same id and body.
   */
  resend(id: string, options?: RequestOptions): Promise<EventRecord> {
    return this.postOne(`/v2/events/${idSegment(id)}/resend`, undefined, options);
  }
}
