import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');

/**
 * Parses a comma-separated environment variable into trimmed non-empty strings.
 * @param {string | undefined} value
 * @param {string[]} fallback
 * @returns {string[]}
 */
function parseList(value, fallback) {
  if (!value || !value.trim()) {
    return fallback;
  }
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Application configuration loaded from environment variables with safe defaults.
 */
export function loadConfig(overrides = {}) {
  const rawLogPath = overrides.LOG_FILE_PATH ?? process.env.LOG_FILE_PATH ?? './data/download-logs.json';
  const resolvedLogPath = path.isAbsolute(rawLogPath)
    ? rawLogPath
    : path.resolve(SERVER_ROOT, rawLogPath);

  const rawFormat = (overrides.UPSTREAM_PAYLOAD_FORMAT ?? process.env.UPSTREAM_PAYLOAD_FORMAT ?? 'auto')
    .toLowerCase()
    .trim();
  const payloadFormat = ['auto', 'form', 'json'].includes(rawFormat) ? rawFormat : 'auto';

  return {
    port: Number(overrides.PORT ?? process.env.PORT ?? 4000),
    upstreamBaseUrl: (overrides.UPSTREAM_BASE_URL ?? process.env.UPSTREAM_BASE_URL ?? 'http://172.31.19.78/qpapers').replace(/\/+$/, ''),
    upstreamPayloadFormat: payloadFormat,
    upstreamTimeoutMs: Number(overrides.UPSTREAM_TIMEOUT_MS ?? process.env.UPSTREAM_TIMEOUT_MS ?? 10000),
    allowedOrigins: parseList(
      overrides.ALLOWED_ORIGINS ?? process.env.ALLOWED_ORIGINS,
      ['http://localhost:3000']
    ),
    trustProxy: String(overrides.TRUST_PROXY ?? process.env.TRUST_PROXY ?? 'true').toLowerCase() === 'true',
    logFilePath: resolvedLogPath,
    adminKey: (overrides.ADMIN_KEY ?? process.env.ADMIN_KEY ?? '').trim(),
    jwtSecret: (overrides.JWT_SECRET ?? process.env.JWT_SECRET ?? '').trim(),
    jwtTtlSeconds: Number(overrides.JWT_TTL_SECONDS ?? process.env.JWT_TTL_SECONDS ?? 3600),
    useMockUpstream: String(overrides.USE_MOCK_UPSTREAM ?? process.env.USE_MOCK_UPSTREAM ?? 'false').toLowerCase() === 'true',
  };
}
