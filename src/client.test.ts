import { fetchDouble } from './__test-helpers__/fetch-double';
import { Cryptonly } from './client';

describe('Cryptonly', () => {
  it('requires an API key', () => {
    expect(() => new Cryptonly({ apiKey: '' })).toThrow('apiKey is required');
    expect(() => new Cryptonly(undefined as never)).toThrow('apiKey is required');
  });

  it.each([
    [{}, 'https://api-merchant.cryptonly.net/v2/account'],
    [{ sandbox: true }, 'https://sandbox-api-merchant.cryptonly.net/v2/account'],
    [
      { baseUrl: 'http://localhost:8000/tenant-api-key/' },
      'http://localhost:8000/tenant-api-key/v2/account',
    ],
    [{ sandbox: true, baseUrl: 'https://proxy.example' }, 'https://proxy.example/v2/account'],
  ])('picks the host from %j', async (config, url) => {
    const double = fetchDouble({ body: { data: { id: 'acc_1' } } });
    const client = new Cryptonly({ apiKey: 'k', fetch: double.fetch, ...config });
    await client.account.get();
    expect(double.last().url).toBe(url);
  });

  it('sends a pasted key without the whitespace around it', async () => {
    const double = fetchDouble({ body: { data: {} } });
    await new Cryptonly({ apiKey: ' key_123\n', fetch: double.fetch }).account.get();
    expect(double.last().headers.authorization).toBe('Bearer key_123');
  });

  it('refuses a key or a timeout that could never work', () => {
    expect(() => new Cryptonly({ apiKey: 'two keys' })).toThrow('apiKey contains');
    expect(() => new Cryptonly({ apiKey: 'k', timeout: Infinity })).toThrow('timeout must be');
  });

  it('names the plugin on every request', async () => {
    const double = fetchDouble({ body: { data: [] } });
    const client = new Cryptonly({
      apiKey: 'k',
      fetch: double.fetch,
      appInfo: { name: 'whmcs', version: '1.2.0' },
    });
    await client.balances.list();
    expect(double.last().headers).toMatchObject({
      'x-cryptonly-plugin-name': 'whmcs',
      'x-cryptonly-plugin-version': '1.2.0',
    });
  });

  it.each([
    { name: '' },
    { name: 'my plugin' },
    { name: 'ok', version: '1.0 beta' },
    { name: 'x'.repeat(41) },
  ])('refuses appInfo %j, which the API would not record', (appInfo) => {
    expect(() => new Cryptonly({ apiKey: 'k', appInfo })).toThrow(TypeError);
  });
});
