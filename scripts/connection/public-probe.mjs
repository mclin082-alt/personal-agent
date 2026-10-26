import { writeFile } from 'node:fs/promises';
import { luckinAdapter } from './luckin.mjs';

// No real credential, session, account or user location. A fixed, explicitly
// invalid bearer is a negative control, never a substitute for real login.
const record = { executed_at: new Date().toISOString(), scope: 'official MCP invalid-credential control; public docs coordinates only',
  credential: 'synthetic_invalid', outcome: 'not_started', account_ownership: 'not_verified' };
try {
  record.checks = await luckinAdapter(null, () => {}, { businessRead: true }).check('SYNTHETIC_INVALID_R01_NEGATIVE_CONTROL', AbortSignal.timeout(45000));
  record.outcome = 'shop_query_also_passes_invalid_credential';
} catch (error) {
  record.outcome = [401, 403].includes(error.httpStatus) ? 'invalid_credential_http_rejected' : 'query_failed_cause_unclassified';
  if (Number.isInteger(error.httpStatus)) record.http_status = error.httpStatus;
}
await writeFile(new URL('../../docs/delivery/evidence/r01-e03/invalid-credential-control.json', import.meta.url), JSON.stringify(record, null, 2));
console.log(JSON.stringify(record));
