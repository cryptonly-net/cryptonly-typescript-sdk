/** Production merchant API host. */
export const MERCHANT_API_BASE_URL = 'https://api-merchant.cryptonly.net';

/** Sandbox merchant API host: test networks, no real funds. */
export const SANDBOX_MERCHANT_API_BASE_URL = 'https://sandbox-api-merchant.cryptonly.net';

/** Header that names the SDK version on every request. */
export const SDK_VERSION_HEADER = 'x-cryptonly-typescript-sdk-version';
/** Headers that name the plugin or app built on the SDK (`appInfo`). */
export const PLUGIN_NAME_HEADER = 'x-cryptonly-plugin-name';
export const PLUGIN_VERSION_HEADER = 'x-cryptonly-plugin-version';

export const WEBHOOK_SIGNATURE_HEADER = 'x-webhook-signature';
export const WEBHOOK_ID_HEADER = 'x-webhook-id';

export const DEFAULT_TIMEOUT_MS = 60_000;
export const DEFAULT_MAX_RETRIES = 2;
