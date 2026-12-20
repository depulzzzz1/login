import test from 'node:test';
import assert from 'node:assert/strict';
import { createCookieSigner, createRateLimiter, isAllowedCsrfOrigin } from './security';

test('cookie signer signs, verifies, rejects tampering, and enforces expiration', () => {
  const signer = createCookieSigner('test-secret-key-for-unit-tests-only');
  const now = 1_700_000_000_000;
  const token = signer.sign({
    uid: 'user_abc123',
    email: 'kiriya@example.com',
    emailVerified: true,
    provider: 'google.com',
    remember: true,
    exp: now + 60_000,
  });

  const verified = signer.verify(token, now + 10_000);
  assert.equal(verified?.uid, 'user_abc123');
  assert.equal(verified?.emailVerified, true);

  // Tampered payload must fail
  const [, sig] = token.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({
      uid: 'admin_999',
      email: 'kiriya@example.com',
      emailVerified: true,
      provider: 'google.com',
      remember: true,
      exp: now + 60_000,
    }),
    'utf8',
  ).toString('base64url');
  assert.equal(signer.verify(`${forgedPayload}.${sig}`, now + 10_000), null);
  assert.equal(signer.verify(`${token}x`, now + 10_000), null);
  // Expired token must fail
  assert.equal(signer.verify(token, now + 60_001), null);
});

test('rate limiter enforces max requests per window and resets after expiry', () => {
  const limiter = createRateLimiter({ windowMs: 10_000, maxRequests: 2 });
  assert.equal(limiter('ip:1', 1000).allowed, true);
  assert.equal(limiter('ip:1', 2000).allowed, true);

  const blocked = limiter('ip:1', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Different key unaffected
  assert.equal(limiter('ip:2', 3000).allowed, true);
  // Window expired
  assert.equal(limiter('ip:1', 12_000).allowed, true);
});

test('isAllowedCsrfOrigin permits same-origin or custom header and blocks cross-origin requests', () => {
  assert.equal(
    isAllowedCsrfOrigin({
      origin: 'https://example.run.app',
      host: 'localhost:3000',
      forwardedHost: 'example.run.app',
      requestedWith: 'KiriyaAuth',
    }),
    true,
  );
  assert.equal(
    isAllowedCsrfOrigin({
      origin: 'https://evil.attacker.test',
      host: 'localhost:3000',
      forwardedHost: 'example.run.app',
      requestedWith: 'KiriyaAuth',
    }),
    false,
  );
  assert.equal(
    isAllowedCsrfOrigin({
      host: 'localhost:3000',
      requestedWith: 'KiriyaAuth',
    }),
    true,
  );
  assert.equal(
    isAllowedCsrfOrigin({
      host: 'localhost:3000',
    }),
    false,
  );
});
