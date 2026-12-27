import type { DepositStatus, InvoiceStatus, StaticWalletStatus, WithdrawalStatus } from './status';
import type { ApiVersion, ListParams } from './common';
import type { Deposit } from './deposits';
import type { Invoice } from './invoices';
import type { StaticWallet } from './static-wallets';
import type { Withdrawal } from './withdrawals';

export const EVENT_INVOICE_STATUS_CHANGED = 'invoice.statusChanged';
export const EVENT_DEPOSIT_STATUS_CHANGED = 'deposit.statusChanged';
export const EVENT_STATIC_WALLET_STATUS_CHANGED = 'staticWallet.statusChanged';
export const EVENT_WITHDRAWAL_STATUS_CHANGED = 'withdrawal.statusChanged';

interface WebhookEnvelope<TEvent extends string, TData> {
  /**
   * Id of the event, also sent as `x-webhook-id`. Every retry carries the
   * same id and body: use it to skip an event you already handled.
   */
  id: string;
  event: TEvent;
  apiVersion: 2;
  /** True for a test webhook sent from the dashboard. */
  test: boolean;
  /** When the event happened. It does not change on a retry. */
  createdAt: string;
  data: TData;
}

/** Sent when an invoice is created and each time its status changes. */
export type InvoiceStatusChangedEvent = WebhookEnvelope<
  typeof EVENT_INVOICE_STATUS_CHANGED,
  {
    /** Status before this change; null for the event of a new invoice. */
    previousStatus: InvoiceStatus | null;
    /** The invoice, with the status this event is about. */
    invoice: Invoice;
  }
>;

export type DepositStatusChangedEvent = WebhookEnvelope<
  typeof EVENT_DEPOSIT_STATUS_CHANGED,
  {
    /** Status before this change; null for the first event of a payment to a static wallet. */
    previousStatus: DepositStatus | null;
    deposit: Deposit;
  }
>;

/** Sent each time the status of a static wallet changes, whoever changed it. */
export type StaticWalletStatusChangedEvent = WebhookEnvelope<
  typeof EVENT_STATIC_WALLET_STATUS_CHANGED,
  {
    previousStatus: StaticWalletStatus;
    /**
     * When the status changed. Events can arrive late or out of order: save it
     * with the status and ignore an event with an older one, or you may show an
     * address that is closed.
     */
    statusChangedAt: string;
    /** The wallet, with its `status` and `creditedUntil` of that moment. */
    staticWallet: StaticWallet;
  }
>;

export type WithdrawalStatusChangedEvent = WebhookEnvelope<
  typeof EVENT_WITHDRAWAL_STATUS_CHANGED,
  { previousStatus: WithdrawalStatus | null; withdrawal: Withdrawal }
>;

/** An API v2 webhook body. Branch on `event`, and ignore names you do not handle. */
export type WebhookEvent =
  | InvoiceStatusChangedEvent
  | DepositStatusChangedEvent
  | StaticWalletStatusChangedEvent
  | WithdrawalStatusChangedEvent;

export type EventDeliveryStatus = 'pending' | 'retrying' | 'succeeded' | 'failed';

/** A webhook event as the events API lists it, with the state of its delivery. */
export interface EventRecord {
  id: string;
  event: string;
  /** Format of `data`. Resources created through API v1 send version 1. */
  apiVersion: ApiVersion;
  test: boolean;
  createdAt: string;
  /** The `data` of the webhook, exactly as sent. */
  data: unknown;
  delivery: {
    /** `pending` before the first attempt, `retrying` between attempts, then `succeeded` or `failed`. */
    status: EventDeliveryStatus;
    url: string;
    attempts: number;
    maxAttempts: number;
    lastAttemptAt: string | null;
    /** HTTP status of the last answer; null when none arrived. */
    lastResponseStatus: number | null;
    /** Why the last attempt failed, e.g. `timeout` or `non_2xx`; null after a success. */
    lastError: string | null;
    nextAttemptAt: string | null;
    deliveredAt: string | null;
  };
}

export interface ListEventsParams extends ListParams {
  /** Only events with this name, e.g. `invoice.statusChanged`. */
  event?: string;
  status?: EventDeliveryStatus;
  /** Only events of this invoice, deposit, static wallet or withdrawal, by its id. */
  resourceId?: string;
  createdFrom?: string;
  createdTo?: string;
  /** Include the test webhooks sent from the dashboard. */
  includeTests?: boolean;
}
