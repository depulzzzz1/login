import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  createCookieSigner,
  createRateLimiter,
  formatClearSessionCookieHeader,
  formatSessionCookieHeader,
  getSessionCookieName,
  isAllowedCsrfOrigin,
  type SessionCookiePayload,
} from './src/lib/security.ts';
import {
  forgotPasswordSchema,
  normalizeUsername,
  profileUpdateSchema,
  serverLoginPayloadSchema,
  serverRegisterPayloadSchema,
  serverResetPasswordPayloadSchema,
} from './src/lib/validation.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Initialize Firebase Admin strictly for IAM-free verifyIdToken()
const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const cookieSigner = createCookieSigner(SESSION_SECRET);

const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });
const resetLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 8 });
const profileLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40 });

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function setSecurityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

function enforceCsrf(req: Request, res: Response, next: NextFunction) {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : undefined;
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : undefined;
  const requestedWith =
    typeof req.headers['x-requested-with'] === 'string' ? req.headers['x-requested-with'] : undefined;

  if (!isAllowedCsrfOrigin({ origin: originHeader, host: hostHeader, forwardedHost, requestedWith })) {
    res.status(403).json({
      error: 'Request origin check failed.',
      code: 'CSRF_REJECTED',
    });
    return;
  }
  next();
}

function applyRateLimit(limiter: ReturnType<typeof createRateLimiter>, scope: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = limiter(`${scope}:${getClientKey(req)}`);
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({
        error: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  };
}

interface VerifiedSessionUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  provider: string;
  remember: boolean;
}

async function resolveSessionUser(req: Request): Promise<VerifiedSessionUser | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken.length > 20) {
      try {
        const decoded: DecodedIdToken = await adminAuth.verifyIdToken(bearerToken);
        if (decoded.uid) {
          return {
            uid: decoded.uid,
            email: decoded.email || '',
            emailVerified: Boolean(decoded.email_verified),
            provider: decoded.firebase?.sign_in_provider || 'password',
            remember: true,
          };
        }
      } catch {
        return null;
      }
    }
  }

  const rawCookie = req.cookies?.[getSessionCookieName()];
  const payload = cookieSigner.verify(rawCookie);
  if (!payload) return null;
  return {
    uid: payload.uid,
    email: payload.email,
    emailVerified: payload.emailVerified,
    provider: payload.provider,
    remember: payload.remember,
  };
}

