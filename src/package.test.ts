import * as root from './index';
import { SDK_VERSION } from './version';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const pkg = require('../package.json') as { version: string };

describe('package', () => {
  it('names its own version', () => {
    expect(SDK_VERSION).toBe(pkg.version);
  });

  it('exports the client, the error, the webhook check and the constants', () => {
    expect(Object.keys(root).sort()).toEqual(
      [
        'Cryptonly',
        'CryptonlyApiError',
        'DepositStatus',
        'EVENT_DEPOSIT_STATUS_CHANGED',
        'EVENT_INVOICE_STATUS_CHANGED',
        'EVENT_STATIC_WALLET_STATUS_CHANGED',
        'EVENT_WITHDRAWAL_STATUS_CHANGED',
        'InvoiceStatus',
        'MERCHANT_API_BASE_URL',
        'SANDBOX_MERCHANT_API_BASE_URL',
        'SDK_VERSION',
        'StaticWalletStatus',
        'WEBHOOK_ID_HEADER',
        'WEBHOOK_SIGNATURE_HEADER',
        'WithdrawalStatus',
        'isInvoicePayable',
        'isInvoicePaymentSettled',
        'verifyWebhook',
      ].sort(),
    );
  });
});
