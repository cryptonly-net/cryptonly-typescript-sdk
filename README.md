<img src="https://raw.githubusercontent.com/cryptonly-net/.github/main/profile/assets/header-banner.svg" alt="Cryptonly" width="100%" />

<div align="center">

# Cryptonly — Merchant API SDK

Official JavaScript/TypeScript SDK for the Cryptonly merchant API.

[Website](https://cryptonly.net) · [Documentation](https://docs.cryptonly.net/integration/sdk/) · [Contact](https://cryptonly.net/contact/)

</div>

---

## Install

```bash
npm install @cryptonly/sdk
```

Requires Node.js 18 or later. TypeScript users need TypeScript 4.5 or later.

Version 2 of the SDK calls [API v2](https://docs.cryptonly.net/api-reference/).

## Quick start

```ts
import { Cryptonly } from '@cryptonly/sdk';

const cryptonly = new Cryptonly({ apiKey: process.env.CRYPTONLY_API_KEY! });

const invoice = await cryptonly.invoices.create({
  amount: '100.00',
  currency: 'USD',
  reference: 'order-123',
  description: 'Order #123',
});

console.log(invoice.urls.payment); // send your customer here
```

Amounts are decimal strings, never floats. A crypto unit is an `asset` on a `network`: `USDT` on `tron`.

## Options

| Option | Default | |
| --- | --- | --- |
| `apiKey` | required | Your Cryptonly API key. It selects the account. |
| `sandbox` | `false` | Call the [sandbox](https://docs.cryptonly.net/guides/sandbox-environment/) API instead of production. |
| `baseUrl` | `https://api-merchant.cryptonly.net` | Another API origin. Takes precedence over `sandbox`. |
| `timeout` | `60000` | Milliseconds one attempt may take. |
| `maxRetries` | `2` | How many times a failed request is sent again. `0` turns retries off. |
| `appInfo` | none | `{ name, version }` of the plugin or app you build on the SDK. Sent with every request. |
| `fetch` | `globalThis.fetch` | A custom `fetch`, for tests or older runtimes. |

Every method also takes per-call options as its last argument: `{ idempotencyKey, timeout, signal }`.

## Sandbox and production

Sandbox keys work right away. Production needs a verified business: complete business verification in the dashboard. Until it's approved, production calls throw a `CryptonlyApiError` with status `403` and code `merchant.fullAccessRequired`.

## Resources

| Client | Methods | Guide |
| --- | --- | --- |
| `cryptonly.invoices` | `create`, `get`, `list`, `listAll`, `findByReference`, `cancel` | [Invoices](https://docs.cryptonly.net/guides/invoices/) |
| `cryptonly.deposits` | `create`, `get`, `list`, `listAll` | [Deposits](https://docs.cryptonly.net/guides/deposits/) |
| `cryptonly.staticWallets` | `create`, `get`, `list`, `listAll`, `update`, `disable`, `enable` | [Static wallets](https://docs.cryptonly.net/guides/static-wallets/) |
| `cryptonly.withdrawals` | `quote`, `create`, `get`, `list`, `listAll` | [Withdrawals](https://docs.cryptonly.net/guides/withdrawals/) |
| `cryptonly.balances` | `list` | [Balances](https://docs.cryptonly.net/guides/balances-transfers-and-conversions/) |
| `cryptonly.assets` | `list` | [Supported currencies](https://docs.cryptonly.net/guides/supported-currencies/) |
| `cryptonly.currencies` | `list` (fiat) | [Supported currencies](https://docs.cryptonly.net/guides/supported-currencies/) |
| `cryptonly.account` | `get` | [Fees and commissions](https://docs.cryptonly.net/guides/fees-and-commissions/) |
| `cryptonly.events` | `list`, `listAll`, `get`, `resend` | [Webhooks](https://docs.cryptonly.net/api-reference/webhooks/) |
| `cryptonly.x402Settlements` | `list`, `get` | [x402 payments](https://docs.cryptonly.net/guides/x402/) |

`get`, `update`, `cancel`, `disable` and `enable` take the id. Request and response types are exported from the package.

### What a payment cost

Every payment of an invoice says where the money went, in order: what arrived, the network fee, the commission, what is left, a conversion if your account converts, and what reached your balance. Each fee says who paid it.

```ts
const invoice = await cryptonly.invoices.get(id);
const payment = invoice.payments[0];

payment.received;             // '0.00496880'  what arrived, in payment.asset
payment.networkFee;           // { amount: '0.00000620', value: '0.28', paidBy: 'customer' }
payment.commission;           // { amount: '0.00002481', value: '1.13', rate: '0.005', paidBy: 'merchant' }
payment.net;                  // { amount: '0.00493779', value: '225.67' }
payment.conversion;           // null, or { from, commission, converted, rate, to }
payment.credited;             // { asset: 'BTC', amount: '0.00493779' }  what your balance received

invoice.paid;                 // '226.80'  value received toward the invoice, in invoice.currency
invoice.due;                  // '0.00'
invoice.overpaid;             // '0.00'
```

To have your customer pay the commission on one invoice, create it with `commissionPaidBy: 'customer'`.

### Lists

`list` returns one page, newest first, and a cursor for the next. `listAll` fetches page after page as you loop:

```ts
const page = await cryptonly.invoices.list({ status: 'paid', limit: 50 });
page.data;                    // Invoice[]
page.pagination;              // { nextCursor, hasMore }

for await (const invoice of cryptonly.invoices.listAll({ status: 'paid' })) {
  // every paid invoice
}
```

To find the invoice of an order, use `await cryptonly.invoices.findByReference('order-123')`. It returns the invoice or `null`.

### Create a deposit address

```ts
const deposit = await cryptonly.deposits.create({
  asset: 'USDT',
  network: 'tron',
  reference: 'topup-123',
});

console.log(deposit.address, deposit.minimumAmount);
```

### Give a payer a permanent address

A static wallet is one address for one payer. It takes every asset of its network, and each payment to it becomes a deposit.

```ts
const wallet = await cryptonly.staticWallets.create({
  reference: 'user_4821', // your identifier of the payer
  network: 'tron',
});

if (wallet.status === 'active') {
  console.log(wallet.address, wallet.assets); // show it to the payer
}
wallet.isNew;                 // false when the wallet existed already
```

`create` returns the wallet in use for this `reference` and `network`, or a new one, so it is safe to repeat and takes no `idempotencyKey`. Store the address instead of asking for it on every page view: writes are limited to 30 a minute. `customerId`, `metadata` and `webhookUrl` are ignored when the wallet exists already. An API key you already have needs the `staticWallets.create`, `staticWallets.list` and `staticWallets.manage` scopes added to it in the dashboard.

A payment arrives as a `deposit.statusChanged` webhook with the payer in `deposit.staticWallet.reference`. Stop showing the address when `staticWallet.statusChanged` says `frozen`, `disabled` or `blocked`. Events can arrive late or out of order, so save `statusChangedAt` with the status and ignore an event with an older one. Otherwise a late `active` event can make you show an address that is closed:

```ts
if (event.event === 'staticWallet.statusChanged') {
  const { staticWallet, statusChangedAt } = event.data;
  await db.query(
    `UPDATE static_wallets SET status = $1, status_changed_at = $2
     WHERE id = $3 AND (status_changed_at IS NULL OR status_changed_at <= $2)`,
    [staticWallet.status, statusChangedAt, staticWallet.id],
  );
}
```

### Send a withdrawal

A withdrawal takes two calls. `quote` returns the network fee and what leaves each balance. `create` sends it.

```ts
const quote = await cryptonly.withdrawals.quote({
  asset: 'USDT',
  network: 'tron',
  address: 'TJn22ewJPN89yNtrnBkagsunbrLnPyQCgs',
  amount: '50',
  reference: 'payout-123',
});

quote.networkFee;             // { amount: '2.150000', value: '2.15' }
quote.debits;                 // [{ asset: 'USDT', amount: '52.150000000000000000' }]

const withdrawal = await cryptonly.withdrawals.create({ quoteId: quote.id });
```

A quote lasts about a minute and reserves nothing. A new quote with the same `reference` replaces it. Pass `allowConversion: true` to cover a shortfall by converting another asset on your balance; `quote.conversion` then shows the conversion.

### List x402 payments

```ts
const { data } = await cryptonly.x402Settlements.list({ outcome: 'paid' });
```

The API key needs the `x402.list` scope.

## Retries and idempotency

The SDK sends a failed request again, up to `maxRetries` times, after a network failure, a timeout, a `429` (it waits for `Retry-After`) or a `5xx`.

That is safe for a `POST` because each one carries an `Idempotency-Key`, except `staticWallets.create`, which is safe without one. The API runs the first request with a key and answers a repeat within 24 hours with the stored response. The SDK generates the key. Pass your own when your process may crash and start the same operation again:

```ts
await cryptonly.invoices.create(params, { idempotencyKey: `create-invoice-${order.id}` });
```

If a `POST` still fails without an answer (`error.status === 0`), the operation may have gone through. Send the same call again with the key the failed one carried, and the API acts once:

```ts
try {
  await cryptonly.withdrawals.create(params);
} catch (error) {
  if (error instanceof CryptonlyApiError && error.status === 0) {
    await cryptonly.withdrawals.create(params, { idempotencyKey: error.idempotencyKey });
  }
}
```

A `reference` is not a retry key. It is your identifier, unique within the account: a second invoice with the same `reference` is refused with `409 invoice.referenceTaken`, and `error.details.existingId` is the invoice that holds it. See [idempotency](https://docs.cryptonly.net/api-reference/idempotency/).

## Verify webhooks

Cryptonly signs each webhook with your account's signing key. Pass the raw request body, the `x-webhook-signature` header and the key to `verifyWebhook`:

```ts
import express from 'express';
import { verifyWebhook } from '@cryptonly/sdk';

app.post('/webhooks/cryptonly', express.raw({ type: 'application/json' }), (req, res) => {
  const result = verifyWebhook(
    req.body, // the raw Buffer, not parsed JSON
    req.header('x-webhook-signature'),
    process.env.CRYPTONLY_WEBHOOK_SECRET!,
  );
  if (!result.ok) return res.sendStatus(401);
  if (result.version !== 2) return res.sendStatus(200); // see "Both formats" below

  const { event } = result;
  if (event.event === 'invoice.statusChanged') {
    const { invoice, previousStatus } = event.data;
    console.log(event.id, previousStatus, '→', invoice.status, invoice.paid, invoice.currency);
  }
  res.sendStatus(200);
});
```

- `event.id` is the same on every retry of an event, and so is the body. Store the id and skip an event you already handled.
- The signature covers the time it was made. A webhook signed more than five minutes ago is refused with `timestamp_out_of_tolerance`; change the window with `{ toleranceSeconds }`.
- After you rotate the signing key in the dashboard, API v2 webhooks carry a signature of both keys for 24 hours. `verifyWebhook` accepts either, and takes an array when you want to accept several keys yourself.
- On failure, `result.reason` is `missing_signature`, `invalid_signature`, `timestamp_out_of_tolerance` or `invalid_json`.

The events are `invoice.statusChanged`, `deposit.statusChanged`, `staticWallet.statusChanged` and `withdrawal.statusChanged`. Their `data` holds `previousStatus` and the `invoice`, `deposit`, `staticWallet` or `withdrawal` exactly as the API returns it. `staticWallet.statusChanged` also has `statusChangedAt`. See [webhooks](https://docs.cryptonly.net/api-reference/webhooks/) for payloads and retries.

### Both formats

An invoice, deposit or withdrawal created through API v1 keeps sending API v1 webhooks for its whole life. `verifyWebhook` verifies those too and returns `version: 1` with the `envelope` (`{ event, data, timestamp }`, typed as `WebhookV1Envelope`). While some of your resources were created through v1, handle both:

```ts
if (result.version === 2) handleEvent(result.event);
else handleLegacy(result.envelope);
```

If a webhook did not reach you, `cryptonly.events.list({ status: 'failed' })` lists what was not delivered and `cryptonly.events.resend(id)` sends one again.

## Errors

Every failed request throws a `CryptonlyApiError`:

| Field | |
| --- | --- |
| `status` | HTTP status, or `0` when no response arrived (network failure, timeout, abort). |
| `code` | Stable error code, such as `withdrawal.insufficientBalance`. Branch on this. |
| `message` | Human-readable message. The wording can change. |
| `fields` | For `validation.failed`: the fields that failed, each `{ field, code, message }`. |
| `details` | Data for handling the error, such as `{ existingId }` for a taken reference. |
| `docUrl` | Where the error is documented. |
| `requestId` | Include it when you contact support. |
| `attempts` | How many times the request was sent. |
| `idempotencyKey` | The `Idempotency-Key` a `POST` carried, yours or the generated one. |
| `path`, `body` | The request path and the parsed response body. |

```ts
import { CryptonlyApiError } from '@cryptonly/sdk';

try {
  await cryptonly.withdrawals.create({ quoteId });
} catch (error) {
  if (error instanceof CryptonlyApiError && error.code === 'withdrawal.insufficientBalance') {
    // top up, then quote again
  }
  throw error;
}
```

All codes are listed in the [error reference](https://docs.cryptonly.net/api-reference/errors/).

## Contributing

Bug reports and pull requests are welcome on [GitHub](https://github.com/cryptonly-net/cryptonly-typescript-sdk). For larger changes, open an issue first. See [CONTRIBUTING.md](CONTRIBUTING.md) and, for vulnerabilities, [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
