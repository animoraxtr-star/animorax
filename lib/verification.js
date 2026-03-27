import crypto from 'node:crypto';

const VERIFICATION_TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 saat

export function hashVerificationToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

export function createVerificationTokenPair() {
  const plainToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashVerificationToken(plainToken);
  const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

  return {
    plainToken,
    tokenHash,
    expiresAt,
  };
}
