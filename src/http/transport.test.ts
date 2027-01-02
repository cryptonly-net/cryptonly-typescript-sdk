import { createServer, RequestListener, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fetchDouble, Reply } from '../__test-helpers__/fetch-double';
import { CryptonlyApiError } from '../errors';
import { SDK_VERSION } from '../version';
import { request, sleep, TransportContext } from './transport';

function setup(replies: Reply[], overrides: Partial<TransportContext> = {}) {
  const double = fetchDouble(...replies);
  const sleeps: number[] = [];
  const ctx: TransportContext = {
    baseUrl: 'https://api.example',
    apiKey: 'key_123',
    timeout: 1_000,
    maxRetries: 2,
    fetchImpl: double.fetch,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    ...overrides,
  };
  return { ctx, sleeps, ...double };
}

const v2Error = (code: string, extra: object = {}) => ({
  error: {
    code,
    message: `${code} happened`,
    fields: null,
    details: null,
    docUrl: `https://docs.cryptonly.net/api-reference/errors/#${code}`,
    requestId: 'req_1',
    ...extra,
  },
});

describe('request', () => {
  it('sends the key as a Bearer token and names the SDK', async () => {
    const { ctx, last } = setup([{ body: { data: 1 } }]);
    await request(ctx, { method: 'GET', path: '/v2/account' });

    expect(last().url).toBe('https://api.example/v2/account');
    expect(last().headers).toMatchObject({
      authorization: 'Bearer key_123',
      'x-cryptonly-typescript-sdk-version': SDK_VERSION,
      'user-agent': `cryptonly-typescript-sdk/${SDK_VERSION}`,
    });
    expect(last().headers).not.toHaveProperty('x-cryptonly-plugin-name');
    expect(last().headers).not.toHaveProperty('x-tenant-api-key');
    expect(last().headers).not.toHaveProperty('content-type');
  });

  it('names the plugin built on the SDK', async () => {
    const { ctx, last } = setup([{ body: { data: 1 } }], {
      appInfo: { name: 'medusa', version: '2.0.0' },
    });
    await request(ctx, { method: 'GET', path: '/v2/account' });

    expect(last().headers).toMatchObject({
      'x-cryptonly-plugin-name': 'medusa',
      'x-cryptonly-plugin-version': '2.0.0',
      'user-agent': `cryptonly-typescript-sdk/${SDK_VERSION} medusa/2.0.0`,
    });
  });

  it('drops undefined query values', async () => {
    const { ctx, last } = setup([{ body: { data: [] } }]);
    await request(ctx, {
      method: 'GET',
      path: '/v2/invoices',
      query: { limit: 5, status: undefined, reference: 'a b' },
    });
    expect(last().url).toBe('https://api.example/v2/invoices?limit=5&reference=a+b');
  });

  describe('idempotency', () => {
    it('generates a key for a POST and none for a GET', async () => {
      const { ctx, requests } = setup([{ body: { data: 1 } }]);
      await request(ctx, { method: 'POST', path: '/v2/invoices', body: { amount: '1' } });
      await request(ctx, { method: 'GET', path: '/v2/invoices' });

      expect(requests[0].headers['idempotency-key']).toMatch(/^sdk-[0-9a-f-]{36}$/);
      expect(requests[0].headers['content-type']).toBe('application/json');
      expect(requests[1].headers).not.toHaveProperty('idempotency-key');
    });

    it("sends the caller's key", async () => {
      const { ctx, last } = setup([{ body: { data: 1 } }]);
      await request(ctx, {
        method: 'POST',
        path: '/v2/invoices',
        body: {},
        options: { idempotencyKey: 'order-1001-create' },
      });
      expect(last().headers['idempotency-key']).toBe('order-1001-create');
    });

    it('refuses a key that cannot go into a header', async () => {
      const { ctx, requests } = setup([{ body: { data: 1 } }]);
      for (const idempotencyKey of ['', 'two words', 'x'.repeat(256), 'line\nbreak']) {
        await expect(
          request(ctx, {
            method: 'POST',
            path: '/v2/invoices',
            body: {},
            options: { idempotencyKey },
          }),
        ).rejects.toBeInstanceOf(TypeError);
      }
      expect(requests).toHaveLength(0);
    });

    it('reports the key a failed POST carried, so the call can be repeated', async () => {
      const { ctx, last } = setup([new TypeError('fetch failed')], { maxRetries: 0 });
      const error = await request(ctx, { method: 'POST', path: '/v2/withdrawals', body: {} }).catch(
        (e: unknown) => e as CryptonlyApiError,
      );
      expect(error).toBeInstanceOf(CryptonlyApiError);
      expect((error as CryptonlyApiError).idempotencyKey).toBe(last().headers['idempotency-key']);
    });

    it('keeps one key across the retries of a call', async () => {
      const { ctx, requests } = setup([{ status: 503, body: {} }, { body: { data: 1 } }]);
      await request(ctx, { method: 'POST', path: '/v2/invoices', body: {} });

      expect(requests).toHaveLength(2);
      expect(requests[1].headers['idempotency-key']).toBe(requests[0].headers['idempotency-key']);
    });
  });

  describe('retries', () => {
    it.each([429, 500, 502, 503, 504])('retries a %i', async (status) => {
      const { ctx, requests, sleeps } = setup([
        { status, body: v2Error('x.y') },
        { body: { data: 'ok' } },
      ]);
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).resolves.toEqual({
        data: 'ok',
      });
      expect(requests).toHaveLength(2);
      expect(sleeps).toHaveLength(1);
    });

    it('waits for Retry-After on a 429', async () => {
      const { ctx, sleeps } = setup([
        { status: 429, body: v2Error('rateLimit.exceeded'), headers: { 'retry-after': '3' } },
        { body: { data: 1 } },
      ]);
      await request(ctx, { method: 'GET', path: '/v2/assets' });
      expect(sleeps).toEqual([3000]);
    });

    it('retries a network failure', async () => {
      const { ctx, requests } = setup([new TypeError('fetch failed'), { body: { data: 1 } }]);
      await request(ctx, { method: 'POST', path: '/v2/invoices', body: {} });
      expect(requests).toHaveLength(2);
    });

    it('gives the first request time while the API still holds the idempotency key', async () => {
      const { ctx, requests, sleeps } = setup([
        { status: 409, body: v2Error('idempotency.inProgress') },
        { status: 409, body: v2Error('idempotency.inProgress') },
        { body: { data: 1 } },
      ]);
      await request(ctx, { method: 'POST', path: '/v2/invoices', body: {} });
      expect(requests).toHaveLength(3);
      expect(sleeps).toEqual([1000, 2000]);
    });

    it('waits as long as an unversioned route says in the body', async () => {
      const { ctx, sleeps } = setup([
        {
          status: 429,
          body: { code: 'exceptions.rateLimit.exceeded', extension: { msBeforeNext: 4200 } },
        },
        { body: { data: [] } },
      ]);
      await request(ctx, { method: 'GET', path: '/x402/settlements' });
      expect(sleeps).toEqual([4200]);
    });

    it('retries an answer whose body breaks off', async () => {
      let calls = 0;
      const cutOff: typeof fetch = async () => {
        calls += 1;
        if (calls > 1) return new Response(JSON.stringify({ data: 'ok' }));
        const response = new Response('{"data":');
        response.text = () => Promise.reject(new TypeError('terminated'));
        return response;
      };
      const { ctx } = setup([], { fetchImpl: cutOff });
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).resolves.toEqual({
        data: 'ok',
      });
      expect(calls).toBe(2);
    });

    it('lets the caller abort the wait between attempts', async () => {
      const controller = new AbortController();
      const { ctx, requests } = setup(
        [{ status: 429, body: v2Error('rateLimit.exceeded'), headers: { 'retry-after': '30' } }],
        {
          sleep: (ms, signal) => {
            setTimeout(() => controller.abort(), 5);
            return sleep(ms, signal);
          },
        },
      );
      const started = Date.now();
      await expect(
        request(ctx, { method: 'GET', path: '/v2/assets', options: { signal: controller.signal } }),
      ).rejects.toMatchObject({ status: 0, message: 'Request was aborted', attempts: 1 });
      expect(Date.now() - started).toBeLessThan(1_000);
      expect(requests).toHaveLength(1);
    });

    it.each([400, 401, 403, 404, 409, 422])('does not retry a %i', async (status) => {
      const { ctx, requests } = setup([{ status, body: v2Error('x.y') }]);
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        status,
      });
      expect(requests).toHaveLength(1);
    });

    it('gives up after maxRetries and reports the attempts', async () => {
      const { ctx, requests } = setup([{ status: 503, body: v2Error('internal.error') }]);
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        status: 503,
        attempts: 3,
      });
      expect(requests).toHaveLength(3);
    });

    it('sends once when retries are off', async () => {
      const { ctx, requests } = setup([{ status: 503, body: {} }], { maxRetries: 0 });
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        attempts: 1,
      });
      expect(requests).toHaveLength(1);
    });
  });

  describe('errors', () => {
    it('reads the API v2 error body', async () => {
      const { ctx } = setup([
        {
          status: 422,
          body: v2Error('validation.failed', {
            fields: [{ field: 'amount', code: 'isDecimalString', message: 'bad amount' }],
          }),
        },
      ]);
      const error = await request(ctx, {
        method: 'POST',
        path: '/v2/invoices',
        body: {},
      }).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(CryptonlyApiError);
      expect(error).toMatchObject({
        name: 'CryptonlyApiError',
        status: 422,
        path: '/v2/invoices',
        code: 'validation.failed',
        message: 'validation.failed happened',
        fields: [{ field: 'amount', code: 'isDecimalString', message: 'bad amount' }],
        details: null,
        docUrl: 'https://docs.cryptonly.net/api-reference/errors/#validation.failed',
        requestId: 'req_1',
      });
    });

    it('carries the details of a taken reference', async () => {
      const { ctx } = setup([
        {
          status: 409,
          body: v2Error('invoice.referenceTaken', { details: { existingId: 'inv_1' } }),
        },
      ]);
      await expect(
        request(ctx, { method: 'POST', path: '/v2/invoices', body: {} }),
      ).rejects.toMatchObject({ code: 'invoice.referenceTaken', details: { existingId: 'inv_1' } });
    });

    it('reads the error body of the unversioned x402 routes', async () => {
      const { ctx } = setup([
        {
          status: 404,
          body: {
            code: 'exceptions.x402.settlementNotFound',
            message: 'Settlement not found',
            extension: { id: 's_1' },
          },
          headers: { 'x-request-id': 'req_9' },
        },
      ]);
      await expect(
        request(ctx, { method: 'GET', path: '/x402/settlements/s_1' }),
      ).rejects.toMatchObject({
        code: 'x402.settlementNotFound',
        message: 'Settlement not found',
        details: { id: 's_1' },
        requestId: 'req_9',
      });
    });

    it('keeps a body that is not JSON', async () => {
      const { ctx } = setup([{ status: 502, text: '<html>Bad gateway</html>' }], {
        maxRetries: 0,
      });
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        status: 502,
        code: undefined,
        body: '<html>Bad gateway</html>',
        message: 'Request failed with status 502',
      });
    });

    it('reports an answer that is not from the API with its real status', async () => {
      const { ctx, requests } = setup([{ status: 200, text: '<html>Sign in</html>' }]);
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        status: 200,
        message: 'The response has no "data"',
        body: '<html>Sign in</html>',
      });
      expect(requests).toHaveLength(1);
    });

    it.each([Infinity, NaN, 0, -1, 2 ** 31])('refuses a timeout of %p', async (timeout) => {
      const { ctx, requests } = setup([{ body: { data: 1 } }]);
      await expect(
        request(ctx, { method: 'GET', path: '/v2/assets', options: { timeout } }),
      ).rejects.toBeInstanceOf(TypeError);
      expect(requests).toHaveLength(0);
    });

    it('reports a failure without a response as status 0', async () => {
      const cause = new TypeError('fetch failed');
      const { ctx } = setup([cause], { maxRetries: 0 });
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        status: 0,
        message: 'Request failed before a response arrived',
        cause,
      });
    });

    it('times an attempt out', async () => {
      const never: typeof fetch = (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        });
      const { ctx } = setup([], { fetchImpl: never, timeout: 10, maxRetries: 0 });
      await expect(request(ctx, { method: 'GET', path: '/v2/assets' })).rejects.toMatchObject({
        status: 0,
        message: 'Request timed out after 10 ms',
      });
    });

    it('stops when the caller aborts, without retrying', async () => {
      const controller = new AbortController();
      const aborting: typeof fetch = async () => {
        controller.abort();
        throw new Error('aborted');
      };
      const { ctx, sleeps } = setup([], { fetchImpl: aborting });
      await expect(
        request(ctx, {
          method: 'GET',
          path: '/v2/assets',
          options: { signal: controller.signal },
        }),
      ).rejects.toMatchObject({ status: 0, message: 'Request was aborted', attempts: 1 });
      expect(sleeps).toEqual([]);
    });
  });

  describe('redirects', () => {
    const servers: Server[] = [];
    const listen = async (handler: RequestListener): Promise<string> => {
      const server = createServer(handler);
      servers.push(server);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    };
    afterEach(async () => {
      for (const server of servers.splice(0)) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
    });

    it.each([301, 302, 303, 307, 308])('reports a %p and sends nothing on', async (status) => {
      let first = 0;
      let second = 0;
      const other = await listen((_req, res) => {
        second++;
        res.end('{"data":1}');
      });
      const baseUrl = await listen((req, res) => {
        first++;
        req.resume();
        res.writeHead(status, { location: `${other}/v2/withdrawals` }).end();
      });
      const { ctx } = setup([], { baseUrl, fetchImpl: fetch });

      await expect(
        request(ctx, { method: 'POST', path: '/v2/withdrawals', body: { quoteId: 'q_1' } }),
      ).rejects.toMatchObject({
        name: 'CryptonlyApiError',
        status,
        attempts: 1,
        message: `Request failed with status ${status}`,
      });
      expect(first).toBe(1);
      expect(second).toBe(0);
    });

    it('asks a custom fetch not to follow them either', async () => {
      const { ctx, last } = setup([{ body: { data: 1 } }]);
      await request(ctx, { method: 'GET', path: '/v2/account' });
      expect(last().redirect).toBe('manual');
    });
  });

  it('refuses a path without a leading slash', async () => {
    const { ctx } = setup([]);
    await expect(request(ctx, { method: 'GET', path: 'v2/assets' })).rejects.toBeInstanceOf(
      TypeError,
    );
  });
});
