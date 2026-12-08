import crypto from 'node:crypto';

const EPOCH_SECRET_FALLBACK = crypto.randomBytes(32);

/**
 * Compares two strings in constant time by hashing both inputs first so length differences
 * never leak via timing side-channels.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/**
 * Derives a dedicated HMAC signing key for JWTs from `JWT_SECRET` or `ADMIN_KEY`.
 * Falls back to a process-ephemeral random secret if neither is configured.
 * @param {{ jwtSecret?: string, adminKey?: string }} config
 * @returns {Buffer}
 */
export function resolveJwtSigningKey(config) {
  if (config.jwtSecret) {
    return crypto.createHash('sha256').update(config.jwtSecret, 'utf8').digest();
  }
  if (config.adminKey) {
    return crypto
      .createHmac('sha256', config.adminKey)
      .update('intratunnel-admin-jwt-v1', 'utf8')
      .digest();
  }
  return EPOCH_SECRET_FALLBACK;
}

/**
 * Encodes an object as base64url JSON.
 * @param {Record<string, unknown>} obj
 * @returns {string}
 */
function encodeBase64UrlJson(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

/**
 * Signs a compact HS256 JWT (RFC 7519) for an authenticated admin session.
 * @param {Record<string, unknown>} claims
 * @param {Buffer} signingKey
 * @param {number} ttlSeconds
 * @returns {{ token: string, expiresIn: number, expiresAt: string }}
 */
export function signAdminJwt(claims, signingKey, ttlSeconds = 3600) {
  const nowSec = Math.floor(Date.now() / 1000);
  const safeTtl = Math.max(60, Math.min(Number(ttlSeconds) || 3600, 86400));
  const expSec = nowSec + safeTtl;

  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    ...claims,
    sub: 'admin',
    role: 'admin',
    iat: nowSec,
    exp: expSec,
    jti: crypto.randomUUID(),
  };

  const signingInput = `${encodeBase64UrlJson(header)}.${encodeBase64UrlJson(payload)}`;
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(signingInput, 'utf8')
    .digest('base64url');

  return {
    token: `${signingInput}.${signature}`,
    expiresIn: safeTtl,
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

/**
 * Verifies an HS256 admin JWT, rejecting `alg: none`, tampered signatures, and expired tokens.
 * @param {string} token
 * @param {Buffer} signingKey
 * @returns {{ valid: true, payload: Record<string, unknown> } | { valid: false, error: string }}
 */
export function verifyAdminJwt(token, signingKey) {
  if (typeof token !== 'string' || !token.trim()) {
    return { valid: false, error: 'Missing authentication token.' };
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return { valid: false, error: 'Malformed JWT token.' };
  }

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  if (!encodedHeader || !encodedPayload || !encodedSig) {
    return { valid: false, error: 'Malformed JWT token.' };
  }

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'Invalid JWT encoding.' };
  }

  // Strictly enforce HS256 to prevent algorithm confusion / alg=none attacks
  if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') {
    return { valid: false, error: 'Unsupported JWT algorithm or type.' };
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSig = crypto
    .createHmac('sha256', signingKey)
    .update(signingInput, 'utf8')
    .digest();

  let providedSig;
  try {
    providedSig = Buffer.from(encodedSig, 'base64url');
  } catch {
    return { valid: false, error: 'Invalid JWT signature encoding.' };
  }

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    return { valid: false, error: 'Invalid token signature.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { valid: false, error: 'Session expired. Please sign in again.' };
  }

  if (typeof payload.nbf === 'number' && payload.nbf > nowSec) {
    return { valid: false, error: 'Token is not active yet.' };
  }

  if (payload.role !== 'admin') {
    return { valid: false, error: 'Insufficient permissions.' };
  }

  return { valid: true, payload };
}
