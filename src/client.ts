import {
  DEFAULT_MAX_RETRIES,
  DEFAULT_TIMEOUT_MS,
  MERCHANT_API_BASE_URL,
  SANDBOX_MERCHANT_API_BASE_URL,
} from './config';
import {
  AppInfo,
  assertAppInfo,
  assertTimeout,
  normalizeApiKey,
  sleep,
  TransportContext,
  trimBaseUrl,
} from './http/transport';
import {
  AccountResource,
  AssetsResource,
  BalancesResource,
  CurrenciesResource,
} from './resources/account';
import { DepositsResource } from './resources/deposits';
import { EventsResource } from './resources/events';
import { InvoicesResource } from './resources/invoices';
import { StaticWalletsResource } from './resources/static-wallets';
import { WithdrawalsResource } from './resources/withdrawals';
import { X402SettlementsResource } from './resources/x402-settlements';

export interface CryptonlyConfig {
  /** API key of one account, from Accounts → Settings → Security in the dashboard. */
  apiKey: string;
  /** Use the sandbox host: test networks, no real funds. Ignored when `baseUrl` is set. */
  sandbox?: boolean;
  /** Another API host, without a trailing path. */
  baseUrl?: string;
  /** Milliseconds one attempt may take. Defaults to 60 000. */
  timeout?: number;
  /**
   * How many times a failed request is sent again: network failures,
   * timeouts, 429 and 5xx. Defaults to 2; 0 turns retries off.
   */
  maxRetries?: number;
  /** A `fetch` to use instead of the global one. */
  fetch?: typeof fetch;
  /**
   * The plugin or app you build on the SDK. It is sent with every request
   * and lets Cryptonly support see which integration made a call.
   */
  appInfo?: AppInfo;
}

/**
 * Client of the Cryptonly merchant API v2.
 *
 * ```ts
 * const cryptonly = new Cryptonly({ apiKey: process.env.CRYPTONLY_API_KEY! });
 * const invoice = await cryptonly.invoices.create({
 *   amount: '49.90',
 *   currency: 'USD',
 *   reference: 'order-1001',
 * });
 * ```
 */
export class Cryptonly {
  readonly invoices: InvoicesResource;
  readonly deposits: DepositsResource;
  readonly staticWallets: StaticWalletsResource;
  readonly withdrawals: WithdrawalsResource;
  readonly balances: BalancesResource;
  readonly assets: AssetsResource;
  readonly currencies: CurrenciesResource;
  readonly account: AccountResource;
  readonly events: EventsResource;
  readonly x402Settlements: X402SettlementsResource;

  constructor(config: CryptonlyConfig) {
    const apiKey = normalizeApiKey(config?.apiKey);
    const timeout = config.timeout ?? DEFAULT_TIMEOUT_MS;
    assertTimeout(timeout);
    const fetchImpl = config.fetch ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      throw new TypeError('Cryptonly: no fetch available; pass one in the `fetch` option');
    }
    assertAppInfo(config.appInfo);

    const ctx: TransportContext = {
      apiKey,
      baseUrl: trimBaseUrl(
        config.baseUrl ?? (config.sandbox ? SANDBOX_MERCHANT_API_BASE_URL : MERCHANT_API_BASE_URL),
      ),
      timeout,
      maxRetries: config.maxRetries ?? DEFAULT_MAX_RETRIES,
      fetchImpl: (input, init) => fetchImpl(input, init),
      appInfo: config.appInfo,
      sleep,
    };

    this.invoices = new InvoicesResource(ctx);
    this.deposits = new DepositsResource(ctx);
    this.staticWallets = new StaticWalletsResource(ctx);
    this.withdrawals = new WithdrawalsResource(ctx);
    this.balances = new BalancesResource(ctx);
    this.assets = new AssetsResource(ctx);
    this.currencies = new CurrenciesResource(ctx);
    this.account = new AccountResource(ctx);
    this.events = new EventsResource(ctx);
    this.x402Settlements = new X402SettlementsResource(ctx);
  }
}
