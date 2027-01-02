# Changelog

All notable changes to `@cryptonly/sdk` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.7.1] - 2027-01-02

### Fixed

- The SDK no longer follows redirects. Before, a 307 or 308 answer sent the request body on, even to another host (without the API key). The API does not redirect; a redirect from a proxy is now a `CryptonlyApiError` with its status.
- `listAll` throws `CryptonlyApiError` when the API returns the same cursor twice in a row. Before, the loop never ended.
- `verifyWebhook` throws `TypeError` when `toleranceSeconds` is `NaN` or negative. Before, `NaN` turned off the check of the webhook's age; the signature was still checked.
- `.` and `..` are refused as an id. Before, they changed the path of the request.

## [2.7.0] - 2027-01-02

### Added

- `suspended` status of a withdrawal: it is held for a compliance review before it is sent, and ends in `processing` or `failed`.
- `statusReason` on a withdrawal: `complianceReview` while it is `suspended`, `complianceRejected` when the review rejected it.

### Changed

- Documentation only: a `suspended` deposit is being reviewed and is **not final**. It ends in `completed`, or in `failed` with `statusReason` `complianceRejected`. The API works this way with every version of the SDK. If your code treats a `suspended` deposit as final, update it.

## [2.6.2] - 2026-12-30

### Changed

- No code changes. Published again from a new repository, because npm could not find the source commit of 2.6.1.

## [2.6.1] - 2026-12-29

### Changed

- README: the error code before business verification is approved is now `merchant.fullAccessRequired` (was `tenant.fullAccessRequired`), and a blocked organization gets `merchant.blocked` (was `tenant.blocked`). The API returns the new codes to every version of the SDK. If your code compares these codes, update it.

## [2.6.0] - 2026-12-27

### Added

- `staticWallets`: permanent addresses that take every payment of one payer. `create`, `get`, `list`, `listAll`, `update`, `disable` and `enable`, with the types `StaticWallet` and `StaticWalletStatus`.
- `staticWallets.create` returns the wallet in use for the `reference` and `network`, or a new one, and says which in `isNew`. It sends no `Idempotency-Key`, because the call is safe to repeat.
- The `staticWallet.statusChanged` webhook in `WebhookEvent` (`EVENT_STATIC_WALLET_STATUS_CHANGED`). Its `data` has `previousStatus`, `statusChangedAt` and `staticWallet`. Events can arrive out of order: ignore one with an older `statusChangedAt` than you saved.
- `staticWallet` on a deposit: the `id` and `reference` of the wallet the payment arrived on, or `null`. The first event of such a deposit has `previousStatus: null`. One below the minimum is `failed` with `statusReason: 'belowMinimum'`; a `suspended` one has `statusReason: null`.
- `staticWalletId` and `customerId` as filters of `deposits.list` and `deposits.listAll`.

## [2.5.0] - 2026-12-26

### Added

- `'avalanche'` in the `Network` type: AVAX, USDT and USDC on the Avalanche C-Chain.

## [2.4.0] - 2026-12-24

### Added

- `requestedNetwork` on a deposit: the network you requested, when the customer sent the asset on another EVM network and the payment was credited there. `network` is then where it arrived. `null` on every other deposit.

## [2.3.0] - 2026-12-20

### Added

- `'polygon'` in the `Network` type.
- `'arbitrum'` in the `Network` type,

## [2.2.0] - 2026-12-19

### Added

- `underpaymentTolerance` on an invoice and on `account.get()`: how much less than its amount an invoice may receive and still be `paid`, as a fraction (`"0.001"` is 0.1%). The merchant sets it for the account in the dashboard, from 0 to 5%; each invoice keeps the value it was created with. Until now it was 0.1% for everyone, and that stays the default.

## [2.1.0] - 2026-12-18

### Added

- Invoice status `partially_paid_waiting` (`InvoiceStatus.PARTIALLY_PAID_WAITING`): less than the amount arrived and the customer can pay the rest on the same payment page until `expiresAt`. An invoice paid that way lists every payment in `payments`. `partially_paid` stays final: the invoice expired with part of it paid.
- `isInvoicePayable(invoice)`: whether the customer can still pay, for the first time or the rest.
- `paidBy` on a payment's `conversion.commission`: `customer` when the customer paid the auto-conversion commission on top of the invoice, `merchant` otherwise. A customer who pays the commission (`commissionPaidBy: 'customer'`, or the account setting) now pays the auto-conversion commission too, so the invoice amount is converted in full.
- `expectedBreakdown.conversionCommission` on a payment: the part of `expected` added for that commission, `"0"` when there is none.

