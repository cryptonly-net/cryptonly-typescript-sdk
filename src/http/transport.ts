import { randomUUID } from 'node:crypto';
import { PLUGIN_NAME_HEADER, PLUGIN_VERSION_HEADER, SDK_VERSION_HEADER } from '../config';
import { ApiErrorField, CryptonlyApiError, CryptonlyApiErrorInit } from '../errors';
import type { RequestOptions } from '../types/common';
import { SDK_VERSION } from '../version';

/** The plugin or app built on the SDK, named to the API on every request. */
export interface AppInfo {
  /** Letters, digits, `.`, `_`, `+` and `-`, up to 40 characters, e.g. `medusa`. */
  name: string;
  version?: string;
}

/** @internal What every request of one client shares. */
export interface TransportContext {
  baseUrl: string;
  apiKey: string;
  timeout: number;
  maxRetries: number;
  fetchImpl: typeof fetch;
  appInfo?: AppInfo;
  /** Waits between attempts, ending early if `signal` aborts; replaced in tests. */
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/** @internal */
export interface TransportRequest {
  method: 'GET' | 'POST' | 'PATCH';
  /** Path below the base URL, starting with `/`. */
  path: string;
  query?: object;
  body?: unknown;
  options?: RequestOptions;
  /** Set on a POST that is safe to repeat as it is: no `Idempotency-Key` is sent. */
  withoutIdempotencyKey?: boolean;
}

/** @internal */
export interface TransportResponse<T> {
  status: number;
  /** The body, which always has `data`. */
  body: T;
}

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
/** The API holds a key while the first request with it is still running. */
const IN_PROGRESS_CODE = 'idempotency.inProgress';
/** The wait before asking again while it is; doubles with every attempt. */
const IN_PROGRESS_DELAY_MS = 1_000;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 8_000;
/** A `Retry-After` longer than this is not waited out; the error is returned. */
const MAX_RETRY_AFTER_MS = 60_000;
const TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/;
/** What a header value can carry: visible ASCII. */
const HEADER_VALUE_RE = /^[\x21-\x7E]+$/;
/** The longest delay a timer takes; a longer one fires at once. */
const MAX_TIMEOUT_MS = 2_147_483_647;
const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

export function trimBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

export function buildQueryString(query: object | undefined): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** `cryptonly-typescript-sdk/2.0.0 medusa/2.0.0` */
function userAgent(appInfo: AppInfo | undefined): string {
  const sdk = `cryptonly-typescript-sdk/${SDK_VERSION}`;
  if (!appInfo) return sdk;
  return `${sdk} ${appInfo.name}${appInfo.version ? `/${appInfo.version}` : ''}`;
}

/** @internal Resolves after `ms`, or at once when `signal` aborts. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal?.addEventListener('abort', finish, { once: true });
  });
}

/** @internal The key as it goes into the header; a pasted key often ends with a newline. */
export function normalizeApiKey(apiKey: unknown): string {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (key === '') throw new TypeError('Cryptonly: apiKey is required');
  if (!HEADER_VALUE_RE.test(key)) {
    throw new TypeError('Cryptonly: apiKey contains a space or a character no API key has');
  }
  return key;
}

/** @internal */
export function assertTimeout(timeout: number): void {
  if (!Number.isFinite(timeout) || timeout <= 0 || timeout > MAX_TIMEOUT_MS) {
    throw new TypeError(`timeout must be a number of milliseconds between 1 and ${MAX_TIMEOUT_MS}`);
  }
}

function assertIdempotencyKey(key: string): void {
  if (
    typeof key !== 'string' ||
    key.length > MAX_IDEMPOTENCY_KEY_LENGTH ||
    !HEADER_VALUE_RE.test(key)
  ) {
    throw new TypeError(
      `idempotencyKey must be 1 to ${MAX_IDEMPOTENCY_KEY_LENGTH} visible ASCII characters without spaces`,
    );
  }
}

/** @internal Checked once, when the client is created. */
export function assertAppInfo(appInfo: AppInfo | undefined): void {
  if (!appInfo) return;
  if (!TOKEN_RE.test(appInfo.name)) {
    throw new TypeError(
      'appInfo.name must be 1 to 40 characters: letters, digits, ".", "_", "+" or "-"',
    );
  }
  if (appInfo.version !== undefined && !TOKEN_RE.test(appInfo.version)) {
    throw new TypeError(
      'appInfo.version must be 1 to 40 characters: letters, digits, ".", "_", "+" or "-"',
    );
  }
}

function headersFor(
  ctx: TransportContext,
  request: TransportRequest,
  idempotencyKey: string | undefined,
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${ctx.apiKey}`,
    Accept: 'application/json',
    'User-Agent': userAgent(ctx.appInfo),
    [SDK_VERSION_HEADER]: SDK_VERSION,
  };
  if (ctx.appInfo) {
    headers[PLUGIN_NAME_HEADER] = ctx.appInfo.name;
    if (ctx.appInfo.version) {
      headers[PLUGIN_VERSION_HEADER] = ctx.appInfo.version;
    }
  }
  if (request.body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  return headers;
}

interface ParsedError {
  code?: string;
  message?: string;
  fields?: ApiErrorField[] | null;
  details?: Record<string, unknown> | null;
  docUrl?: string;
  requestId?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads an error body. API v2 answers `{error: {code, message, fields,
 * details, docUrl, requestId}}`; the unversioned x402 routes answer
 * `{code, message, extension}` with the code prefixed `exceptions.`.
 */
function parseErrorBody(body: unknown): ParsedError {
  if (!isRecord(body)) return {};
  if (isRecord(body.error)) {
    const error = body.error;
    return {
      code: typeof error.code === 'string' ? error.code : undefined,
      message: typeof error.message === 'string' ? error.message : undefined,
      fields: Array.isArray(error.fields) ? (error.fields as ApiErrorField[]) : null,
      details: isRecord(error.details) ? error.details : null,
      docUrl: typeof error.docUrl === 'string' ? error.docUrl : undefined,
      requestId: typeof error.requestId === 'string' ? error.requestId : undefined,
    };
  }
  const message = Array.isArray(body.message)
    ? body.message.join('; ')
    : typeof body.message === 'string'
      ? body.message
      : undefined;
  return {
    code: typeof body.code === 'string' ? body.code.replace(/^exceptions\./, '') : undefined,
    message,
    details: isRecord(body.extension) ? body.extension : null,
  };
}

function retryAfterMs(response: Response): number | null {
  const header = response.headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(header);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

/** The unversioned x402 routes name the wait in the body instead of a header. */
function msBeforeNext(details: Record<string, unknown> | null | undefined): number | null {
  const ms = details?.msBeforeNext;
  return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 ? ms : null;
}

function backoffMs(attempt: number): number {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1));
  // Full jitter keeps clients that failed together from retrying together.
  return Math.round(ceiling / 2 + (Math.random() * ceiling) / 2);
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * @internal Sends one API request, retrying what is safe to retry.
 *
 * A GET and a PATCH, which sets fields to given values, are always safe. A
 * POST carries an `Idempotency-Key`, the caller's or a generated one, so the
 * API acts once however many attempts arrive.
 * Retried: network failures and timeouts, 429, 500, 502, 503, 504, and 409
 * `idempotency.inProgress`.
 */
export async function send<T extends { data: unknown }>(
  ctx: TransportContext,
  req: TransportRequest,
): Promise<TransportResponse<T>> {
  if (!req.path.startsWith('/')) {
    throw new TypeError(`path must start with "/": ${req.path}`);
  }
  const url = `${ctx.baseUrl}${req.path}${buildQueryString(req.query)}`;
  let idempotencyKey: string | undefined;
  if (req.method === 'POST' && !req.withoutIdempotencyKey) {
    idempotencyKey = req.options?.idempotencyKey ?? `sdk-${randomUUID()}`;
    assertIdempotencyKey(idempotencyKey);
  }
  const headers = headersFor(ctx, req, idempotencyKey);
  const body = req.body === undefined ? undefined : JSON.stringify(req.body);
  const timeout = req.options?.timeout ?? ctx.timeout;
  assertTimeout(timeout);
  const outer = req.options?.signal;
  const maxAttempts = Math.max(0, ctx.maxRetries) + 1;
  const failure = (message: string, init: Omit<CryptonlyApiErrorInit, 'path' | 'idempotencyKey'>) =>
    new CryptonlyApiError(message, { ...init, path: req.path, idempotencyKey });

  for (let attempt = 1; ; attempt++) {
    if (outer?.aborted) {
      throw failure('Request was aborted', {
        status: 0,
        attempts: attempt - 1,
        cause: outer.reason,
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const onAbort = () => controller.abort();
    outer?.addEventListener('abort', onAbort, { once: true });

    let response: Response;
    let payload: unknown;
    try {
      response = await ctx.fetchImpl(url, {
        method: req.method,
        headers,
        body,
        // The API never redirects. Following a 307 would send the body to
        // another host; a 3xx is reported as the error it is.
        redirect: 'manual',
        signal: controller.signal,
      });
      // The body is part of the attempt: the same timeout and abort cover it.
      payload = await readBody(response);
    } catch (cause) {
      if (!outer?.aborted && attempt < maxAttempts) {
        await ctx.sleep(backoffMs(attempt), outer);
        continue;
      }
      throw failure(
        outer?.aborted
          ? 'Request was aborted'
          : controller.signal.aborted
            ? `Request timed out after ${timeout} ms`
            : 'Request failed before a response arrived',
        { status: 0, attempts: attempt, cause },
      );
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onAbort);
    }

    const requestId = response.headers.get('x-request-id') ?? undefined;
    if (response.ok) {
      if (!isRecord(payload) || !('data' in payload)) {
        // Not an answer of the API: a proxy page, or a base URL of something else.
        throw failure('The response has no "data"', {
          status: response.status,
          requestId,
          body: payload,
          attempts: attempt,
        });
      }
      return { status: response.status, body: payload as T };
    }

    const parsed = parseErrorBody(payload);
    const inProgress = response.status === 409 && parsed.code === IN_PROGRESS_CODE;
    if ((inProgress || RETRYABLE_STATUSES.has(response.status)) && attempt < maxAttempts) {
      const wait = inProgress
        ? IN_PROGRESS_DELAY_MS * 2 ** (attempt - 1)
        : (retryAfterMs(response) ?? msBeforeNext(parsed.details) ?? backoffMs(attempt));
      if (wait <= MAX_RETRY_AFTER_MS) {
        await ctx.sleep(wait, outer);
        continue;
      }
    }

    throw failure(parsed.message ?? `Request failed with status ${response.status}`, {
      status: response.status,
      code: parsed.code,
      fields: parsed.fields,
      details: parsed.details,
      docUrl: parsed.docUrl,
      requestId: parsed.requestId ?? requestId,
      body: payload,
      attempts: attempt,
    });
  }
}

/** @internal The body of an API answer. */
export async function request<T extends { data: unknown }>(
  ctx: TransportContext,
  req: TransportRequest,
): Promise<T> {
  return (await send<T>(ctx, req)).body;
}

/** @internal The `data` of an API answer. */
export async function requestData<T>(ctx: TransportContext, req: TransportRequest): Promise<T> {
  return (await request<{ data: T }>(ctx, req)).data;
}
