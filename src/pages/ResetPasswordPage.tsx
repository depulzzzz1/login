import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Eye, EyeOff, Loader2, ShieldAlert } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import type { CharacterMood } from '../components/three/types';
import { useAuth } from '../context/AuthContext';
import {
  evaluatePasswordStrength,
  resetPasswordSchema,
  type ResetPasswordInput,
} from '../lib/validation';

interface ResetPasswordPageProps {
  oobCode: string | null;
  onNavigate: (path: string) => void;
}

export function ResetPasswordPage({ oobCode, onNavigate }: ResetPasswordPageProps) {
  const { verifyResetToken, confirmResetPassword } = useAuth();
  const [tokenState, setTokenState] = useState<'checking' | 'valid' | 'invalid'>(
    oobCode ? 'checking' : 'invalid',
  );
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(
    oobCode ? null : 'Open the reset link sent to your email to set a new password.',
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (!oobCode) {
      setTokenState('invalid');
      return;
    }
    let active = true;
    setTokenState('checking');
    verifyResetToken(oobCode).then((result) => {
      if (!active) return;
      if (result.ok) {
        setVerifiedEmail(result.email ?? null);
        setTokenState('valid');
      } else {
        setTokenError(result.error || 'This reset link is invalid or has expired.');
        setTokenState('invalid');
      }
    });
    return () => {
      active = false;
    };
  }, [oobCode, verifyResetToken]);

  const newPw = watch('newPassword') || '';
  const strength = evaluatePasswordStrength(newPw);

  const mood: CharacterMood = succeeded
    ? 'success'
    : tokenState === 'invalid' || submitError
      ? 'error'
      : tokenState === 'checking' || isSubmitting
        ? 'loading'
        : showPassword
          ? 'peek'
          : 'password';

  const onSubmit = async (values: ResetPasswordInput) => {
    if (!oobCode) return;
    setSubmitError(null);
    const result = await confirmResetPassword(oobCode, values.newPassword);
    if (!result.ok) {
      setSubmitError(result.error || 'Could not update your password. Please request a new link.');
      setShakeKey((k) => k + 1);
      return;
    }
    setSucceeded(true);
    window.setTimeout(() => onNavigate('/login'), 1800);
  };

  return (
    <AuthShell
      mood={mood}
      lookX={0.3}
      lookY={0.18}
      title="Set a new password"
      subtitle={
        verifiedEmail
          ? `Create a strong 12+ character password for ${verifiedEmail}.`
          : 'Use the secure recovery link from your email to reset your password.'
      }
      activeRoute="reset-password"
      onNavigate={onNavigate}
      shakeKey={shakeKey}
    >
      {tokenState === 'checking' ? (
        <div className="py-8 flex flex-col items-center gap-3 text-sm text-[#665F80]">
          <Loader2 className="h-6 w-6 animate-spin text-[#6B52CC]" aria-hidden="true" />
          <span>Checking your recovery link...</span>
        </div>
      ) : succeeded ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#CFC3F3] bg-[#F4F0FC] p-5 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#6B52CC] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#231F36]">Password updated</p>
              <p className="text-sm text-[#665F80]">
                Your existing session cookie has been cleared. Redirecting to sign in...
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="w-full min-h-[46px] rounded-xl bg-[#6B52CC] text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors cursor-pointer"
          >
            Go to sign in
          </button>
        </div>
      ) : tokenState === 'invalid' ? (
        <div className="space-y-5">
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/90 p-5 flex items-start gap-3"
          >
            <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-rose-900">Recovery link unavailable</p>
              <p className="text-sm text-rose-800">{tokenError}</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="flex-1 min-h-[46px] rounded-xl bg-[#6B52CC] px-5 text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors cursor-pointer"
            >
              Request new link
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white px-5 text-sm font-semibold text-[#3C2F6B] hover:bg-[#F7F4FD] transition-colors cursor-pointer"
            >
              Back to sign in
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {submitError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {submitError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="reset-new-pw" className="block text-sm font-medium text-[#2E2747]">
              New password
            </label>
            <div className="relative">
              <input
                id="reset-new-pw"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="At least 12 characters"
                {...register('newPassword')}
                className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white/90 pl-4 pr-11 py-2.5 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#665F80] hover:bg-[#F1ECFA] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {newPw.length > 0 && (
              <p className="text-xs text-[#665F80]">
                Strength: <span className="font-semibold text-[#3B325E]">{strength.label}</span>
                {' · '}12+ chars, upper, lower, number, symbol
              </p>
            )}
            {errors.newPassword && (
              <p className="text-xs font-medium text-rose-700">{errors.newPassword.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reset-confirm-pw" className="block text-sm font-medium text-[#2E2747]">
              Confirm new password
            </label>
            <input
              id="reset-confirm-pw"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              {...register('confirmPassword')}
              className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-2.5 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
            />
            {errors.confirmPassword && (
              <p className="text-xs font-medium text-rose-700">{errors.confirmPassword.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B52CC] px-6 text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors disabled:opacity-65 cursor-pointer"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Update password</span>
          </button>
        </form>
      )}
    </AuthShell>
  );
}
