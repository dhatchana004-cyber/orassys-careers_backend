const crypto = require('crypto');

const ALL_READ_SCOPES = [
  'read:jobs',
  'read:candidates',
  'read:applications',
  'read:dashboard',
];

// In-memory fixed-window rate limiter store (keyed by clientId + IP)
const rateLimitStore = new Map();

/**
 * Parse configured SHA-256 hex hashes from environment variables.
 * Supports primary and previous hashes for zero-downtime key rotation.
 */
const getConfiguredKeyHashes = () => {
  const candidates = [
    process.env.S2S_JOBBUFFER_API_KEY_HASH,
    process.env.S2S_JOBBUFFER_API_KEY_HASH_PREV,
    process.env.S2S_API_KEY_HASH,
    process.env.S2S_API_KEY_HASH_PREV,
  ].filter(Boolean);

  return candidates
    .map((h) => String(h).trim().toLowerCase())
    .filter((h) => /^[a-f0-9]{64}$/.test(h));
};

/**
 * Parse allowed S2S scopes from environment variables.
 */
const getConfiguredScopes = () => {
  const raw = process.env.S2S_JOBBUFFER_SCOPES || process.env.S2S_SCOPES;
  if (!raw) {
    return ALL_READ_SCOPES;
  }
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => ALL_READ_SCOPES.includes(s));
};

/**
 * Extract raw API key from headers only (never query params).
 */
const extractApiKey = (req) => {
  const xApiKey = req.headers['x-api-key'];
  if (typeof xApiKey === 'string' && xApiKey.trim()) {
    return xApiKey.trim();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  return null;
};

/**
 * Enforce read-only HTTP GET method for all S2S routes.
 */
exports.s2sMethodGuard = (req, res, next) => {
  if (req.method !== 'GET') {
    res.set('Allow', 'GET');
    return res.status(405).json({
      success: false,
      message: 'Method Not Allowed. S2S endpoints are strictly read-only (GET only).',
    });
  }
  return next();
};

/**
 * Audit logger for S2S requests. Never logs API keys, Authorization headers, or query params.
 */
exports.s2sAuditLogger = (req, res, next) => {
  const startTime = Date.now();
  res.on('finish', () => {
    const logEntry = {
      event: 'S2S_AUDIT',
      timestamp: new Date().toISOString(),
      clientId: req.s2sClient?.clientId || 'unauthenticated',
      method: req.method,
      path: req.originalUrl ? req.originalUrl.split('?')[0] : req.path,
      statusCode: res.statusCode,
      durationMs: Date.now() - startTime,
      ip: req.ip,
    };
    console.info(JSON.stringify(logEntry));
  });
  return next();
};

/**
 * Fixed-window rate limiter for S2S endpoints.
 */
exports.s2sRateLimiter = (req, res, next) => {
  const windowMs = parseInt(process.env.S2S_RATE_LIMIT_WINDOW_MS, 10) || 60000;
  const maxRequests = parseInt(process.env.S2S_RATE_LIMIT_MAX, 10) || 120;

  const clientKey = `${req.s2sClient?.clientId || 'anon'}:${req.ip || 'unknown'}`;
  const now = Date.now();

  let record = rateLimitStore.get(clientKey);
  if (!record || now >= record.resetAt) {
    record = { count: 0, resetAt: now + windowMs };
  }

  record.count += 1;
  rateLimitStore.set(clientKey, record);

  // Periodic cleanup to prevent unbounded memory growth
  if (rateLimitStore.size > 1000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (now >= v.resetAt) rateLimitStore.delete(k);
    }
  }

  const remaining = Math.max(0, maxRequests - record.count);
  res.set('X-RateLimit-Limit', String(maxRequests));
  res.set('X-RateLimit-Remaining', String(remaining));
  res.set('X-RateLimit-Reset', String(Math.ceil(record.resetAt / 1000)));

  if (record.count > maxRequests) {
    return res.status(429).json({
      success: false,
      message: 'Rate limit exceeded for S2S API.',
    });
  }

  return next();
};

/**
 * Dedicated S2S API-key authentication middleware using SHA-256 + crypto.timingSafeEqual.
 * Does not reuse user/admin JWT auth or protect middleware.
 */
exports.authenticateS2S = (req, res, next) => {
  const configuredHashes = getConfiguredKeyHashes();
  if (configuredHashes.length === 0) {
    return res.status(503).json({
      success: false,
      message: 'S2S authentication is not configured on this server.',
    });
  }

  const rawKey = extractApiKey(req);
  if (!rawKey) {
    return res.status(401).json({
      success: false,
      message: 'Missing S2S API key.',
    });
  }

  const incomingDigest = crypto.createHash('sha256').update(rawKey, 'utf8').digest();

  let matched = false;
  for (const hexHash of configuredHashes) {
    const expectedDigest = Buffer.from(hexHash, 'hex');
    if (
      expectedDigest.length === incomingDigest.length &&
      crypto.timingSafeEqual(incomingDigest, expectedDigest)
    ) {
      matched = true;
    }
  }

  if (!matched) {
    return res.status(401).json({
      success: false,
      message: 'Invalid S2S API key.',
    });
  }

  req.s2sClient = {
    clientId: process.env.S2S_CLIENT_ID || 'jobbuffer',
    scopes: getConfiguredScopes(),
  };

  return next();
};

/**
 * Scope authorization middleware for S2S read-only resources.
 */
exports.requireS2SScope = (requiredScope) => {
  return (req, res, next) => {
    const scopes = req.s2sClient?.scopes || [];
    if (!scopes.includes(requiredScope)) {
      return res.status(403).json({
        success: false,
        message: `Insufficient S2S scope. Required: ${requiredScope}`,
      });
    }
    return next();
  };
};
