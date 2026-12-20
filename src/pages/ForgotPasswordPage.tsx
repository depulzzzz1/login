import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import type { CharacterMood } from '../components/three/types';
import { useAuth } from '../context/AuthContext';
import { forgotPasswordSchema, type ForgotPasswordInput } from '../lib/validation';

interface ForgotPasswordPageProps {
  onNavigate: (path: string) => void;
}

export function ForgotPasswordPage({ onNavigate }: ForgotPasswordPageProps) {
  const { requestPasswordReset } = useAuth();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [authMood, setAuthMood] = useState<'none' | 'loading' | 'error' | 'success'>('none');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const mood: CharacterMood =
    authMood === 'loading'
      ? 'loading'
      : authMood === 'success'
        ? 'success'
        : authMood === 'error'
          ? 'error'
          : focused
            ? 'watching'
            : 'idle';

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError(null);
    setAuthMood('loading');
    const result = await requestPasswordReset(values.email);
    if (!result.ok) {
      setServerError(result.error || 'Could not send reset link. Please try again.');
      setAuthMood('error');
      setShakeKey((k) => k + 1);
      return;
    }
    setSubmittedEmail(values.email.trim());
    setAuthMood('success');
  };

  const onInvalid = () => {
    setAuthMood('error');
    setShakeKey((k) => k + 1);
  };

  return (
    <AuthShell
      mood={mood}
      lookX={focused ? 0.55 : 0}
      lookY={focused ? -0.1 : 0}
      mascotCaption={submittedEmail ? 'Reset instructions are on the way.' : undefined}
      title={submittedEmail ? 'Check your inbox' : 'Reset your password'}
      subtitle={
        submittedEmail
          ? 'We sent a secure password reset link if an account exists for that email.'
          : 'Enter the email address on your account and we will send a reset link.'
      }
      activeRoute="forgot-password"
      onNavigate={onNavigate}
      shakeKey={shakeKey}
    >
      {submittedEmail ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#D8CDF4] bg-[#F4F0FC] p-5 flex items-start gap-3.5">
            <CheckCircle2 className="h-5 w-5 text-[#6B52CC] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-sm text-[#2E2747]">
              <p className="font-medium">Reset link requested for {submittedEmail}</p>
              <p className="text-[#665F80] leading-relaxed">
                Open the link in your email to choose a new password. Remember to check your spam folder if it does not arrive within a minute.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="flex-1 min-h-[46px] inline-flex items-center justify-center rounded-xl bg-[#6B52CC] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5840B5] cursor-pointer"
            >
              Back to sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedEmail(null);
                setAuthMood('none');
              }}
              className="min-h-[46px] inline-flex items-center justify-center rounded-xl border border-[#DDD4F2] bg-white px-5 py-2.5 text-sm font-semibold text-[#3C2F6B] transition-colors hover:bg-[#F7F4FD] cursor-pointer"
            >
              Try another email
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="space-y-5">
          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm text-rose-800"
            >
              {serverError}
            </div>
          )}

          <div className="stagger-field space-y-1.5">
            <label htmlFor="reset-email" className="block text-sm font-medium text-[#2E2747]">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
              {...register('email', {
                onChange: () => {
                  if (authMood === 'error') setAuthMood('none');
                },
                onBlur: () => setFocused(false),
              })}
              onFocus={() => setFocused(true)}
              className={`w-full min-h-[46px] rounded-xl border bg-white/90 px-4 py-2.5 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
                errors.email ? 'border-rose-400' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
              }`}
            />
            {errors.email && (
              <p className="text-xs font-medium text-rose-700">{errors.email.message}</p>
            )}
          </div>

          <div className="stagger-field">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B52CC] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(107,82,204,0.55)] transition-all duration-150 hover:bg-[#5840B5] hover:-translate-y-[1px] active:translate-y-0 disabled:opacity-65 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending reset link...</span>
                </>
              ) : (
                <span>Send reset link</span>
              )}
            </button>
          </div>

          <div className="stagger-field pt-1 text-center">
            <a
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/login');
              }}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#665F80] hover:text-[#231F36] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to sign in</span>
            </a>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
