import { fetchDouble, Reply } from '../__test-helpers__/fetch-double';
import { Cryptonly } from '../client';
import { CryptonlyApiError } from '../errors';

function client(...replies: Reply[]) {
  const double = fetchDouble(...replies);
  const cryptonly = new Cryptonly({
    apiKey: 'k',
    baseUrl: 'https://api.example',
    fetch: double.fetch,
    maxRetries: 0,
  });
  return { cryptonly, ...double };
}

const page = (data: unknown[], nextCursor: string | null = null) => ({
  body: { data, pagination: { nextCursor, hasMore: nextCursor !== null } },
});

describe('invoices', () => {
  it('creates an invoice and returns it unwrapped', async () => {
    const { cryptonly, last } = client({
      status: 201,
      body: { data: { id: 'inv_1', status: 'created' } },
    });

    const invoice = await cryptonly.invoices.create(
      {
        amount: '49.90',
        currency: 'USD',
        reference: 'order-1001',
        commissionPaidBy: 'customer',
        metadata: { cart: 'c_17' },
        urls: { webhook: 'https://shop.example/hook' },
      },
      { idempotencyKey: 'create-order-1001' },
    );

    expect(invoice).toEqual({ id: 'inv_1', status: 'created' });
    expect(last()).toMatchObject({
      method: 'POST',
      url: 'https://api.example/v2/invoices',
      body: {
        amount: '49.90',
        currency: 'USD',
        reference: 'order-1001',
        commissionPaidBy: 'customer',
        metadata: { cart: 'c_17' },
        urls: { webhook: 'https://shop.example/hook' },
      },
    });
    expect(last().headers['idempotency-key']).toBe('create-order-1001');
  });

  it('gets and cancels by id', async () => {
    const { cryptonly, requests } = client({ body: { data: { id: 'inv_1' } } });
    await cryptonly.invoices.get('inv_1');
    await cryptonly.invoices.cancel('inv/1');

    expect(requests[0]).toMatchObject({
      method: 'GET',
      url: 'https://api.example/v2/invoices/inv_1',
    });
    expect(requests[1]).toMatchObject({
      method: 'POST',
      url: 'https://api.example/v2/invoices/inv%2F1/cancel',
      body: undefined,
    });
  });

  it('refuses an empty id before any request', () => {
    const { cryptonly, requests } = client();
    expect(() => cryptonly.invoices.get('')).toThrow(TypeError);
    expect(requests).toHaveLength(0);
  });

  it.each(['.', '..'])('refuses %p as an id, which would change the path', (id) => {
    const { cryptonly, requests } = client();
    expect(() => cryptonly.invoices.cancel(id)).toThrow(TypeError);
    expect(requests).toHaveLength(0);
  });

  it('lists one page with its filters', async () => {
    const { cryptonly, last } = client(page([{ id: 'inv_2' }, { id: 'inv_1' }], 'cur_1'));
    const out = await cryptonly.invoices.list({ status: 'paid', limit: 2 });

    expect(last().url).toBe('https://api.example/v2/invoices?status=paid&limit=2');
    expect(out.data).toHaveLength(2);
    expect(out.pagination).toEqual({ nextCursor: 'cur_1', hasMore: true });
  });

  it('walks every page with listAll', async () => {
    const { cryptonly, requests } = client(
      page([{ id: 'a' }, { id: 'b' }], 'cur_1'),
      page([{ id: 'c' }], 'cur_2'),
      page([]),
    );
    const ids: string[] = [];
    for await (const invoice of cryptonly.invoices.listAll({ status: 'paid', limit: 2 })) {
      ids.push(invoice.id);
    }

    expect(ids).toEqual(['a', 'b', 'c']);
    expect(requests.map((r) => r.url)).toEqual([
      'https://api.example/v2/invoices?status=paid&limit=2',
      'https://api.example/v2/invoices?status=paid&limit=2&cursor=cur_1',
      'https://api.example/v2/invoices?status=paid&limit=2&cursor=cur_2',
    ]);
  });

  it('throws when a page points to itself, instead of looping', async () => {
    const { cryptonly, requests } = client(
      page([{ id: 'a' }], 'cur_1'),
      page([{ id: 'b' }], 'cur_1'),
    );
    const ids: string[] = [];
    const walk = async () => {
      for await (const invoice of cryptonly.invoices.listAll()) ids.push(invoice.id);
    };

    await expect(walk()).rejects.toMatchObject({
      name: 'CryptonlyApiError',
      status: 200,
      path: '/v2/invoices',
      message: 'The list returned the same cursor twice',
    });
    expect(ids).toEqual(['a', 'b']);
    expect(requests).toHaveLength(2);
  });

  it('stops fetching when the loop stops', async () => {
    const { cryptonly, requests } = client(page([{ id: 'a' }, { id: 'b' }], 'cur_1'));
    for await (const invoice of cryptonly.invoices.listAll()) {
      if (invoice.id === 'a') break;
    }
    expect(requests).toHaveLength(1);
  });

  it('finds an invoice by reference, or null', async () => {
    const found = client(page([{ id: 'inv_1', reference: 'order-1001' }]));
    await expect(found.cryptonly.invoices.findByReference('order-1001')).resolves.toMatchObject({
      id: 'inv_1',
    });
    expect(found.last().url).toBe('https://api.example/v2/invoices?reference=order-1001&limit=1');

    const missing = client(page([]));
    await expect(missing.cryptonly.invoices.findByReference('nope')).resolves.toBeNull();
  });

  it('throws CryptonlyApiError with the existing id for a taken reference', async () => {
    const { cryptonly } = client({
      status: 409,
      body: {
        error: {
          code: 'invoice.referenceTaken',
          message: 'An invoice with reference order-1001 already exists',
          fields: null,
          details: { existingId: 'inv_1' },
          docUrl: 'https://docs.cryptonly.net/api-reference/errors/#invoice-referencetaken',
          requestId: 'req_1',
        },
      },
    });
    const error = await cryptonly.invoices
      .create({ amount: '1.00', currency: 'USD', reference: 'order-1001' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CryptonlyApiError);
    expect(error).toMatchObject({ status: 409, details: { existingId: 'inv_1' } });
  });
});

describe('deposits', () => {
  it('creates, gets and lists', async () => {
    const { cryptonly, requests } = client(
      { status: 201, body: { data: { id: 'dep_1' } } },
      { body: { data: { id: 'dep_1' } } },
      page([{ id: 'dep_1' }]),
    );
    await cryptonly.deposits.create({ asset: 'USDT', network: 'tron', reference: 'topup-1' });
    await cryptonly.deposits.get('dep_1');
    await cryptonly.deposits.list({ asset: 'USDT', status: 'completed' });

    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.example/v2/deposits',
      body: { asset: 'USDT', network: 'tron', reference: 'topup-1' },
    });
    expect(requests[1].url).toBe('https://api.example/v2/deposits/dep_1');
    expect(requests[2].url).toBe('https://api.example/v2/deposits?asset=USDT&status=completed');
  });

  it('lists the payments of a static wallet or a customer', async () => {
    const { cryptonly, last } = client(page([]));
    await cryptonly.deposits.list({ staticWalletId: 'sw_1', customerId: 'cus_58' });
    expect(last().url).toBe(
      'https://api.example/v2/deposits?staticWalletId=sw_1&customerId=cus_58',
    );
  });
});

