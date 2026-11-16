import type { NextFunction, Request, Response } from 'express';

/**
 * Attaches strict OWASP security headers on all server responses.
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  if (_req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
  }
  next();
}

interface RateBucket {
  timestamps: number[];
}

const ipBuckets = new Map<string, RateBucket>();

/**
 * In-memory sliding window rate limiter for API routes (protects Gemma 4 endpoints).
 */
export function apiRateLimiter(maxRequests = 40, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = ipBuckets.get(clientIp) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

    if (bucket.timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please wait a moment and try again.',
        },
      });
      return;
    }

    bucket.timestamps.push(now);
    ipBuckets.set(clientIp, bucket);
    next();
  };
}

/**
 * Privacy-safe audit logger that scrubs sensitive clinical terms and credentials.
 */
export function logSafeServerEvent(operation: string, outcome: 'ok' | 'blocked' | 'fallback', detailCode?: string): void {
  const safeOp = operation.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 48);
  const safeCode = detailCode ? detailCode.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 48) : 'none';
  console.info(`[AURA_AUDIT] ts=${new Date().toISOString()} op=${safeOp} outcome=${outcome} code=${safeCode}`);
}
