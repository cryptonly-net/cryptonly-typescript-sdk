/** A field of the request that failed validation. */
export interface ApiErrorField {
  /** Path of the field, dot-separated, e.g. `urls.webhook`. */
  field: string;
  /** Stable code of the rule that failed, e.g. `unknownField`. */
  code: string;
  message: string;
}

export interface CryptonlyApiErrorInit {
  status: number;
  /** Request path, e.g. `/v2/invoices`. */
  path: string;
  code?: string;
  fields?: ApiErrorField[] | null;
  details?: Record<string, unknown> | null;
  docUrl?: string;
  requestId?: string;
  /** Parsed response body, or its text when it was not JSON. */
  body?: unknown;
  /** How many attempts were made, retries included. */
  attempts?: number;
  idempotencyKey?: string;
  cause?: unknown;
}

/**
 * A request the API refused, or that never got an answer.
 *
 * Branch on `code` (`invoice.referenceTaken`, `validation.failed`,
 * `rateLimit.exceeded`, …), not on `message`, whose wording can change.
 * `status` is 0 when no response arrived: a timeout, an abort or a network
 * failure, with the reason in `cause`.
 *
 * A POST that failed this way may still have been carried out. Send the same
 * call again with `{ idempotencyKey: error.idempotencyKey }`: the API acts
 * once and returns the first answer.
 */
export class CryptonlyApiError extends Error {
  readonly status: number;
  readonly path: string;
  /** Stable machine-readable code; undefined when the body carried none. */
  readonly code: string | undefined;
  /** The fields that failed validation; null for other errors. */
  readonly fields: ApiErrorField[] | null;
  /** Data for handling the error, e.g. `existingId` for a taken reference. */
  readonly details: Record<string, unknown> | null;
  /** Where the error is documented. */
  readonly docUrl: string | undefined;
  /** Id of the request, for support. */
  readonly requestId: string | undefined;
  readonly body: unknown;
  readonly attempts: number;
  /** The `Idempotency-Key` a POST carried, yours or the generated one. */
  readonly idempotencyKey: string | undefined;

  constructor(message: string, init: CryptonlyApiErrorInit) {
    super(message, init.cause === undefined ? undefined : { cause: init.cause });
    this.name = 'CryptonlyApiError';
    this.status = init.status;
    this.path = init.path;
    this.code = init.code;
    this.fields = init.fields ?? null;
    this.details = init.details ?? null;
    this.docUrl = init.docUrl;
    this.requestId = init.requestId;
    this.body = init.body;
    this.attempts = init.attempts ?? 1;
    this.idempotencyKey = init.idempotencyKey;
  }
}