describe('static wallets', () => {
  const params = { reference: 'user_4821', network: 'tron', customerId: 'cus_58' } as const;

  it.each([
    [201, true],
    [200, false],
  ])('says after a %i whether the wallet is new', async (status, isNew) => {
    const { cryptonly, last } = client({
      status,
      body: { data: { id: 'sw_1', address: 'TJn2', status: 'active' } },
    });

    await expect(cryptonly.staticWallets.create(params)).resolves.toEqual({
      id: 'sw_1',
      address: 'TJn2',
      status: 'active',
      isNew,
    });
    expect(last()).toMatchObject({
      method: 'POST',
      url: 'https://api.example/v2/static-wallets',
      body: params,
    });
  });

  it('creates without an Idempotency-Key, and still retries', async () => {
    const double = fetchDouble(new Error('reset'), { body: { data: { id: 'sw_1' } } });
    const cryptonly = new Cryptonly({ apiKey: 'k', fetch: double.fetch });

    await expect(cryptonly.staticWallets.create(params)).resolves.toMatchObject({ isNew: false });
    expect(double.requests).toHaveLength(2);
    for (const { headers } of double.requests) {
      expect(headers).not.toHaveProperty('idempotency-key');
    }
  });

  it('gets, updates, disables and enables by id', async () => {
    const { cryptonly, requests } = client({ body: { data: { id: 'sw_1' } } });
    await cryptonly.staticWallets.get('sw_1');
    await cryptonly.staticWallets.update('sw_1', { webhookUrl: null, metadata: { plan: 'pro' } });
    await cryptonly.staticWallets.disable('sw_1');
    await cryptonly.staticWallets.enable('sw_1');

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      'GET https://api.example/v2/static-wallets/sw_1',
      'PATCH https://api.example/v2/static-wallets/sw_1',
      'POST https://api.example/v2/static-wallets/sw_1/disable',
      'POST https://api.example/v2/static-wallets/sw_1/enable',
    ]);
    expect(requests[1].body).toEqual({ webhookUrl: null, metadata: { plan: 'pro' } });
    expect(requests[1].headers).not.toHaveProperty('idempotency-key');
  });

  it('lists one page and walks every page', async () => {
    const one = client(page([{ id: 'sw_1' }]));
    await one.cryptonly.staticWallets.list({ network: 'tron', status: 'active' });
    expect(one.last().url).toBe('https://api.example/v2/static-wallets?network=tron&status=active');

    const all = client(page([{ id: 'a' }], 'cur_1'), page([{ id: 'b' }]));
    const ids: string[] = [];
    for await (const wallet of all.cryptonly.staticWallets.listAll({ customerId: 'cus_58' })) {
      ids.push(wallet.id);
    }
    expect(ids).toEqual(['a', 'b']);
    expect(all.last().url).toBe(
      'https://api.example/v2/static-wallets?customerId=cus_58&cursor=cur_1',
    );
  });
});

