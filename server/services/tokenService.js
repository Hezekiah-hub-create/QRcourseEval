const crypto = require('crypto');

/**
 * Cryptographic Token Service (Sections 3.4 & 3.6)
 *
 * 1. Short-lived HMAC-SHA256 rotating credentials for:
 *    - In-person dynamic QR codes (default 30s interval)
 *    - Online signed attendance/round links (default 60s interval)
 * 2. Single-use anonymous feedback credentials:
 *    - 256-bit cryptographically random raw token returned to client once
 *    - Only SHA-256(rawToken) is persisted in anonymous_credentials
 */

const MASTER_SIGNING_SECRET =
  process.env.SESSION_SIGNING_SECRET ||
  process.env.JWT_SECRET ||
  'htu-bcsc011-dev-signing-secret-change-in-production';

function deriveSessionKey(signingKeyRef) {
  return crypto
    .createHmac('sha256', MASTER_SIGNING_SECRET)
    .update(String(signingKeyRef || 'default-key-ref'))
    .digest();
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str) {
  let b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  return Buffer.from(b64, 'base64').toString('utf8');
}

/**
 * Issue a short-lived HMAC-SHA256 signed session or round token.
 * @param {object} opts - { sessionId, signingKeyRef, purpose: 'checkin'|'round', roundId?, intervalSec }
 */
function signDynamicToken({ sessionId, signingKeyRef, purpose = 'checkin', roundId = null, intervalSec = 30 }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Number(intervalSec) || 30;
  // Align window slightly + allow graceful expiry calculation
  const exp = nowSec + ttl;
  const nonce = crypto.randomBytes(6).toString('hex');

  const payload = {
    sid: sessionId,
    p: purpose,
    rid: roundId || null,
    iat: nowSec,
    exp,
    n: nonce,
  };

  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', deriveSessionKey(signingKeyRef))
    .update(payloadB64)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  return {
    token: `${payloadB64}.${sig}`,
    issuedAt: new Date(nowSec * 1000).toISOString(),
    expiresAt: new Date(exp * 1000).toISOString(),
    intervalSec: ttl,
  };
}

/**
 * Verify a dynamic HMAC-SHA256 token against a session's signing_key_ref.
 * Allows a small clock-skew grace window only when explicitly configured (default 5s for slow mobile networks).
 */
function verifyDynamicToken(token, signingKeyRef, { expectedSessionId, expectedPurpose, expectedRoundId, graceSec = 5 } = {}) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'Malformed session credential.' };
  }

  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Invalid credential structure.' };
  }

  const [payloadB64, providedSig] = parts;
  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    return { valid: false, reason: 'Unreadable credential payload.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', deriveSessionKey(signingKeyRef))
    .update(payloadB64)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Credential signature invalid or tampered.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || nowSec > payload.exp + graceSec) {
    return { valid: false, expired: true, reason: 'QR code / signed link has expired. Please scan the latest code.' };
  }

  if (expectedSessionId && payload.sid !== expectedSessionId) {
    return { valid: false, reason: 'Credential belongs to a different lecture session.' };
  }

  if (expectedPurpose && payload.p !== expectedPurpose) {
    return { valid: false, reason: `Credential is for ${payload.p}, not ${expectedPurpose}.` };
  }

  if (expectedRoundId && payload.rid !== expectedRoundId) {
    return { valid: false, reason: 'Credential does not match the active feedback round.' };
  }

  return { valid: true, payload };
}

/**
 * Decode payload without verification (ONLY to look up sessionId before verifying HMAC).
 */
function peekTokenPayload(token) {
  try {
    if (!token || !token.includes('.')) return null;
    const [payloadB64] = String(token).trim().split('.');
    return JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    return null;
  }
}

/**
 * Generate a 256-bit single-use anonymous feedback credential & its SHA-256 hash.
 */
function generateAnonymousCredential() {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashAnonymousToken(rawToken);
  return { rawToken, tokenHash };
}

function hashAnonymousToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

/**
 * Coarsen timestamp to 5-minute UTC buckets to minimise timing-linkage risks (Act 843).
 */
function coarsenTimeBucket(date = new Date()) {
  const ms = 5 * 60 * 1000;
  return new Date(Math.floor(date.getTime() / ms) * ms).toISOString();
}

module.exports = {
  signDynamicToken,
  verifyDynamicToken,
  peekTokenPayload,
  generateAnonymousCredential,
  hashAnonymousToken,
  coarsenTimeBucket,
};
