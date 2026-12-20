import { z } from 'zod';

export const DEFAULT_AVATAR_PATH = '/assets/aistudio/cb1938350b130d29c88fd04d273a888f_09398202.jpg';

export const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
export const USERNAME_LOWER_REGEX = /^[a-z0-9_]+$/;
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const LOCAL_ASSET_REGEX = /^\/assets\/[a-zA-Z0-9_\-/.]+$/;

export function isSafeAvatarUrl(url: string): boolean {
  if (url === '') return true;
  if (url.length > 300) return false;
  if (LOCAL_ASSET_REGEX.test(url) && !url.includes('..')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function deriveFallbackUsername(email: string, uid: string): string {
  const local = email.split('@')[0] ?? '';
  const cleaned = local.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18);
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toLowerCase() || '01';
  if (cleaned.length >= 3) {
    return cleaned.slice(0, 24);
  }
  return `user_${suffix}`.slice(0, 24);
}

export const emailSchema = z
  .string()
  .trim()
  .min(3, 'Enter a valid email address.')
  .max(120, 'Email must be 120 characters or fewer.')
  .email('Enter a valid email address.');

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters.')
  .max(24, 'Username must be 24 characters or fewer.')
  .regex(USERNAME_REGEX, 'Use only letters, numbers, and underscores.');

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Full name must be at least 2 characters.')
  .max(64, 'Full name must be 64 characters or fewer.');

export const passwordPolicySchema = z
  .string()
  .min(12, 'Password must be at least 12 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/[A-Z]/, 'Include at least one uppercase letter.')
  .regex(/[a-z]/, 'Include at least one lowercase letter.')
  .regex(/[0-9]/, 'Include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Include at least one symbol (e.g. !, @, #).');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(128, 'Password is too long.'),
  remember: z.boolean(),
});

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    username: usernameSchema,
    email: emailSchema,
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    acceptTerms: z.boolean().refine((value) => value === true, {
      message: 'Please accept the terms to create your account.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const profileUpdateSchema = z.object({
  fullName: fullNameSchema,
  username: usernameSchema,
  bio: z.string().trim().max(240, 'Bio must be 240 characters or fewer.'),
  avatarUrl: z
    .string()
    .trim()
    .max(300, 'Avatar URL must be 300 characters or fewer.')
    .refine(isSafeAvatarUrl, 'Use an https://, http://, or local /assets/ image URL.'),
});

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().max(128, 'Password is too long.').optional(),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const resetPasswordSchema = z
  .object({
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const serverRegisterPayloadSchema = z.object({
  fullName: fullNameSchema,
  username: usernameSchema,
  email: emailSchema,
  idToken: z.string().min(20).max(4096).optional(),
  remember: z.boolean().optional(),
});

export const serverLoginPayloadSchema = z.object({
  idToken: z.string().min(20, 'Valid authentication token is required.').max(4096),
  remember: z.boolean().optional(),
});

export const serverResetPasswordPayloadSchema = z.object({
  token: z.string().min(6, 'Valid recovery token is required.').max(2048),
});

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Empty' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    number: boolean;
    symbol: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    length: password.length >= 12,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return { score: 0, label: 'Empty', checks };
  }

  const passed = Object.values(checks).filter(Boolean).length;
  if (passed <= 2) return { score: 1, label: 'Weak', checks };
  if (passed === 3) return { score: 2, label: 'Fair', checks };
  if (passed === 4) return { score: 3, label: 'Good', checks };
  return { score: 4, label: 'Strong', checks };
}

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
