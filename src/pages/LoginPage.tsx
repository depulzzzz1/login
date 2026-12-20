import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import { GoogleButton } from '../components/GoogleButton';
import type { CharacterMood } from '../components/three/types';
import { useAuth } from '../context/AuthContext';
import { loginSchema, type LoginInput } from '../lib/validation';

interface LoginPageProps {
  onNavigate: (path: string) => void;
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<'none' | 'email' | 'password'>('none');
  const [lookX, setLookX] = useState(0);
  const [lookY, setLookY] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [authMood, setAuthMood] = useState<'none' | 'loading' | 'error' | 'success'>('none');
  const [googleBusy, setGoogleBusy] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: true },
  });

  const mood: CharacterMood =
    authMood === 'loading'
      ? 'loading'
      : authMood === 'success'
        ? 'success'
        : authMood === 'error'
          ? 'error'
          : focusedField === 'password'
            ? showPassword
              ? 'peek'
              : 'password'
            : focusedField === 'email'
              ? 'watching'
              : 'idle';

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    setAuthMood('loading');
    const result = await loginWithEmail(values.email, values.password, values.remember);
    if (!result.ok) {
      setServerError(result.error || 'Sign-in failed. Please try again.');
      setAuthMood('error');
      setShakeKey((k) => k + 1);
      return;
    }
    setAuthMood('success');
    window.setTimeout(() => onNavigate('/dashboard'), 480);
  };

  const onInvalid = () => {
    setAuthMood('error');
    setShakeKey((k) => k + 1);
  };

  const handleGoogle = async () => {
    setServerError(null);
    setGoogleBusy(true);
    setAuthMood('loading');
    const result = await loginWithGoogle(getValues('remember'));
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

  const updateGazeFromInput = (value: string, yOffset: number) => {
    const progress = Math.min(1, value.length / 26);
    setLookX(0.35 + progress * 0.55);
    setLookY(yOffset);
  };

  return (
    <AuthShell
      mood={mood}
      lookX={lookX}
      lookY={lookY}
      title="Welcome back"
      subtitle="Sign in to access your profile, preferences, and account activity."
      activeRoute="login"
      onNavigate={onNavigate}
      shakeKey={shakeKey}
    >
      <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="space-y-5">
        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm text-rose-800 leading-relaxed"
          >
            {serverError}
          </div>
        )}

        <div className="stagger-field space-y-1.5">
          <label htmlFor="login-email" className="block text-sm font-medium text-[#2E2747]">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            {...register('email', {
              onChange: (e) => {
                if (authMood === 'error') setAuthMood('none');
                updateGazeFromInput(e.target.value, -0.1);
              },
              onBlur: () => {
                setFocusedField('none');
                setLookX(0);
                setLookY(0);
              },
            })}
            onFocus={(e) => {
              setFocusedField('email');
              if (authMood === 'error') setAuthMood('none');
              updateGazeFromInput(e.target.value, -0.1);
            }}
            className={`w-full min-h-[46px] rounded-xl border bg-white/90 px-4 py-2.5 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
              errors.email ? 'border-rose-400 focus:border-rose-500' : 'border-[#DDD4F2] focus:border-[#6B52CC]'
            }`}
          />
          {errors.email && <p className="text-xs font-medium text-rose-700">{errors.email.message}</p>}
        </div>

        <div className="stagger-field space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="login-password" className="block text-sm font-medium text-[#2E2747]">
              Password
            </label>
            <a
              href="/forgot-password"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/forgot-password');
              }}
              className="text-xs font-semibold text-[#6B52CC] hover:text-[#5840B5] transition-colors"
            >
              Forgot password?
            </a>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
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
                setLookY(0.15);
              }}
              className={`w-full min-h-[46px] rounded-xl border bg-white/90 pl-4 pr-12 py-2.5 text-sm text-[#231F36] placeholder:text-[#968FB0] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B52CC]/25 ${
                errors.password
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-[#DDD4F2] focus:border-[#6B52CC]'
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
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#665F80] hover:bg-[#F1ECFA] hover:text-[#231F36] transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs font-medium text-rose-700">{errors.password.message}</p>
          )}
        </div>

        <div className="stagger-field flex items-center justify-between">
          <label className="inline-flex items-center gap-2.5 text-sm text-[#544D70] cursor-pointer select-none">
            <input
              type="checkbox"
              {...register('remember')}
              className="h-4 w-4 rounded border-[#C8BCE8] text-[#6B52CC] focus:ring-[#6B52CC]"
            />
            <span>Remember me on this device</span>
          </label>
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
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign in</span>
            )}
          </button>
        </div>

        <div className="stagger-field flex items-center gap-4 py-1" aria-hidden="true">
          <div className="h-px flex-1 bg-[#E5DDF5]" />
          <span className="text-xs font-medium text-[#7D7599]">or</span>
          <div className="h-px flex-1 bg-[#E5DDF5]" />
        </div>

        <div className="stagger-field">
          <GoogleButton
            onClick={handleGoogle}
            disabled={busy}
            label={googleBusy ? 'Connecting to Google...' : 'Continue with Google'}
          />
        </div>

        <p className="stagger-field pt-2 text-center text-sm text-[#665F80]">
          New here?{' '}
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/register');
            }}
            className="font-semibold text-[#6B52CC] hover:text-[#5840B5] transition-colors"
          >
            Create an account
          </a>
        </p>
      </form>
    </AuthShell>
  );
}
