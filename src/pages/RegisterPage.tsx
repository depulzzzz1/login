import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { GoogleButton } from '../components/GoogleButton';
import type { CharacterMood } from '../components/three/types';
import { useAuth } from '../context/AuthContext';
import {
  evaluatePasswordStrength,
  registerSchema,
  type RegisterInput,
} from '../lib/validation';

interface RegisterPageProps {
  onNavigate: (path: string) => void;
}

const STRENGTH_BAR_COLORS = [
  'bg-[#E6DFF6]',
  'bg-rose-500',
  'bg-amber-500',
  'bg-[#8A72E0]',
  'bg-[#6B52CC]',
];

export function RegisterPage({ onNavigate }: RegisterPageProps) {
  const { registerWithEmail, loginWithGoogle } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<'none' | 'text' | 'password'>('none');
  const [lookX, setLookX] = useState(0);
  const [lookY, setLookY] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [authMood, setAuthMood] = useState<'none' | 'loading' | 'error' | 'success'>('none');
  const [googleBusy, setGoogleBusy] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });

  const passwordValue = watch('password') || '';
  const strength = evaluatePasswordStrength(passwordValue);

  const mood: CharacterMood =
    authMood === 'loading'
      ? 'loading'
      : authMood === 'success'
        ? 'success'
        : authMood === 'error'
          ? 'error'
          : focusedField === 'password'
            ? showPassword || showConfirm
              ? 'peek'
              : 'password'
            : focusedField === 'text'
              ? 'watching'
              : 'curious';

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    setAuthMood('loading');
    const result = await registerWithEmail(values);
    if (!result.ok) {
      if (result.field === 'email') {
        setError('email', { message: result.error });
      } else if (result.field === 'username') {
        setError('username', { message: result.error });
      } else {
        setServerError(result.error || 'Could not create your account.');
      }
      setAuthMood('error');
      setShakeKey((k) => k + 1);
      return;
    }
    setAuthMood('success');
    window.setTimeout(() => onNavigate('/verify-email'), 520);
  };

  const onInvalid = () => {
    setAuthMood('error');
    setShakeKey((k) => k + 1);
  };

  const handleGoogle = async () => {
    setServerError(null);
    setGoogleBusy(true);
    setAuthMood('loading');
    const result = await loginWithGoogle(true);
    setGoogleBusy(false);
    if (!result.ok) {
      setServerError(result.error || 'Google sign-in could not be completed.');
      setAuthMood('error');
      setShakeKey((k) => k + 1);
      return;
    }
    setAuthMood('success');
    window.setTimeout(() => onNavigate('/dashboard'), 480);
  };

  const busy = isSubmitting || googleBusy;

  const trackText = (value: string, y: number) => {
    setLookX(0.32 + Math.min(1, value.length / 24) * 0.58);
    setLookY(y);
  };

  return (
    <AuthShell
      mood={mood}
      lookX={lookX}
      lookY={lookY}
      title="Create your account"
      subtitle="Pick a username and set a strong password to get started."
      activeRoute="register"
      onNavigate={onNavigate}
      shakeKey={shakeKey}
    >
      <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="space-y-4">
        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm text-rose-800 leading-relaxed"
          >
            {serverError}
          </div>
        )}

        <div className="stagger-field grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="reg-fullname" className="block text-sm font-medium text-[#2E2747]">
              Full name
            </label>
            <input
              id="reg-fullname"
              type="text"
              autoComplete="name"
              placeholder="Ren Takahashi"
              aria-invalid={Boolean(errors.fullName)}
              {...register('fullName', {
                onChange: (e) => {
                  if (authMood === 'error') setAuthMood('none');
                  trackText(e.target.value, -0.25);
                },
                onBlur: () => {
                  setFocusedField('none');
                  setLookX(0);
                  setLookY(0);
                },
              })}
              onFocus={(e) => {
                setFocusedField('text');
                trackText(e.target.value, -0.25);
              }}
              className={`w-full min-h-[44px] rounded-xl border bg-white/90 px-3.5 py-2 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
                errors.fullName ? 'border-rose-400' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
              }`}
            />
            {errors.fullName && (
              <p className="text-xs font-medium text-rose-700">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-username" className="block text-sm font-medium text-[#2E2747]">
              Username
            </label>
            <input
              id="reg-username"
              type="text"
              autoComplete="username"
              placeholder="kiriya_ren"
              aria-invalid={Boolean(errors.username)}
              {...register('username', {
                onChange: (e) => {
                  if (authMood === 'error') setAuthMood('none');
                  trackText(e.target.value, -0.2);
                },
                onBlur: () => {
                  setFocusedField('none');
                  setLookX(0);
                  setLookY(0);
                },
              })}
              onFocus={(e) => {
                setFocusedField('text');
                trackText(e.target.value, -0.2);
              }}
              className={`w-full min-h-[44px] rounded-xl border bg-white/90 px-3.5 py-2 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
                errors.username ? 'border-rose-400' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
              }`}
            />
            {errors.username && (
              <p className="text-xs font-medium text-rose-700">{errors.username.message}</p>
            )}
          </div>
        </div>

        <div className="stagger-field space-y-1.5">
          <label htmlFor="reg-email" className="block text-sm font-medium text-[#2E2747]">
            Email address
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            {...register('email', {
              onChange: (e) => {
                if (authMood === 'error') setAuthMood('none');
                trackText(e.target.value, 0);
              },
              onBlur: () => {
                setFocusedField('none');
                setLookX(0);
                setLookY(0);
              },
            })}
            onFocus={(e) => {
              setFocusedField('text');
              trackText(e.target.value, 0);
            }}
            className={`w-full min-h-[44px] rounded-xl border bg-white/90 px-3.5 py-2 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
              errors.email ? 'border-rose-400' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
            }`}
          />
          {errors.email && <p className="text-xs font-medium text-rose-700">{errors.email.message}</p>}
        </div>

        <div className="stagger-field space-y-1.5">
          <label htmlFor="reg-password" className="block text-sm font-medium text-[#2E2747]">
            Password
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 12 characters"
              aria-invalid={Boolean(errors.password)}
              {...register('password', {
                onChange: () => {
                  if (authMood === 'error') setAuthMood('none');
                },
                onBlur: () => {
                  setFocusedField('none');
                  setLookX(0);
                  setLookY(0);
                },
              })}
              onFocus={() => {
                setFocusedField('password');
                if (authMood === 'error') setAuthMood('none');
                setLookX(0.45);
                setLookY(0.18);
              }}
              className={`w-full min-h-[44px] rounded-xl border bg-white/90 pl-3.5 pr-11 py-2 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
                errors.password ? 'border-rose-400' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
              }`}
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowPassword((prev) => !prev);
                setFocusedField('password');
              }}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#665F80] hover:bg-[#F1ECFA] hover:text-[#231F36] transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {passwordValue.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                      strength.score >= step ? STRENGTH_BAR_COLORS[strength.score] : 'bg-[#EAE3F7]'
                    }`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#665F80]">
                <span className="font-semibold text-[#3B325E]">Strength: {strength.label}</span>
                {[
                  { ok: strength.checks.length, label: '12+ chars' },
                  { ok: strength.checks.upper, label: 'Uppercase' },
                  { ok: strength.checks.number, label: 'Number' },
                  { ok: strength.checks.symbol, label: 'Symbol' },
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 ${
                      item.ok ? 'text-[#5840B5] font-medium' : 'text-[#8981A3]'
                    }`}
                  >
                    {item.ok && <Check className="h-3 w-3" aria-hidden="true" />}
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          )}
          {errors.password && (
            <p className="text-xs font-medium text-rose-700">{errors.password.message}</p>
          )}
        </div>

        <div className="stagger-field space-y-1.5">
          <label htmlFor="reg-confirm" className="block text-sm font-medium text-[#2E2747]">
            Confirm password
          </label>
          <div className="relative">
            <input
              id="reg-confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              aria-invalid={Boolean(errors.confirmPassword)}
              {...register('confirmPassword', {
                onChange: () => {
                  if (authMood === 'error') setAuthMood('none');
                },
                onBlur: () => {
                  setFocusedField('none');
                  setLookX(0);
                  setLookY(0);
                },
              })}
              onFocus={() => {
                setFocusedField('password');
                setLookX(0.45);
                setLookY(0.28);
              }}
              className={`w-full min-h-[44px] rounded-xl border bg-white/90 pl-3.5 pr-11 py-2 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
                errors.confirmPassword ? 'border-rose-400' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
              }`}
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowConfirm((prev) => !prev);
                setFocusedField('password');
              }}
              aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#665F80] hover:bg-[#F1ECFA] hover:text-[#231F36] transition-colors cursor-pointer"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="text-xs font-medium text-rose-700">{errors.confirmPassword.message}</p>
          )}
        </div>

        <div className="stagger-field space-y-1">
          <label className="inline-flex items-start gap-2.5 text-sm text-[#544D70] cursor-pointer select-none">
            <input
              type="checkbox"
              {...register('acceptTerms')}
              className="mt-0.5 h-4 w-4 rounded border-[#C8BCE8] text-[#6B52CC] focus:ring-[#6B52CC]"
            />
            <span className="leading-snug">
              I agree to keep my account credentials private and verify my email address.
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-xs font-medium text-rose-700">{errors.acceptTerms.message}</p>
          )}
        </div>

        <div className="stagger-field pt-1">
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B52CC] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgba(107,82,204,0.55)] transition-all duration-150 hover:bg-[#5840B5] hover:-translate-y-[1px] active:translate-y-0 disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              <span>Create account</span>
            )}
          </button>
        </div>

        <div className="stagger-field flex items-center gap-4 py-0.5" aria-hidden="true">
          <div className="h-px flex-1 bg-[#E5DDF5]" />
          <span className="text-xs font-medium text-[#7D7599]">or</span>
          <div className="h-px flex-1 bg-[#E5DDF5]" />
        </div>

        <div className="stagger-field">
          <GoogleButton
            onClick={handleGoogle}
            disabled={busy}
            label={googleBusy ? 'Connecting to Google...' : 'Sign up with Google'}
          />
        </div>

        <p className="stagger-field pt-1 text-center text-sm text-[#665F80]">
          Already have an account?{' '}
          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/login');
            }}
            className="font-semibold text-[#6B52CC] hover:text-[#5840B5] transition-colors"
          >
            Sign in
          </a>
        </p>
      </form>
    </AuthShell>
  );
}
