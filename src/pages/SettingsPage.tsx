import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MailCheck,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../lib/api';
import {
  evaluatePasswordStrength,
  passwordChangeSchema,
  type PasswordChangeInput,
} from '../lib/validation';

interface SettingsPageProps {
  onNavigate: (path: string) => void;
}

interface SessionSummary {
  uid: string;
  email: string;
  emailVerified: boolean;
  provider: string;
  role: string;
}

export function SettingsPage({ onNavigate }: SettingsPageProps) {
  const { user, profile, resendVerification, refreshProfile, changeUserPassword, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [sessionCheck, setSessionCheck] = useState<'loading' | 'verified' | 'unverified'>('loading');
  const [serverUser, setServerUser] = useState<SessionSummary | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);

  const pwForm = useForm<PasswordChangeInput>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    let active = true;
    apiRequest<{ authenticated?: boolean; user?: SessionSummary }>('/api/auth/me', {
      method: 'GET',
    })
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data.user) {
          setServerUser(res.data.user);
          setSessionCheck('verified');
        } else {
          setSessionCheck('unverified');
        }
      })
      .catch(() => {
        if (active) setSessionCheck('unverified');
      });
    return () => {
      active = false;
    };
  }, []);

  const isPasswordAccount =
    profile?.provider === 'password' ||
    Boolean(user?.providerData.some((p) => p.providerId === 'password'));
  const watchedNewPw = pwForm.watch('newPassword') || '';
  const strength = evaluatePasswordStrength(watchedNewPw);

  const onChangePassword = async (values: PasswordChangeInput) => {
    setPwMsg(null);
    setPwError(null);
    const result = await changeUserPassword(values.newPassword, values.currentPassword || undefined);
    if (!result.ok) {
      setPwError(result.error || 'Could not update your password.');
      return;
    }
    pwForm.reset();
    setPwMsg('Password updated successfully.');
  };

  return (
    <WorkspaceShell activePath="/settings" onNavigate={onNavigate}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#231F36]">Settings</h1>
          <p className="mt-1.5 text-sm text-[#665F80]">
            Manage appearance, email verification, password security, and your active session.
          </p>
        </div>

        {/* Appearance */}
        <section className="glass-surface rounded-[26px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#231F36]">Appearance</h2>
            <p className="mt-1 text-sm text-[#665F80]">
              Choose your preferred theme across sign-in pages and dashboard.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#DDD4F2] bg-[#F5F1FC] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-[#231F36] shadow-sm'
                  : 'text-[#665F80] hover:text-[#231F36]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#2B2444] text-white shadow-sm'
                  : 'text-[#665F80] hover:text-[#231F36]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dark</span>
            </button>
          </div>
        </section>

        {/* Email verification & Session */}
        <section className="glass-surface rounded-[26px] p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EAE3F7]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <MailCheck className="h-4 w-4 text-[#6B52CC]" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-[#231F36]">Email verification</h2>
              </div>
              <p className="text-sm text-[#665F80]">
                {user?.emailVerified
                  ? `Verified for ${user.email}.`
                  : `Pending verification for ${user?.email ?? 'your account'}.`}
              </p>
            </div>
            {!user?.emailVerified && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await resendVerification();
                    setVerifyMsg(res.ok ? 'Verification email sent.' : res.error || 'Failed to send.');
                  }}
                  className="min-h-[40px] rounded-xl bg-[#6B52CC] px-4 text-xs font-semibold text-white hover:bg-[#5840B5] transition-colors cursor-pointer"
                >
                  Send link
                </button>
                <button
                  type="button"
                  onClick={() => refreshProfile()}
                  className="min-h-[40px] rounded-xl border border-[#DDD4F2] bg-white px-4 text-xs font-semibold text-[#3C2F6B] hover:bg-[#F7F4FD] transition-colors cursor-pointer"
                >
                  Refresh
                </button>
              </div>
            )}
          </div>
          {verifyMsg && (
            <p className="text-xs font-medium text-[#5840B5]">{verifyMsg}</p>
          )}

          <div className="flex items-start gap-3">
            <ShieldCheck className="h-4 w-4 text-[#6B52CC] mt-1 shrink-0" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[#231F36]">Server session verification</p>
              <p className="text-[#665F80]">
                {sessionCheck === 'loading'
                  ? 'Checking active HttpOnly session...'
                  : sessionCheck === 'verified' && serverUser
                    ? `Verified via ${serverUser.provider} · Role: ${serverUser.role}`
                    : 'Signed in on client; sign in again to refresh the server session cookie.'}
              </p>
            </div>
          </div>
        </section>

        {/* Password Change */}
        <section className="glass-surface rounded-[26px] p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-[#231F36]">Password</h2>
            <p className="mt-1 text-sm text-[#665F80]">
              {isPasswordAccount
                ? 'Update your password with a strong 12+ character combination.'
                : 'This account uses Google sign-in. Password changes are managed through Google.'}
            </p>
          </div>

          {isPasswordAccount && (
            <form onSubmit={pwForm.handleSubmit(onChangePassword)} noValidate className="space-y-4">
              {pwMsg && (
                <div className="rounded-xl border border-[#CFC3F3] bg-[#F4F0FC] px-4 py-3 text-sm text-[#3C2F6B] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#6B52CC] shrink-0" aria-hidden="true" />
                  <span>{pwMsg}</span>
                </div>
              )}
              {pwError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {pwError}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="set-cur-pw" className="block text-sm font-medium text-[#2E2747]">
                  Current password (optional)
                </label>
                <input
                  id="set-cur-pw"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter current password to re-verify"
                  {...pwForm.register('currentPassword')}
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-2 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="set-new-pw" className="block text-sm font-medium text-[#2E2747]">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="set-new-pw"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="12+ characters"
                      {...pwForm.register('newPassword')}
                      className="w-full min-h-[44px] rounded-xl border border-[#DDD4F2] bg-white/90 pl-4 pr-11 py-2 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((p) => !p)}
                      aria-label={showPw ? 'Hide passwords' : 'Show passwords'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#665F80] hover:bg-[#F1ECFA] cursor-pointer"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {watchedNewPw.length > 0 && (
                    <p className="text-xs text-[#665F80]">
                      Strength: <span className="font-semibold text-[#3B325E]">{strength.label}</span>
                    </p>
                  )}
                  {pwForm.formState.errors.newPassword && (
                    <p className="text-xs font-medium text-rose-700">
                      {pwForm.formState.errors.newPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="set-confirm-pw" className="block text-sm font-medium text-[#2E2747]">
                    Confirm new password
                  </label>
                  <input
                    id="set-confirm-pw"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    {...pwForm.register('confirmPassword')}
                    className="w-full min-h-[44px] rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-2 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                  />
                  {pwForm.formState.errors.confirmPassword && (
                    <p className="text-xs font-medium text-rose-700">
                      {pwForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={pwForm.formState.isSubmitting}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#6B52CC] px-6 text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors disabled:opacity-65 cursor-pointer"
              >
                {pwForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Update password</span>
              </button>
            </form>
          )}
        </section>

        {/* Logout */}
        <section className="glass-subtle rounded-[24px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#231F36]">Sign out</h2>
            <p className="mt-1 text-sm text-[#665F80]">
              Revokes your session cookie and clears active account state.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('/login');
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-5 text-sm font-semibold text-rose-800 hover:bg-rose-100 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </section>
      </div>
    </WorkspaceShell>
  );
}