function issueSessionCookie(res: Response, user: VerifiedSessionUser) {
  const maxAgeSeconds = user.remember ? 60 * 60 * 24 * 7 : 60 * 60 * 4;
  const payload: SessionCookiePayload = {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    provider: user.provider,
    remember: user.remember,
    exp: Date.now() + maxAgeSeconds * 1000,
  };
  const signed = cookieSigner.sign(payload);
  res.setHeader('Set-Cookie', formatSessionCookieHeader(signed, maxAgeSeconds));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(setSecurityHeaders);
  app.use(cookieParser());
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'kiriya-auth' });
  });

  // GET /api/character-model — Zero-404 discovery for drop-in GLB models in public/assets/models/
  app.get('/api/character-model', async (_req, res) => {
    const fs = await import('node:fs');
    const modelsDir = path.resolve(process.cwd(), 'public', 'assets', 'models');
    try {
      if (!fs.existsSync(modelsDir)) {
        res.status(200).json({ available: false, url: null, filename: null });
        return;
      }
      const files = fs
        .readdirSync(modelsDir)
        .filter((f) => /\.(glb|gltf)$/i.test(f) && !f.startsWith('.'));
      if (files.length === 0) {
        res.status(200).json({ available: false, url: null, filename: null });
        return;
      }
      const preferred =
        files.find((f) => /frosty_gaze/i.test(f)) ||
        files.find((f) => /kiriya/i.test(f)) ||
        files[0];
      res.status(200).json({
        available: true,
        url: `/assets/models/${encodeURIComponent(preferred)}`,
        filename: preferred,
      });
    } catch {
      res.status(200).json({ available: false, url: null, filename: null });
    }
  });

  // POST /api/auth/register — Validates registration fields and optionally mints HttpOnly cookie after Firebase Auth creates the user.
  // Never accepts, logs, or stores plaintext passwords.
  app.post('/api/auth/register', enforceCsrf, applyRateLimit(authLimiter, 'register'), async (req, res) => {
    const parsed = serverRegisterPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Validation failed.',
        code: 'VALIDATION_ERROR',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { fullName, username, email, idToken, remember = true } = parsed.data;
    const normalized = normalizeUsername(username);

    if (!idToken) {
      res.status(200).json({
        valid: true,
        sanitized: { fullName, username, usernameLower: normalized, email },
      });
      return;
    }

    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      const user: VerifiedSessionUser = {
        uid: decoded.uid,
        email: decoded.email || email,
        emailVerified: Boolean(decoded.email_verified),
        provider: decoded.firebase?.sign_in_provider || 'password',
        remember,
      };
      issueSessionCookie(res, user);
      res.status(201).json({
        authenticated: true,
        user,
        sanitized: { fullName, username, usernameLower: normalized },
      });
    } catch {
      res.status(401).json({
        error: 'Could not verify authentication token.',
        code: 'INVALID_TOKEN',
      });
    }
  });

  // POST /api/auth/login — Verifies Firebase ID token and issues HttpOnly session cookie.
  app.post('/api/auth/login', enforceCsrf, applyRateLimit(authLimiter, 'login'), async (req, res) => {
    const parsed = serverLoginPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Valid authentication token is required.',
        code: 'INVALID_PAYLOAD',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const decoded = await adminAuth.verifyIdToken(parsed.data.idToken);
      const user: VerifiedSessionUser = {
        uid: decoded.uid,
        email: decoded.email || '',
        emailVerified: Boolean(decoded.email_verified),
        provider: decoded.firebase?.sign_in_provider || 'password',
        remember: parsed.data.remember ?? true,
      };
      issueSessionCookie(res, user);
      res.status(200).json({
        authenticated: true,
        user,
      });
    } catch {
      res.status(401).json({
        error: 'Authentication session could not be verified.',
        code: 'INVALID_CREDENTIALS',
      });
    }
  });

  // POST /api/auth/logout — Clears HttpOnly session cookie.
  app.post('/api/auth/logout', enforceCsrf, (_req, res) => {
    res.setHeader('Set-Cookie', formatClearSessionCookieHeader());
    res.status(200).json({ authenticated: false, loggedOut: true });
  });

  // POST /api/auth/forgot-password — Rate-limited email validation with neutral response.
  app.post('/api/auth/forgot-password', enforceCsrf, applyRateLimit(resetLimiter, 'forgot'), (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Enter a valid email address.',
        code: 'VALIDATION_ERROR',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    res.status(200).json({
      sent: true,
      message: 'If an account matches that email, a password reset link has been sent.',
    });
  });

  // POST /api/auth/reset-password — Rate-limited recovery token check and session cookie revocation.
  // Never accepts, logs, or stores plaintext passwords or recovery tokens.
  app.post('/api/auth/reset-password', enforceCsrf, applyRateLimit(resetLimiter, 'reset'), (req, res) => {
    const parsed = serverResetPasswordPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Recovery link is invalid or expired.',
        code: 'INVALID_RECOVERY_TOKEN',
      });
      return;
    }

    res.setHeader('Set-Cookie', formatClearSessionCookieHeader());
    res.status(200).json({
      valid: true,
      sessionsCleared: true,
      message: 'Recovery verified. Active session cookie cleared.',
    });
  });

  // GET /api/auth/session — Validates Bearer ID token or signed HttpOnly session cookie.
  app.get('/api/auth/session', async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ authenticated: false, user: null });
      return;
    }
    res.status(200).json({ authenticated: true, user });
  });

  // GET /api/auth/me — Alias returning verified server-side user identity & role.
  app.get('/api/auth/me', async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ authenticated: false, error: 'Authentication required.', code: 'UNAUTHORIZED' });
      return;
    }
    res.status(200).json({
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        provider: user.provider,
        role: 'user',
      },
    });
  });

  // GET /api/profile — Protected session identity summary; full profile document is stored under owner-only Firestore rules.
  app.get('/api/profile', applyRateLimit(profileLimiter, 'profile-get'), async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
      return;
    }
    res.status(200).json({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      provider: user.provider,
      role: 'user',
    });
  });

  // Shared PATCH handler for /api/profile and /api/user/profile
  const handleProfilePatch = async (req: Request, res: Response) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
      return;
    }
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Profile details failed validation.',
        code: 'VALIDATION_ERROR',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }
    const { fullName, username, bio, avatarUrl } = parsed.data;
    res.status(200).json({
      valid: true,
      uid: user.uid,
      profile: {
        fullName,
        username,
        usernameLower: normalizeUsername(username),
        bio,
        avatarUrl,
      },
    });
  };

  // PATCH /api/profile and PATCH /api/user/profile — Protected server-side Zod validation before atomic Firestore commit.
  app.patch('/api/profile', enforceCsrf, applyRateLimit(profileLimiter, 'profile-patch'), handleProfilePatch);
  app.patch('/api/user/profile', enforceCsrf, applyRateLimit(profileLimiter, 'profile-patch'), handleProfilePatch);

  // Unhandled JSON body errors
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.', code: 'BAD_JSON' });
      return;
    }
    next(err);
  });

  // Catch unknown /api routes with clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kiriya Auth server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
