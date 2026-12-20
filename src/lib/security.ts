import crypto from 'node:crypto';

export interface SessionCookiePayload {
  uid: string;
  email: string;
  emailVerified: boolean;
  provider: string;
  remember: boolean;
  exp: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const SESSION_COOKIE_NAME = 'kiriya_session';

export function getSessionCookieName(): string {
  return SESSION_COOKIE_NAME;
}

export function createCookieSigner(secret: string) {
  const key = secret;

  function sign(payload: SessionCookiePayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', key).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  function verify(token: string | undefined, nowMs: number = Date.now()): SessionCookiePayload | null {
    if (!token || typeof token !== 'string') return null;
    const dot = token.indexOf('.');
    if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
    const encoded = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!encoded || !sig) return null;

    const expected = crypto.createHmac('sha256', key).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SessionCookiePayload>;
      if (
        typeof parsed.uid !== 'string' ||
        parsed.uid.length < 1 ||
        typeof parsed.email !== 'string' ||
        typeof parsed.emailVerified !== 'boolean' ||
        typeof parsed.provider !== 'string' ||
        typeof parsed.remember !== 'boolean' ||
        typeof parsed.exp !== 'number'
      ) {
        return null;
      }
      if (parsed.exp <= nowMs) {
        return null;
      }
      return parsed as SessionCookiePayload;
    } catch {
      return null;
    }
  }

  return { sign, verify };
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number; maxEntries?: number }) {
  const { windowMs, maxRequests, maxEntries = 5000 } = options;
  const buckets = new Map<string, number[]>();

  return function check(key: string, nowMs: number = Date.now()): RateLimitResult {
    const cutoff = nowMs - windowMs;
    const current = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (current.length >= maxRequests) {
      const oldest = current[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
      buckets.set(key, current);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    current.push(nowMs);
    if (buckets.size >= maxEntries && !buckets.has(key)) {
      const firstKey = buckets.keys().next().value;
      if (firstKey) buckets.delete(firstKey);
    }
    buckets.set(key, current);
    return { allowed: true, remaining: Math.max(0, maxRequests - current.length), retryAfterSeconds: 0 };
  };
}

export function isAllowedCsrfOrigin(params: {
  origin?: string;
  host?: string;
  forwardedHost?: string;
  requestedWith?: string;
}): boolean {
  if (params.requestedWith === 'XMLHttpRequest' || params.requestedWith === 'KiriyaAuth') {
    if (!params.origin) return true;
  }
  if (!params.origin) {
    return params.requestedWith === 'XMLHttpRequest' || params.requestedWith === 'KiriyaAuth';
  }
  try {
    const originHost = new URL(params.origin).host.toLowerCase();
    const expectedHosts = [params.forwardedHost, params.host]
      .filter((h): h is string => typeof h === 'string' && h.length > 0)
      .flatMap((h) => h.split(',').map((part) => part.trim().toLowerCase()));
    return expectedHosts.includes(originHost);
  } catch {
    return false;
  }
}

export function formatSessionCookieHeader(value: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function formatClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}