### Changed

- `invoice.payments` lists the payments that were received (`completed`, and `suspended` while held for review). Payments the customer started and did not send are no longer listed.
- `isInvoicePaymentSettled()` is false for `partially_paid_waiting`: handle that status before you treat an underpayment as final.

### Removed

- `fees.commission.stablecoinRate` on `account.get()`. The API no longer has a separate rate for USDT and USDC: one commission rate applies to every asset.

## [2.0.0] - 2026-12-18

Version 2 calls [API v2](https://docs.cryptonly.net/api-reference/) only. Stay on 1.x while your code calls API v1.

### Added

- Client for API v2: `invoices`, `deposits`, `withdrawals`, `balances`, `assets`, `currencies`, `account`, `events` and `x402Settlements`.
- A fee breakdown on every payment: `received`, `networkFee`, `commission`, `net`, `conversion` and `credited`, with who paid each fee, and `paid`, `due` and `overpaid` on an invoice.
- `commissionPaidBy` on `invoices.create`, to have the customer pay the commission on one invoice.
- `metadata` on invoices, deposits and withdrawals.
- `listAll()` on every list, for `for await`, and `invoices.findByReference()`.
- `events.list()`, `events.get()` and `events.resend()`: webhook events with the state of their delivery.
- Retries: network failures, timeouts, `429` and `5xx` are sent again, up to `maxRetries` (default 2). Every POST carries an `Idempotency-Key`, yours through `{ idempotencyKey }` or a generated one; a failed call reports it as `error.idempotencyKey`, so it can be repeated safely.
- `verifyWebhook()`: one function for every event. It verifies API v2 webhooks (`t=…,v1=…`, with a five-minute tolerance and several keys) and API v1 webhooks, and says which format it was.
- `appInfo: { name, version }`: names the plugin or app built on the SDK. The SDK sends it as `x-cryptonly-plugin-name` and `x-cryptonly-plugin-version`, and its own version as `x-cryptonly-typescript-sdk-version`.
- Per-call options on every method: `idempotencyKey`, `timeout`, `signal`.
- `SDK_VERSION`.

### Changed

- **Breaking:** the client calls API v2. Resource names are plural, amounts are decimal strings, `currency` is fiat and `asset` + `network` is crypto, `orderId` is `reference`.
- **Breaking:** `CryptonlyApiError` carries `code` without the `exceptions.` prefix, `fields`, `details` (was `extension`), `docUrl`, `attempts` and `idempotencyKey`. Its constructor takes an options object.
- **Breaking:** a repeated `reference` is always refused with `409`, with the existing id in `error.details.existingId`. In 1.x a repeated deposit `orderId` returned the open deposit. Retries are made safe by the idempotency key instead.
- The API key is sent as `Authorization: Bearer`.

### Removed

- The API v1 client and everything that came with it: `client.invoice`, `client.deposit`, `client.withdrawal`, `verifyInvoiceWebhook`, `verifyDepositWebhook`, `verifyWithdrawalWebhook`, `newSdkOrderId`, the `CRYPTONLY_EXCEPTION_*` and `CRYPTONLY_WEBHOOK_EVENT_*` constants, `MERCHANT_API_KEY_HEADER` and the API v1 request and response types. API v1 webhook bodies are still typed (`WebhookV1Envelope`), because resources created through API v1 keep sending them.

## [1.10.0] - 2026-12-12

### Added

- `'LTC'` (Litecoin main chain) in `SupportedNetwork`.
- `MerchantCurrency.depositEnabled`: whether payers of the API key's account can use the currency.

### Changed

- `MerchantCurrency.depositCommission` is documented as a percentage: `0.5` means 0.5%. The value the API returns is unchanged.
- Network fees on deposits and withdrawals are documented as the blockchain fee plus AML screening.
- README: new "Sandbox and production" section. Sandbox keys work right away; production keys need an approved business verification (KYB), otherwise calls return `403 tenant.fullAccessRequired`.

## [1.9.2] - 2026-10-30

### Changed

- The npm homepage link now points to https://cryptonly.net. The repository link still points to GitHub.

## [1.9.1] - 2026-10-24

### Changed

- Shorter README. It now documents `client.x402Settlements` and the `baseUrl` option, and gives the license as MIT.

## [1.9.0] - 2026-10-22

### Added

- `'spl'` in `TokenType`, for the Solana `USDC_SOL` and `USDT_SOL` currencies. Native `SOL` has no token type, and withdrawal fees on Solana are quoted in `SOL`.
- `WithdrawalAutoConvertPreview.commissionAmount`: the conversion commission in `fromAssetCode`, already included in `fromAmount`.
- `Invoice.x402Url`: a URL AI agents pay with an x402 client. A request without payment answers `402 Payment Required`, and a paid retry settles the invoice. Present unless x402 is off for the invoice.
- `Invoice.paymentChannel` (`InvoicePaymentChannel`): `address` or `x402`, once the invoice was paid.
- `CreateInvoiceApiKeyRequest.x402Enabled`: set `false` to create an invoice without an `x402Url`.

## [1.7.0] - 2026-10-17

### Removed

- `SettlementBreakdown.depositNetworkFeeAmount` and `SettlementBreakdown.depositNetworkFeeAmountUsd`.

## [1.6.0] - 2026-10-17

### Removed

- `client.addressProvision`, the `AddressProvision*` types, the `ADDRESS_PROVISION_*` constants, and `CRYPTONLY_EXCEPTION_ADDRESS_PROVISION_TEMPORARILY_DISABLED`.
- `DepositStatusChangedWebhookData.addressProvisionId`.
- `CRYPTONLY_WEBHOOK_EVENT_X402_PAYMENT_SETTLED`, `CRYPTONLY_WEBHOOK_EVENT_X402_PAYMENT_FAILED`, and the `CryptonlyX402Payment*WebhookBody` types. x402 settlement outcomes are read with `x402Settlements.list` and `x402Settlements.get`.

## [1.5.0] - 2026-10-06

### Changed

- `MerchantCurrency.minDepositAmount` is now always above the current network fee.
- Invoice crypto amounts at checkout include the network fee.

### Deprecated

- `client.addressProvision`, the `AddressProvision*` types and the `ADDRESS_PROVISION_*` constants. Address provisioning is temporarily disabled and both calls fail with HTTP 503; use `deposit.create` instead.
- `DepositStatusChangedWebhookData.addressProvisionId` is no longer sent.

## [1.4.0] - 2026-10-01

### Added

- `'Base'` in `SupportedNetwork`, for the new `USDC_BASE` and `ETH_BASE` currencies.

## [1.3.0] - 2026-07-26

### Added

- Optional `successUrl` and `failedUrl` on invoice create and invoice responses. Status mapping: `returnUrl` for `cancelled` / `expired`, `successUrl` for `paid` / `overpaid`, `failedUrl` for `failed` / `suspended` / `partially_paid`. No CTA while `created` or `processing`.

## [1.2.0] - 2026-07-24

### Removed

- Removed the `converting` resource (`client.converting`) and related types and error codes. Use `allowAutoConvert` on `withdrawal.quote` when a withdrawal needs funding from another balance.

### Changed

- `WithdrawalAutoConvertPreview` now uses `fromAssetCode` / `toAssetCode`.

## [1.1.0] - 2026-07-19

### Removed

- Removed `commissionAmount` and `commissionUsd` from `ConvertingPreview`, `ConvertingQuote`, and `ConvertingCommitResult` (`converting` resource). Conversions no longer charge a separate commission line item.
- Removed `commissionAmount` from `WithdrawalAutoConvertPreview` (the `autoConvert` field on `WithdrawalQuote`).
- Removed `principalFromAmount` and `totalFromDebit` from `ConvertingPreview`, `ConvertingQuote`, and `ConvertingCommitResult`. Use `fromAmount` as the single source debit field on all conversion responses.
- Removed `totalFromDebit` from `WithdrawalAutoConvertPreview` (redundant with `fromAmount`).

## [1.0.1] - 2026-06-25

### Changed

- `Invoice.paymentPageUrl` is now required on all merchant invoice surfaces: `POST /invoice` (create), `GET /invoice`, `GET /invoice/list`, and invoice status webhooks.

## [1.0.2] - 2026-07-04

### Changed

- `Invoice.status` remove unused status from the related type

## [1.0.3] - 2026-07-06

### Changed

- changed repository and documentation url
