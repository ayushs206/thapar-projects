/**
 * Strict, ReDoS-safe input validation and IP extraction helpers.
 *
 * Security notes:
 * - Never construct `new RegExp(userInput)` anywhere in the codebase.
 * - Always enforce `typeof === 'string'` and tight length bounds BEFORE running any regex.
 * - Patterns below use only single flat character classes with bounded quantifiers (O(n) time, zero backtracking).
 */

const SUBJECT_CODE_MAX_INPUT_LEN = 24;
const SUBJECT_CODE_REGEX = /^[A-Z0-9]{2,15}$/;

const RESOURCE_ID_MIN_LEN = 4;
const RESOURCE_ID_MAX_LEN = 256;
const RESOURCE_ID_REGEX = /^[A-Za-z0-9_=-]+$/;

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

/**
 * Detects suspicious regex/injection metacharacters early for explicit security rejection messages.
 * @param {string} value
 * @returns {boolean}
 */
export function hasUnsafePatternChars(value) {
  return CONTROL_CHAR_REGEX.test(value) || /[.*+?^${}()|[\]\\/<>;'"`~!]/.test(value);
}

/**
 * Validates and normalizes a Thapar subject/course code (e.g. "UCS303", "UTA003").
 * Rejects ReDoS payloads, regex metacharacters, path traversal, and excessively long inputs.
 * @param {unknown} rawInput
 * @returns {{ valid: true, value: string } | { valid: false, error: string }}
 */
export function validateSubjectCode(rawInput) {
  if (typeof rawInput !== 'string') {
    return { valid: false, error: 'Subject code must be a string.' };
  }

  if (rawInput.length > SUBJECT_CODE_MAX_INPUT_LEN) {
    return {
      valid: false,
      error: `Subject code exceeds maximum length of ${SUBJECT_CODE_MAX_INPUT_LEN} characters.`,
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Subject code is required.' };
  }

  if (hasUnsafePatternChars(trimmed)) {
    return {
      valid: false,
      error: 'Subject code contains disallowed characters or regex metacharacters.',
    };
  }

  const normalized = trimmed.toUpperCase();
  if (!SUBJECT_CODE_REGEX.test(normalized)) {
    return {
      valid: false,
      error: 'Subject code must be 2 to 15 alphanumeric characters (e.g. UCS303, UTA018).',
    };
  }

  return { valid: true, value: normalized };
}

/**
 * Validates an upstream download resource `id` token (e.g. `BvWzJtrUyZG9...`).
 * Prevents SSRF, path traversal, and query parameter injection.
 * @param {unknown} rawId
 * @returns {{ valid: true, value: string } | { valid: false, error: string }}
 */
export function validateResourceId(rawId) {
  if (typeof rawId !== 'string') {
    return { valid: false, error: 'Resource id must be a string.' };
  }

  const trimmed = rawId.trim();
  if (trimmed.length < RESOURCE_ID_MIN_LEN || trimmed.length > RESOURCE_ID_MAX_LEN) {
    return {
      valid: false,
      error: `Resource id length must be between ${RESOURCE_ID_MIN_LEN} and ${RESOURCE_ID_MAX_LEN} characters.`,
    };
  }

  if (!RESOURCE_ID_REGEX.test(trimmed)) {
    return { valid: false, error: 'Resource id contains invalid characters.' };
  }

  return { valid: true, value: trimmed };
}

/**
 * Sanitizes a filename for safe use in a Content-Disposition header.
 * @param {unknown} rawName
 * @param {string} fallback
 * @returns {string}
 */
export function sanitizeFilename(rawName, fallback = 'question-paper.pdf') {
  if (typeof rawName !== 'string' || !rawName.trim()) {
    return fallback;
  }

  const base = rawName.split(/[/\\]/).pop() ?? '';
  const cleaned = base
    .slice(0, 120)
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/^\.+/, '');

  return cleaned || fallback;
}

/**
 * Normalizes IPv6-mapped IPv4 addresses (e.g. `::ffff:127.0.0.1` -> `127.0.0.1`).
 * @param {string} rawIp
 * @returns {string}
 */
function normalizeIp(rawIp) {
  const trimmed = rawIp.trim();
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.slice(7);
  }
  return trimmed;
}

/**
 * Extracts the best-available client IP, honoring Cloudflare Tunnel headers when present.
 * @param {import('express').Request} req
 * @returns {string}
 */
export function extractClientIp(req) {
  const headerCandidates = [
    req.headers['cf-connecting-ip'],
    req.headers['true-client-ip'],
    req.headers['x-real-ip'],
  ];

  for (const candidate of headerCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return normalizeIp(candidate);
    }
  }

  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const firstIp = forwarded.split(',')[0];
    if (firstIp && firstIp.trim()) {
      return normalizeIp(firstIp);
    }
  }

  const fallback = req.ip || req.socket?.remoteAddress || 'unknown';
  return normalizeIp(String(fallback));
}
