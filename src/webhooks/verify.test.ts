import { createHmac } from 'node:crypto';
import { verifyWebhook } from './verify';

const KEY = 'a'.repeat(64);
const OLD_KEY = 'b'.repeat(64);
const NOW = new Date('2026-12-18T10:00:00.000Z');
const T = String(Math.floor(NOW.getTime() / 1000));

const hmac = (payload: string, key = KEY) =>
  createHmac('sha256', key).update(payload).digest('hex');

const v2Body = JSON.stringify({
  id: '01a28800-0000-7000-8000-000000000001',
  event: 'invoice.statusChanged',
  apiVersion: 2,
  test: false,
  createdAt: '2026-12-18T09:59:58.000Z',
  data: { previousStatus: 'processing', invoice: { id: 'inv_1', status: 'paid', paid: '49.90' } },
});
const v2Header = (body = v2Body, t = T, ...keys: string[]) =>
  [`t=${t}`, ...(keys.length ? keys : [KEY]).map((k) => `v1=${hmac(`${t}.${body}`, k)}`)].join(',');

const v1Body = JSON.stringify({
  event: 'invoice.statusChanged',
  data: { id: 'inv_1', orderId: 'order-1001', status: 'paid', amount: 49.9 },
  timestamp: '2026-12-18T10:00:00.000Z',
});

