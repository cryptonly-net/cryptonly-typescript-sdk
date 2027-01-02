import { createHmac, timingSafeEqual } from 'node:crypto';
import type { WebhookEvent } from '../types/events';
import type { WebhookV1Envelope } from '../types/webhooks-v1';

export type WebhookVerifyFailureReason =
  /** No `x-webhook-signature` header. */
  | 'missing_signature'
  /** The signature matches none of the keys. */
  | 'invalid_signature'
  /** An API v2 webhook signed longer ago than the tolerance allows. */
  | 'timestamp_out_of_tolerance'
  /** The body is not the JSON object a webhook carries. */
  | 'invalid_json';

export type WebhookVerification =
  | { ok: true; version: 2; event: WebhookEvent }
  | { ok: true; version: 1; envelope: WebhookV1Envelope }
  | { ok: false; reason: WebhookVerifyFailureReason };

export interface VerifyWebhookOptions {
  /**
   * How old the signature of an API v2 webhook may be, in seconds. Defaults
   * to 300. API v1 signatures carry no time and are not checked.
   */
  toleranceSeconds?: number;
  /** The current time; for tests. */
  now?: Date;
}

const DEFAULT_TOLERANCE_SECONDS = 300;

function hmacHex(payload: string | Buffer, secret: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest();
}

function matchesAny(expected: Buffer[], candidates: string[]): boolean {
  let matched = false;
  for (const candidate of candidates) {
    if (!/^[0-9a-fA-F]{64}$/.test(candidate)) continue;
    const given = Buffer.from(candidate, 'hex');
    for (const digest of expected) {
      // No early exit: every pair is compared in constant time.
      if (timingSafeEqual(given, digest)) matched = true;
    }
  }
  return matched;
}

function parseObject(body: Buffer): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(body.toString('utf8'));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Verifies a Cryptonly webhook of either format and returns its content.
 *
 * Pass the body exactly as it arrived (a string or its bytes, not a
 * re-serialized object), the `x-webhook-signature` header and the signing key of the
 * account. Several keys can be passed, e.g. the old and the new one while you
 * rotate, or the keys of several accounts that share an endpoint.
 *
 * - API v2: the header is `t=<unix time>,v1=<signature>[,v1=<signature>]`,
 *   each signature the hex HMAC-SHA256 of `<t>.<body>`. The result has
 *   `version: 2` and the `event`.
 * - API v1 (resources created through the unversioned API): the header is
 *   the hex HMAC-SHA256 of the body. The result has `version: 1` and the
 *   `envelope`.
 *
 * Answer the webhook with any 2xx once `ok` is true and you have stored the
 * event; `event.id` is the same on every retry.
 */
export function verifyWebhook(
  rawBody: string | Uint8Array,
  signatureHeader: string | null | undefined,
  secret: string | readonly string[],
  options: VerifyWebhookOptions = {},
): WebhookVerification {
  const header = signatureHeader?.trim();
  if (!header) return { ok: false, reason: 'missing_signature' };
  const secrets = (typeof secret === 'string' ? [secret] : [...secret]).filter(
    (key) => typeof key === 'string' && key !== '',
  );
  if (secrets.length === 0) {
    throw new TypeError('verifyWebhook: a signing key is required');
  }
  const tolerance = options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  // NaN, e.g. from an unset variable, compares false with everything.
  if (!(tolerance >= 0)) {
    throw new TypeError('verifyWebhook: toleranceSeconds must be a number of seconds, 0 or more');
  }
  // The signature covers the bytes that arrived, whatever they decode to.
  const body =
    typeof rawBody === 'string'
      ? Buffer.from(rawBody, 'utf8')
      : Buffer.from(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength);

  if (header.startsWith('t=')) {
    let timestamp: string | undefined;
    const signatures: string[] = [];
    for (const part of header.split(',')) {
      const [name, value] = part.trim().split('=', 2);
      if (name === 't') timestamp = value;
      else if (name === 'v1' && value) signatures.push(value);
    }
    if (!timestamp || !/^\d{1,12}$/.test(timestamp) || signatures.length === 0) {
      return { ok: false, reason: 'invalid_signature' };
    }
    const signed = Buffer.concat([Buffer.from(`${timestamp}.`, 'utf8'), body]);
    if (
      !matchesAny(
        secrets.map((key) => hmacHex(signed, key)),
        signatures,
      )
    ) {
      return { ok: false, reason: 'invalid_signature' };
    }
    const now = Math.floor((options.now ?? new Date()).getTime() / 1000);
    if (!(Math.abs(now - Number(timestamp)) <= tolerance)) {
      return { ok: false, reason: 'timestamp_out_of_tolerance' };
    }
    const event = parseObject(body);
    if (!event || typeof event.event !== 'string' || typeof event.id !== 'string') {
      return { ok: false, reason: 'invalid_json' };
    }
    return { ok: true, version: 2, event: event as unknown as WebhookEvent };
  }

  if (
    !matchesAny(
      secrets.map((key) => hmacHex(body, key)),
      [header],
    )
  ) {
    return { ok: false, reason: 'invalid_signature' };
  }
  const envelope = parseObject(body);
  if (!envelope || typeof envelope.event !== 'string') {
    return { ok: false, reason: 'invalid_json' };
  }
  return {
    ok: true,
    version: 1,
    envelope: envelope as unknown as WebhookV1Envelope,
  };
}