describe('withdrawals', () => {
  it('quotes, then creates from the quote', async () => {
    const { cryptonly, requests } = client(
      { status: 201, body: { data: { id: 'q_1', debits: [{ asset: 'USDT', amount: '102.15' }] } } },
      { status: 201, body: { data: { id: 'wd_1', status: 'created', quoteId: 'q_1' } } },
    );
    const quote = await cryptonly.withdrawals.quote({
      asset: 'USDT',
      network: 'tron',
      address: 'TJn22ewJPN89yNtrnBkagsunbrLnPyQCgs',
      amount: '100',
      reference: 'payout-7',
    });
    const withdrawal = await cryptonly.withdrawals.create({ quoteId: quote.id });

    expect(requests[0]).toMatchObject({
      method: 'POST',
      url: 'https://api.example/v2/withdrawal-quotes',
      body: { reference: 'payout-7', amount: '100' },
    });
    expect(requests[1]).toMatchObject({
      method: 'POST',
      url: 'https://api.example/v2/withdrawals',
      body: { quoteId: 'q_1' },
    });
    expect(withdrawal.status).toBe('created');
  });

  it('gets and lists', async () => {
    const { cryptonly, requests } = client({ body: { data: { id: 'wd_1' } } }, page([]));
    await cryptonly.withdrawals.get('wd_1');
    await cryptonly.withdrawals.list({ reference: 'payout-7' });
    expect(requests.map((r) => r.url)).toEqual([
      'https://api.example/v2/withdrawals/wd_1',
      'https://api.example/v2/withdrawals?reference=payout-7',
    ]);
  });
});

describe('account, balances, assets and currencies', () => {
  it('reads each from its path', async () => {
    const { cryptonly, requests } = client({ body: { data: [] } });
    await cryptonly.account.get();
    await cryptonly.balances.list();
    await cryptonly.assets.list({ network: 'tron' });
    await cryptonly.assets.list();
    await cryptonly.currencies.list();

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      'GET https://api.example/v2/account',
      'GET https://api.example/v2/balances',
      'GET https://api.example/v2/assets?network=tron',
      'GET https://api.example/v2/assets',
      'GET https://api.example/v2/currencies',
    ]);
  });

  it('refuses a response without data', async () => {
    const { cryptonly } = client({ body: { nope: true } });
    await expect(cryptonly.balances.list()).rejects.toThrow('The response has no "data"');
  });
});

describe('events', () => {
  it('lists, gets and resends', async () => {
    const { cryptonly, requests } = client(
      page([{ id: 'evt_1' }]),
      { body: { data: { id: 'evt_1' } } },
      { body: { data: { id: 'evt_1', delivery: { status: 'succeeded', attempts: 2 } } } },
    );
    await cryptonly.events.list({ status: 'failed', includeTests: true });
    await cryptonly.events.get('evt_1');
    const resent = await cryptonly.events.resend('evt_1');

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      'GET https://api.example/v2/events?status=failed&includeTests=true',
      'GET https://api.example/v2/events/evt_1',
      'POST https://api.example/v2/events/evt_1/resend',
    ]);
    expect(resent.delivery.status).toBe('succeeded');
  });
});

describe('x402 settlements', () => {
  it('reads the unversioned routes', async () => {
    const { cryptonly, requests } = client(
      { body: { data: [{ id: 's_1' }], meta: { total: 1 } } },
      { body: { data: { id: 's_1' } } },
    );
    const list = await cryptonly.x402Settlements.list({ limit: 5 });
    const one = await cryptonly.x402Settlements.get('s_1');

    expect(requests.map((r) => r.url)).toEqual([
      'https://api.example/x402/settlements?limit=5',
      'https://api.example/x402/settlements/s_1',
    ]);
    expect(list.data).toHaveLength(1);
    expect(one.id).toBe('s_1');
  });
});