describe('verifyWebhook', () => {
  describe('API v2 format', () => {
    it('accepts a signed event and returns it', () => {
      const out = verifyWebhook(v2Body, v2Header(), KEY, { now: NOW });
      expect(out).toMatchObject({ ok: true, version: 2 });
      if (out.ok && out.version === 2 && out.event.event === 'invoice.statusChanged') {
        expect(out.event.id).toBe('01a28800-0000-7000-8000-000000000001');
        expect(out.event.data.invoice.status).toBe('paid');
        expect(out.event.data.previousStatus).toBe('processing');
      } else {
        throw new Error('expected a v2 invoice event');
      }
    });

    it('returns the events of static wallets typed', () => {
      const verified = (event: string, data: unknown) => {
        const body = JSON.stringify({ id: 'evt_1', event, apiVersion: 2, test: false, data });
        const out = verifyWebhook(body, v2Header(body), KEY, { now: NOW });
        if (!out.ok || out.version !== 2) throw new Error('expected a v2 event');
        return out.event;
      };

      const wallet = verified('staticWallet.statusChanged', {
        previousStatus: 'active',
        statusChangedAt: '2026-12-26T10:00:00.000Z',
        staticWallet: { id: 'sw_1', reference: 'user_4821', status: 'frozen' },
      });
      if (wallet.event !== 'staticWallet.statusChanged') throw new Error('wrong event');
      expect(wallet.data.previousStatus).toBe('active');
      expect(wallet.data.statusChangedAt).toBe('2026-12-26T10:00:00.000Z');
      expect(wallet.data.staticWallet.status).toBe('frozen');

      const deposit = verified('deposit.statusChanged', {
        previousStatus: null,
        deposit: { id: 'dep_1', staticWallet: { id: 'sw_1', reference: 'user_4821' } },
      });
      if (deposit.event !== 'deposit.statusChanged') throw new Error('wrong event');
      expect(deposit.data.previousStatus).toBeNull();
      expect(deposit.data.deposit.staticWallet?.reference).toBe('user_4821');
    });

    it('accepts a Buffer body', () => {
      expect(verifyWebhook(Buffer.from(v2Body), v2Header(), KEY, { now: NOW }).ok).toBe(true);
    });

    it('accepts either signature while a key is being rotated', () => {
      const header = v2Header(v2Body, T, KEY, OLD_KEY);
      expect(verifyWebhook(v2Body, header, OLD_KEY, { now: NOW }).ok).toBe(true);
      expect(verifyWebhook(v2Body, header, KEY, { now: NOW }).ok).toBe(true);
    });

    it('accepts any of several keys', () => {
      const header = v2Header(v2Body, T, OLD_KEY);
      expect(verifyWebhook(v2Body, header, [KEY, OLD_KEY], { now: NOW }).ok).toBe(true);
    });

    it('refuses a body that was changed', () => {
      const tampered = v2Body.replace('"49.90"', '"4990.00"');
      expect(verifyWebhook(tampered, v2Header(), KEY, { now: NOW })).toEqual({
        ok: false,
        reason: 'invalid_signature',
      });
    });

    it('refuses another key, a moved timestamp and a malformed header', () => {
      expect(verifyWebhook(v2Body, v2Header(), OLD_KEY, { now: NOW })).toMatchObject({
        reason: 'invalid_signature',
      });
      const moved = v2Header().replace(`t=${T}`, `t=${Number(T) + 1}`);
      expect(verifyWebhook(v2Body, moved, KEY, { now: NOW })).toMatchObject({
        reason: 'invalid_signature',
      });
      for (const header of [
        't=',
        `t=${T}`,
        `t=${T},v1=`,
        `t=abc,v1=${'0'.repeat(64)}`,
        `t=${T},v1=zz`,
      ]) {
        expect(verifyWebhook(v2Body, header, KEY, { now: NOW })).toMatchObject({
          ok: false,
          reason: 'invalid_signature',
        });
      }
    });

    it('refuses a signature older than the tolerance', () => {
      const old = String(Number(T) - 301);
      expect(verifyWebhook(v2Body, v2Header(v2Body, old), KEY, { now: NOW })).toEqual({
        ok: false,
        reason: 'timestamp_out_of_tolerance',
      });
      expect(
        verifyWebhook(v2Body, v2Header(v2Body, old), KEY, { now: NOW, toleranceSeconds: 600 }).ok,
      ).toBe(true);
      const exact = String(Number(T) - 300);
      expect(verifyWebhook(v2Body, v2Header(v2Body, exact), KEY, { now: NOW }).ok).toBe(true);
    });

    it.each([NaN, -1])('throws for a tolerance of %p, a setup mistake', (toleranceSeconds) => {
      expect(() => verifyWebhook(v2Body, v2Header(), KEY, { now: NOW, toleranceSeconds })).toThrow(
        TypeError,
      );
    });

    it('takes 0 and Infinity as a tolerance', () => {
      const late = v2Header(v2Body, String(Number(T) - 1));
      const ok = (header: string, toleranceSeconds: number) =>
        verifyWebhook(v2Body, header, KEY, { now: NOW, toleranceSeconds }).ok;
      expect(ok(v2Header(), 0)).toBe(true);
      expect(ok(late, 0)).toBe(false);
      expect(ok(late, Infinity)).toBe(true);
    });

    it('refuses the webhook when the current time is not a valid date', () => {
      expect(verifyWebhook(v2Body, v2Header(), KEY, { now: new Date(NaN) })).toEqual({
        ok: false,
        reason: 'timestamp_out_of_tolerance',
      });
    });

    it('refuses a signed body that is not an event', () => {
      for (const body of ['[1,2]', 'not json', '{"event":"x"}']) {
        expect(verifyWebhook(body, v2Header(body), KEY, { now: NOW })).toEqual({
          ok: false,
          reason: 'invalid_json',
        });
      }
    });
  });

  describe('API v1 format', () => {
    it('accepts the hex signature of the body and returns the envelope', () => {
      const out = verifyWebhook(v1Body, hmac(v1Body), KEY);
      expect(out).toMatchObject({ ok: true, version: 1 });
      if (out.ok && out.version === 1) {
        expect(out.envelope.event).toBe('invoice.statusChanged');
        expect(out.envelope.data).toMatchObject({ orderId: 'order-1001', status: 'paid' });
      }
    });

    it('checks the bytes as they arrived, valid UTF-8 or not', () => {
      const bytes = Buffer.concat([
        Buffer.from('{"event":"deposit.statusChanged","data":{"description":"'),
        Buffer.from([0xed, 0xa0, 0x80]), // a lone surrogate, as some systems emit it
        Buffer.from('"},"timestamp":"2026-12-18T10:00:00.000Z"}'),
      ]);
      const signature = createHmac('sha256', KEY).update(bytes).digest('hex');
      expect(verifyWebhook(bytes, signature, KEY)).toMatchObject({ ok: true, version: 1 });
      expect(verifyWebhook(new Uint8Array(bytes), signature, KEY).ok).toBe(true);
    });

    it('ignores the case of the header and spaces around it', () => {
      expect(verifyWebhook(v1Body, ` ${hmac(v1Body).toUpperCase()} `, KEY).ok).toBe(true);
    });

    it('refuses a wrong signature', () => {
      expect(verifyWebhook(v1Body, hmac(v1Body, OLD_KEY), KEY)).toEqual({
        ok: false,
        reason: 'invalid_signature',
      });
      expect(verifyWebhook(v1Body, 'deadbeef', KEY)).toMatchObject({ reason: 'invalid_signature' });
    });

    it('does not take a v2 signature for the v1 format', () => {
      // The v2 signature covers `t.body`, never the body alone.
      expect(verifyWebhook(v2Body, hmac(`${T}.${v2Body}`), KEY)).toMatchObject({
        ok: false,
        reason: 'invalid_signature',
      });
    });
  });

  it('reports a missing signature', () => {
    for (const header of [undefined, null, '', '   ']) {
      expect(verifyWebhook(v2Body, header, KEY)).toEqual({
        ok: false,
        reason: 'missing_signature',
      });
    }
  });

  it('throws without a signing key, which is a setup mistake', () => {
    expect(() => verifyWebhook(v2Body, v2Header(), '')).toThrow(TypeError);
    expect(() => verifyWebhook(v2Body, v2Header(), [])).toThrow(TypeError);
  });
});
