import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_AVATAR_PATH,
  deriveFallbackUsername,
  evaluatePasswordStrength,
  isSafeAvatarUrl,
  normalizeUsername,
  profileUpdateSchema,
  registerSchema,
} from './validation';

test('evaluatePasswordStrength scores weak and strong passwords accurately', () => {
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('abc').label, 'Weak');
  assert.equal(evaluatePasswordStrength('Abcdefghijk1').label, 'Good');
  assert.equal(evaluatePasswordStrength('Kiriya!2026Auth').label, 'Strong');
});

test('isSafeAvatarUrl allows https, http, and local asset paths while blocking unsafe schemes', () => {
  assert.equal(isSafeAvatarUrl(DEFAULT_AVATAR_PATH), true);
  assert.equal(isSafeAvatarUrl('https://example.com/avatar.png'), true);
  assert.equal(isSafeAvatarUrl(''), true);
  assert.equal(isSafeAvatarUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAvatarUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeAvatarUrl('/assets/../secret'), false);
});

test('normalizeUsername and deriveFallbackUsername produce valid handles', () => {
  assert.equal(normalizeUsername('  Kiriya_Ren '), 'kiriya_ren');
  assert.equal(deriveFallbackUsername('a@b.com', 'XYZ12345'), 'user_xyz12');
  assert.equal(deriveFallbackUsername('sora.hikari@example.com', 'abc'), 'sorahikari');
});

test('registerSchema enforces matching passwords, 12+ char policy strength, and terms acceptance', () => {
  const valid = registerSchema.safeParse({
    fullName: 'Kiriya Ren',
    username: 'kiriya_ren',
    email: 'kiriya@example.com',
    password: 'Password123!A',
    confirmPassword: 'Password123!A',
    acceptTerms: true,
  });
  assert.equal(valid.success, true);

  const tooShort = registerSchema.safeParse({
    fullName: 'Kiriya Ren',
    username: 'kiriya_ren',
    email: 'kiriya@example.com',
    password: 'Password1!',
    confirmPassword: 'Password1!',
    acceptTerms: true,
  });
  assert.equal(tooShort.success, false);

  const mismatch = registerSchema.safeParse({
    fullName: 'Kiriya Ren',
    username: 'kiriya_ren',
    email: 'kiriya@example.com',
    password: 'Password123!A',
    confirmPassword: 'Password999!B',
    acceptTerms: true,
  });
  assert.equal(mismatch.success, false);

  const noTerms = registerSchema.safeParse({
    fullName: 'Kiriya Ren',
    username: 'kiriya_ren',
    email: 'kiriya@example.com',
    password: 'Password123!A',
    confirmPassword: 'Password123!A',
    acceptTerms: false,
  });
  assert.equal(noTerms.success, false);
});

test('profileUpdateSchema rejects unsafe avatar URLs and oversized bios', () => {
  const badUrl = profileUpdateSchema.safeParse({
    fullName: 'Kiriya Ren',
    username: 'kiriya_ren',
    bio: 'Hello world',
    avatarUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.success, false);

  const badBio = profileUpdateSchema.safeParse({
    fullName: 'Kiriya Ren',
    username: 'kiriya_ren',
    bio: 'a'.repeat(241),
    avatarUrl: DEFAULT_AVATAR_PATH,
  });
  assert.equal(badBio.success, false);
});

test('firestore.rules enforces deny-by-default, owner-only PII, immutable role, and atomic username deletion', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /allow read, write: if false;/);
  assert.match(rules, /match \/users\/\{uid\}/);
  assert.match(rules, /isValidUserDoc\(incoming\(\)\)/);
  assert.match(rules, /incoming\(\)\.role == 'user'/);
  assert.match(rules, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rules, /hasOnly\(\[\s*'username', 'displayName', 'photoURL', 'updatedAt'\s*\]\)/);
  assert.match(rules, /match \/profiles\/\{uid\}/);
  assert.match(rules, /allow list: if false;/);
  assert.match(rules, /isValidUserProfile\(incoming\(\)\)/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/profiles\/\$\(request\.auth\.uid\)\)\.data\.usernameLower != usernameLower/);
});
