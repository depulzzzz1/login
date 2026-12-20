// server.ts
import "dotenv/config";
import crypto2 from "node:crypto";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "circular-service-kj1d7",
  appId: "1:286538321931:web:e7db5c7a089d367cb5770e",
  apiKey: "AIzaSyD6zMjwyl6T84ihbp0jbEvKwaOc1RyeBGs",
  authDomain: "circular-service-kj1d7.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-b5e9632e-4fe7-41dc-be84-983057bac76c",
  storageBucket: "circular-service-kj1d7.firebasestorage.app",
  messagingSenderId: "286538321931",
  measurementId: "",
  oAuthClientId: "286538321931-5ba2j4ehkdpdjtqnpogqraaffj1tck1o.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/security.ts
import crypto from "node:crypto";
var SESSION_COOKIE_NAME = "kiriya_session";
function getSessionCookieName() {
  return SESSION_COOKIE_NAME;
}
function createCookieSigner(secret) {
  const key = secret;
  function sign(payload) {
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto.createHmac("sha256", key).update(encoded).digest("base64url");
    return `${encoded}.${sig}`;
  }
  function verify(token, nowMs = Date.now()) {
    if (!token || typeof token !== "string") return null;
    const dot = token.indexOf(".");
    if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
    const encoded = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac("sha256", key).update(encoded).digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
      if (typeof parsed.uid !== "string" || parsed.uid.length < 1 || typeof parsed.email !== "string" || typeof parsed.emailVerified !== "boolean" || typeof parsed.provider !== "string" || typeof parsed.remember !== "boolean" || typeof parsed.exp !== "number") {
        return null;
      }
      if (parsed.exp <= nowMs) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }
  return { sign, verify };
}
function createRateLimiter(options) {
  const { windowMs, maxRequests, maxEntries = 5e3 } = options;
  const buckets = /* @__PURE__ */ new Map();
  return function check(key, nowMs = Date.now()) {
    const cutoff = nowMs - windowMs;
    const current = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (current.length >= maxRequests) {
      const oldest = current[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1e3));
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
function isAllowedCsrfOrigin(params) {
  if (params.requestedWith === "XMLHttpRequest" || params.requestedWith === "KiriyaAuth") {
    if (!params.origin) return true;
  }
  if (!params.origin) {
    return params.requestedWith === "XMLHttpRequest" || params.requestedWith === "KiriyaAuth";
  }
  try {
    const originHost = new URL(params.origin).host.toLowerCase();
    const expectedHosts = [params.forwardedHost, params.host].filter((h) => typeof h === "string" && h.length > 0).flatMap((h) => h.split(",").map((part) => part.trim().toLowerCase()));
    return expectedHosts.includes(originHost);
  } catch {
    return false;
  }
}
function formatSessionCookieHeader(value, maxAgeSeconds) {
  return `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
}
function formatClearSessionCookieHeader() {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

// src/lib/validation.ts
import { z } from "zod";
var USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
var LOCAL_ASSET_REGEX = /^\/assets\/[a-zA-Z0-9_\-/.]+$/;
function isSafeAvatarUrl(url) {
  if (url === "") return true;
  if (url.length > 300) return false;
  if (LOCAL_ASSET_REGEX.test(url) && !url.includes("..")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function normalizeUsername(input) {
  return input.trim().toLowerCase();
}
var emailSchema = z.string().trim().min(3, "Enter a valid email address.").max(120, "Email must be 120 characters or fewer.").email("Enter a valid email address.");
var usernameSchema = z.string().trim().min(3, "Username must be at least 3 characters.").max(24, "Username must be 24 characters or fewer.").regex(USERNAME_REGEX, "Use only letters, numbers, and underscores.");
var fullNameSchema = z.string().trim().min(2, "Full name must be at least 2 characters.").max(64, "Full name must be 64 characters or fewer.");
var passwordPolicySchema = z.string().min(12, "Password must be at least 12 characters.").max(128, "Password must be 128 characters or fewer.").regex(/[A-Z]/, "Include at least one uppercase letter.").regex(/[a-z]/, "Include at least one lowercase letter.").regex(/[0-9]/, "Include at least one number.").regex(/[^A-Za-z0-9]/, "Include at least one symbol (e.g. !, @, #).");
var loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(128, "Password is too long."),
  remember: z.boolean()
});
var registerSchema = z.object({
  fullName: fullNameSchema,
  username: usernameSchema,
  email: emailSchema,
  password: passwordPolicySchema,
  confirmPassword: z.string().min(1, "Confirm your password."),
  acceptTerms: z.boolean().refine((value) => value === true, {
    message: "Please accept the terms to create your account."
  })
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"]
});
var forgotPasswordSchema = z.object({
  email: emailSchema
});
var profileUpdateSchema = z.object({
  fullName: fullNameSchema,
  username: usernameSchema,
  bio: z.string().trim().max(240, "Bio must be 240 characters or fewer."),
  avatarUrl: z.string().trim().max(300, "Avatar URL must be 300 characters or fewer.").refine(isSafeAvatarUrl, "Use an https://, http://, or local /assets/ image URL.")
});
var passwordChangeSchema = z.object({
  currentPassword: z.string().max(128, "Password is too long.").optional(),
  newPassword: passwordPolicySchema,
  confirmPassword: z.string().min(1, "Confirm your new password.")
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"]
});
var resetPasswordSchema = z.object({
  newPassword: passwordPolicySchema,
  confirmPassword: z.string().min(1, "Confirm your new password.")
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"]
});
var serverRegisterPayloadSchema = z.object({
  fullName: fullNameSchema,
  username: usernameSchema,
  email: emailSchema,
  idToken: z.string().min(20).max(4096).optional(),
  remember: z.boolean().optional()
});
var serverLoginPayloadSchema = z.object({
  idToken: z.string().min(20, "Valid authentication token is required.").max(4096),
  remember: z.boolean().optional()
});
var serverResetPasswordPayloadSchema = z.object({
  token: z.string().min(6, "Valid recovery token is required.").max(2048)
});

// server.ts
var PORT = Number(process.env.PORT || 3e3);
var isProd = process.env.NODE_ENV === "production";
var adminApp = getApps().length ? getApps()[0] : initializeApp({ projectId: firebase_applet_config_default.projectId });
var adminAuth = getAuth(adminApp);
var SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto2.randomBytes(32).toString("hex");
var cookieSigner = createCookieSigner(SESSION_SECRET);
var authLimiter = createRateLimiter({ windowMs: 6e4, maxRequests: 25 });
var resetLimiter = createRateLimiter({ windowMs: 6e4, maxRequests: 8 });
var profileLimiter = createRateLimiter({ windowMs: 6e4, maxRequests: 40 });
function getClientKey(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}
function setSecurityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
}
function enforceCsrf(req, res, next) {
  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
  const hostHeader = typeof req.headers.host === "string" ? req.headers.host : void 0;
  const forwardedHost = typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"] : void 0;
  const requestedWith = typeof req.headers["x-requested-with"] === "string" ? req.headers["x-requested-with"] : void 0;
  if (!isAllowedCsrfOrigin({ origin: originHeader, host: hostHeader, forwardedHost, requestedWith })) {
    res.status(403).json({
      error: "Request origin check failed.",
      code: "CSRF_REJECTED"
    });
    return;
  }
  next();
}
function applyRateLimit(limiter, scope) {
  return (req, res, next) => {
    const result = limiter(`${scope}:${getClientKey(req)}`);
    res.setHeader("X-RateLimit-Remaining", String(result.remaining));
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      res.status(429).json({
        error: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
        code: "RATE_LIMITED"
      });
      return;
    }
    next();
  };
}
async function resolveSessionUser(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken.length > 20) {
      try {
        const decoded = await adminAuth.verifyIdToken(bearerToken);
        if (decoded.uid) {
          return {
            uid: decoded.uid,
            email: decoded.email || "",
            emailVerified: Boolean(decoded.email_verified),
            provider: decoded.firebase?.sign_in_provider || "password",
            remember: true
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
    remember: payload.remember
  };
}
function issueSessionCookie(res, user) {
  const maxAgeSeconds = user.remember ? 60 * 60 * 24 * 7 : 60 * 60 * 4;
  const payload = {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    provider: user.provider,
    remember: user.remember,
    exp: Date.now() + maxAgeSeconds * 1e3
  };
  const signed = cookieSigner.sign(payload);
  res.setHeader("Set-Cookie", formatSessionCookieHeader(signed, maxAgeSeconds));
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(setSecurityHeaders);
  app.use(cookieParser());
  app.use(express.json({ limit: "16kb" }));
  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok", service: "kiriya-auth" });
  });
  app.get("/api/character-model", async (_req, res) => {
    const fs = await import("node:fs");
    const modelsDir = path.resolve(process.cwd(), "public", "assets", "models");
    try {
      if (!fs.existsSync(modelsDir)) {
        res.status(200).json({ available: false, url: null, filename: null });
        return;
      }
      const files = fs.readdirSync(modelsDir).filter((f) => /\.(glb|gltf)$/i.test(f) && !f.startsWith("."));
      if (files.length === 0) {
        res.status(200).json({ available: false, url: null, filename: null });
        return;
      }
      const preferred = files.find((f) => /frosty_gaze/i.test(f)) || files.find((f) => /kiriya/i.test(f)) || files[0];
      res.status(200).json({
        available: true,
        url: `/assets/models/${encodeURIComponent(preferred)}`,
        filename: preferred
      });
    } catch {
      res.status(200).json({ available: false, url: null, filename: null });
    }
  });
  app.post("/api/auth/register", enforceCsrf, applyRateLimit(authLimiter, "register"), async (req, res) => {
    const parsed = serverRegisterPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: "Validation failed.",
        code: "VALIDATION_ERROR",
        details: parsed.error.flatten().fieldErrors
      });
      return;
    }
    const { fullName, username, email, idToken, remember = true } = parsed.data;
    const normalized = normalizeUsername(username);
    if (!idToken) {
      res.status(200).json({
        valid: true,
        sanitized: { fullName, username, usernameLower: normalized, email }
      });
      return;
    }
    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      const user = {
        uid: decoded.uid,
        email: decoded.email || email,
        emailVerified: Boolean(decoded.email_verified),
        provider: decoded.firebase?.sign_in_provider || "password",
        remember
      };
      issueSessionCookie(res, user);
      res.status(201).json({
        authenticated: true,
        user,
        sanitized: { fullName, username, usernameLower: normalized }
      });
    } catch {
      res.status(401).json({
        error: "Could not verify authentication token.",
        code: "INVALID_TOKEN"
      });
    }
  });
  app.post("/api/auth/login", enforceCsrf, applyRateLimit(authLimiter, "login"), async (req, res) => {
    const parsed = serverLoginPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Valid authentication token is required.",
        code: "INVALID_PAYLOAD",
        details: parsed.error.flatten().fieldErrors
      });
      return;
    }
    try {
      const decoded = await adminAuth.verifyIdToken(parsed.data.idToken);
      const user = {
        uid: decoded.uid,
        email: decoded.email || "",
        emailVerified: Boolean(decoded.email_verified),
        provider: decoded.firebase?.sign_in_provider || "password",
        remember: parsed.data.remember ?? true
      };
      issueSessionCookie(res, user);
      res.status(200).json({
        authenticated: true,
        user
      });
    } catch {
      res.status(401).json({
        error: "Authentication session could not be verified.",
        code: "INVALID_CREDENTIALS"
      });
    }
  });
  app.post("/api/auth/logout", enforceCsrf, (_req, res) => {
    res.setHeader("Set-Cookie", formatClearSessionCookieHeader());
    res.status(200).json({ authenticated: false, loggedOut: true });
  });
  app.post("/api/auth/forgot-password", enforceCsrf, applyRateLimit(resetLimiter, "forgot"), (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: "Enter a valid email address.",
        code: "VALIDATION_ERROR",
        details: parsed.error.flatten().fieldErrors
      });
      return;
    }
    res.status(200).json({
      sent: true,
      message: "If an account matches that email, a password reset link has been sent."
    });
  });
  app.post("/api/auth/reset-password", enforceCsrf, applyRateLimit(resetLimiter, "reset"), (req, res) => {
    const parsed = serverResetPasswordPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: "Recovery link is invalid or expired.",
        code: "INVALID_RECOVERY_TOKEN"
      });
      return;
    }
    res.setHeader("Set-Cookie", formatClearSessionCookieHeader());
    res.status(200).json({
      valid: true,
      sessionsCleared: true,
      message: "Recovery verified. Active session cookie cleared."
    });
  });
  app.get("/api/auth/session", async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ authenticated: false, user: null });
      return;
    }
    res.status(200).json({ authenticated: true, user });
  });
  app.get("/api/auth/me", async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ authenticated: false, error: "Authentication required.", code: "UNAUTHORIZED" });
      return;
    }
    res.status(200).json({
      authenticated: true,
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        provider: user.provider,
        role: "user"
      }
    });
  });
  app.get("/api/profile", applyRateLimit(profileLimiter, "profile-get"), async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required.", code: "UNAUTHORIZED" });
      return;
    }
    res.status(200).json({
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      provider: user.provider,
      role: "user"
    });
  });
  const handleProfilePatch = async (req, res) => {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({ error: "Authentication required.", code: "UNAUTHORIZED" });
      return;
    }
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: "Profile details failed validation.",
        code: "VALIDATION_ERROR",
        details: parsed.error.flatten().fieldErrors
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
        avatarUrl
      }
    });
  };
  app.patch("/api/profile", enforceCsrf, applyRateLimit(profileLimiter, "profile-patch"), handleProfilePatch);
  app.patch("/api/user/profile", enforceCsrf, applyRateLimit(profileLimiter, "profile-patch"), handleProfilePatch);
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && "status" in err && err.status === 400) {
      res.status(400).json({ error: "Malformed JSON request body.", code: "BAD_JSON" });
      return;
    }
    next(err);
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found.", code: "NOT_FOUND" });
  });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Kiriya Auth server listening on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
