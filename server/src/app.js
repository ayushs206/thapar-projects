import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { loadConfig } from './config.js';
import { JsonLogStore } from './services/logStore.js';
import { createUpstreamClient } from './services/upstreamClient.js';
import {
  constantTimeEqual,
  resolveJwtSigningKey,
  signAdminJwt,
  verifyAdminJwt,
} from './utils/jwtAuth.js';
import {
  extractClientIp,
  sanitizeFilename,
  validateResourceId,
  validateSubjectCode,
} from './utils/validation.js';

/**
 * Creates the Express application with configurable dependencies for clean testing and runtime.
 * @param {Partial<ReturnType<typeof loadConfig>>} [configOverrides]
 * @param {{ upstreamClient?: ReturnType<typeof createUpstreamClient>, logStore?: JsonLogStore }} [deps]
 */
export function createApp(configOverrides = {}, deps = {}) {
  const config = loadConfig(configOverrides);
  const logStore = deps.logStore ?? new JsonLogStore(config.logFilePath);
  const upstreamClient = deps.upstreamClient ?? createUpstreamClient(config);
  const jwtSigningKey = resolveJwtSigningKey(config);

  const app = express();

  if (config.trustProxy) {
    // 1 hop = Cloudflare Tunnel (cloudflared) in front of Express
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (config.allowedOrigins.includes('*') || config.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '16kb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => extractClientIp(req),
    message: { error: 'Too many requests. Please wait a moment before trying again.' },
  });

  app.use('/api', apiLimiter);

  /**
   * Health check endpoint for Cloudflare Tunnel & Vercel frontend status badge.
   */
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'intratunnel-server',
      mode: config.useMockUpstream ? 'mock' : 'live',
      upstreamConfigured: Boolean(config.upstreamBaseUrl),
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * POST /api/papers
   * Accepts `{ subjectCode }` (or `{ ccode }`), validates against ReDoS/regex attacks,
   * forwards POST to `view1.php`, parses the HTML table, and returns entries with IDs.
   */
  app.post('/api/papers', async (req, res, next) => {
    try {
      const rawCode = req.body?.subjectCode ?? req.body?.ccode;
      const validation = validateSubjectCode(rawCode);
      if (!validation.valid) {
        return res.status(400).json({
          error: validation.error,
          code: 'INVALID_SUBJECT_CODE',
        });
      }

      const subjectCode = validation.value;
      const result = await upstreamClient.fetchPapers(subjectCode);

      return res.json({
        subjectCode,
        count: result.papers.length,
        hasTable: result.hasTable,
        headers: result.headers,
        papers: result.papers,
      });
    } catch (err) {
      return next(err);
    }
  });

  /**
   * GET /api/download?id=...&code=...&title=...
   * Proxies `download.php?id=...` from the local intranet server, records the user's IP
   * and downloaded resource in local JSON storage, and streams the file as an attachment.
   */
  app.get('/api/download', async (req, res, next) => {
    const clientIp = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] ?? '').slice(0, 256);

    const idValidation = validateResourceId(req.query.id);
    if (!idValidation.valid) {
      return res.status(400).json({
        error: idValidation.error,
        code: 'INVALID_RESOURCE_ID',
      });
    }

    const resourceId = idValidation.value;
    const rawCode = typeof req.query.code === 'string' ? req.query.code : '';
    const codeCheck = rawCode ? validateSubjectCode(rawCode) : null;
    const subjectCode = codeCheck?.valid ? codeCheck.value : 'UNKNOWN';
    const resourceTitle =
      typeof req.query.title === 'string'
        ? req.query.title.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 140)
        : '';

    const suggestedFilename = sanitizeFilename(
      `${subjectCode !== 'UNKNOWN' ? `${subjectCode}_` : ''}${resourceTitle || resourceId.slice(0, 12)}.pdf`
    );

    try {
      const file = await upstreamClient.fetchDownload(resourceId, suggestedFilename);

      await logStore.append({
        ip: clientIp,
        userAgent,
        subjectCode,
        resourceId,
        resourceTitle: resourceTitle || file.filename,
        filename: file.filename,
        status: 'success',
        httpStatus: file.status,
        contentType: file.contentType,
        bytes: file.bytes,
      });

      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Content-Length', String(file.bytes));
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(file.buffer);
    } catch (err) {
      await logStore
        .append({
          ip: clientIp,
          userAgent,
          subjectCode,
          resourceId,
          resourceTitle: resourceTitle || suggestedFilename,
          status: 'failed',
          httpStatus: err.statusCode ?? 502,
          error: err.message,
        })
        .catch(() => {});

      return next(err);
    }
  });

  const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => extractClientIp(req),
    message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
  });

  /**
   * Middleware verifying `Authorization: Bearer <jwt>` for admin endpoints.
   */
  function requireAdminJwt(req, res, next) {
    if (!config.adminKey) {
      return res.status(503).json({
        error: 'Admin login is not configured on the server (missing ADMIN_KEY).',
        code: 'ADMIN_AUTH_UNCONFIGURED',
      });
    }

    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in with your admin key.',
        code: 'AUTH_REQUIRED',
      });
    }

    const token = authHeader.slice(7).trim();
    const verification = verifyAdminJwt(token, jwtSigningKey);
    if (!verification.valid) {
      return res.status(401).json({
        error: verification.error,
        code: 'INVALID_OR_EXPIRED_TOKEN',
      });
    }

    req.adminSession = verification.payload;
    return next();
  }

  /**
   * POST /api/admin/login
   * Exchanges a valid ADMIN_KEY for a signed HS256 JWT token.
   */
  app.post('/api/admin/login', adminLoginLimiter, (req, res) => {
    if (!config.adminKey) {
      return res.status(503).json({
        error: 'Admin login is not configured on the server (missing ADMIN_KEY).',
        code: 'ADMIN_AUTH_UNCONFIGURED',
      });
    }

    const rawKey = req.body?.key ?? req.body?.adminKey;
    if (typeof rawKey !== 'string' || !rawKey.trim() || rawKey.length > 256) {
      return res.status(400).json({
        error: 'Admin key is required.',
        code: 'INVALID_KEY_INPUT',
      });
    }

    if (!constantTimeEqual(rawKey.trim(), config.adminKey)) {
      return res.status(401).json({
        error: 'Invalid admin key.',
        code: 'INVALID_ADMIN_KEY',
      });
    }

    const session = signAdminJwt(
      { ip: extractClientIp(req) },
      jwtSigningKey,
      config.jwtTtlSeconds
    );

    return res.json({
      tokenType: 'Bearer',
      token: session.token,
      expiresIn: session.expiresIn,
      expiresAt: session.expiresAt,
    });
  });

  /**
   * GET /api/admin/session
   * Validates the active admin JWT and returns expiry metadata.
   */
  app.get('/api/admin/session', requireAdminJwt, (req, res) => {
    const expSec = Number(req.adminSession?.exp ?? 0);
    return res.json({
      authenticated: true,
      role: 'admin',
      expiresAt: expSec ? new Date(expSec * 1000).toISOString() : null,
    });
  });

  /**
   * GET /api/logs
   * Returns recorded download audit logs (IP + resource downloaded) from local JSON storage.
   */
  app.get('/api/logs', requireAdminJwt, async (req, res, next) => {
    try {
      const data = await logStore.query({
        limit: req.query.limit,
        offset: req.query.offset,
        ip: typeof req.query.ip === 'string' ? req.query.ip : undefined,
        subjectCode: typeof req.query.code === 'string' ? req.query.code : undefined,
      });

      return res.json(data);
    } catch (err) {
      return next(err);
    }
  });

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    if (err.message?.includes('not allowed by CORS')) {
      return res.status(403).json({ error: err.message });
    }

    const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    const isNetwork = err.cause?.code === 'ECONNREFUSED' || err.cause?.code === 'EHOSTUNREACH' || err.cause?.code === 'ETIMEDOUT';

    if (isTimeout || isNetwork) {
      return res.status(504).json({
        error: 'Unable to reach Thapar intranet qpapers server (172.31.19.78). Ensure the Express server is connected to campus LAN.',
        code: 'UPSTREAM_UNREACHABLE',
      });
    }

    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Internal server error',
      code: 'SERVER_ERROR',
    });
  });

  return { app, config, logStore };
}
