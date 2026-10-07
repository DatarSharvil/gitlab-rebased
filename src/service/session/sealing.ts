import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export interface Sealing {
  seal(token: string, boundTo: string): string;
  opened(sealed: string, boundTo: string): string | undefined;
}

export const SESSION_KEY = 'REBASED_SESSION_KEY';

const MAKES_ONE = '`openssl rand -base64 32` makes one';

const CIPHER = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

const sealingUnder = (key: Buffer): Sealing => ({
  seal: (token, boundTo) => {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(CIPHER, key, iv, { authTagLength: TAG_BYTES }).setAAD(Buffer.from(boundTo));
    const sealed = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);

    return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64');
  },
  opened: (sealed, boundTo) => {
    const read = Buffer.from(sealed, 'base64');

    if (read.length < IV_BYTES + TAG_BYTES) return undefined;
    const decipher = createDecipheriv(CIPHER, key, read.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES })
      .setAAD(Buffer.from(boundTo))
      .setAuthTag(read.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));

    try {
      return Buffer.concat([decipher.update(read.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString();
    } catch {
      return undefined;
    }
  },
});

/** Node decodes base64 leniently, skipping what is not base64, so only a key that encodes back to itself is one. */
export const sealingIn = (
  env: Record<string, string | undefined> = process.env,
): Sealing | { readonly whyNot: string } => {
  const given = env[SESSION_KEY]?.trim();

  if (!given) return { whyNot: `Set ${SESSION_KEY} for one: ${MAKES_ONE}.` };
  const key = Buffer.from(given, 'base64');

  if (key.length !== KEY_BYTES || key.toString('base64') !== given) {
    return { whyNot: `${SESSION_KEY} is not ${KEY_BYTES} bytes in base64: ${MAKES_ONE}.` };
  }
  return sealingUnder(key);
};

let offered: ReturnType<typeof sealingIn> | undefined;

export const theSealing = (): Sealing | undefined => {
  offered ??= sealingIn();
  return 'whyNot' in offered ? undefined : offered;
};

export const digestOf = (reference: string): string => createHash('sha256').update(reference).digest('base64url');
