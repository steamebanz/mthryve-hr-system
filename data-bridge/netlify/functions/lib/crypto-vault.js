import crypto from 'node:crypto';
import { HttpError } from './errors.js';

export function decodeEncryptionKey(encoded) {
  if (typeof encoded !== 'string') throw new HttpError(503, 'CONFIGURATION', 'Inbound token encryption is not configured.');
  const key = Buffer.from(encoded, 'base64');
  if (key.length !== 32 || key.toString('base64') !== encoded) {
    throw new HttpError(503, 'CONFIGURATION', 'Inbound token encryption key must be canonical base64 for 32 random bytes.');
  }
  return key;
}

export function encryptSecret(value, key, associatedData) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(associatedData, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return {
    version: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64')
  };
}

export function decryptSecret(envelope, key, associatedData) {
  try {
    if (!envelope || envelope.version !== 1) throw new Error('Unsupported encrypted value.');
    const iv = Buffer.from(envelope.iv, 'base64');
    const tag = Buffer.from(envelope.tag, 'base64');
    const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) throw new Error('Invalid encrypted value.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(associatedData, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new HttpError(503, 'TOKEN_DECRYPTION', 'Stored inbound credentials cannot be decrypted. Reconnect the Google account after checking the encryption key.');
  }
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}
