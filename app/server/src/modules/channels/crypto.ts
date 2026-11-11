import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Seals channel credentials before they are stored (PRD F03, ADR 0031): AES-256-GCM with a
 * random nonce per value. The key comes from CHANNEL_CREDENTIAL_KEY and lives only in the
 * deployment environment; a database dump alone cannot open the values.
 */
export interface Sealer {
  seal(plain: string): string;
  /** Throws when the value was sealed with another key or was changed. */
  open(sealed: string): string;
}

const VERSION = 'v1';

export function createSealer(keyBase64: string): Sealer {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== 32) throw new Error('CHANNEL_CREDENTIAL_KEY must be 32 bytes, base64-encoded');
  return {
    seal(plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return [VERSION, iv, cipher.getAuthTag(), body]
        .map((p) => (typeof p === 'string' ? p : p.toString('base64')))
        .join('.');
    },
    open(sealed) {
      const [version, iv, tag, body] = sealed.split('.');
      if (version !== VERSION || !iv || !tag || body === undefined)
        throw new Error('unreadable sealed value');
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
    },
  };
}
