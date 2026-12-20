import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { AuthShell } from '../components/AuthShell';
import type { CharacterMood } from '../components/three/types';
import { useAuth } from '../context/AuthContext';

interface VerifyEmailPageProps {
  oobCode: string | null;
  onNavigate: (path: string) => void;
}

export function VerifyEmailPage({ oobCode, onNavigate }: VerifyEmailPageProps) {
  const { user, verifyEmailCode, resendVerification, refreshProfile } = useAuth();
  const [codeStatus, setCodeStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>(
    oobCode ? 'verifying' : 'idle',
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'resend' | 'refresh' | null>(null);

  useEffect(() => {
    if (!oobCode) return;
    let active = true;
    setCodeStatus('verifying');
    setError(null);
    verifyEmailCode(oobCode).then((result) => {
      if (!active) return;
      if (result.ok) {
        setCodeStatus('verified');
        setMessage('Your email address has been verified.');
      } else {
        setCodeStatus('error');
        setError(result.error || 'Verification link is invalid or expired.');
      }
    });
    return () => {
      active = false;
    };
  }, [oobCode, verifyEmailCode]);

  const isVerified = codeStatus === 'verified' || Boolean(user?.emailVerified);
  const mood: CharacterMood = isVerified
    ? 'success'
    : codeStatus === 'error' || error
      ? 'error'
      : codeStatus === 'verifying' || busyAction
        ? 'loading'
        : 'watching';

  const handleResend = async () => {
    setBusyAction('resend');
    setError(null);
    setMessage(null);
    const result = await resendVerification();
    setBusyAction(null);
    if (!result.ok) {
      setError(result.error || 'Could not resend verification email.');
      return;
    }
    setMessage('A fresh verification link has been sent to your inbox.');
  };

  const handleRefresh = async () => {
    setBusyAction('refresh');
    setError(null);
    setMessage(null);
    await refreshProfile();
    setBusyAction(null);
    setMessage(
      user?.emailVerified
        ? 'Verified! You are ready to continue.'
        : 'Still waiting for confirmation — check your inbox and spam folder.',
    );
  };

  return (
    <AuthShell
      mood={mood}
      lookX={0}
      lookY={0}
      title={isVerified ? 'Email verified' : 'Verify your email'}
      subtitle={
        isVerified
          ? 'Your account email is confirmed and ready to use.'
          : user?.email
            ? `We sent a verification link to ${user.email}.`
            : 'Open the verification link from your email to confirm your account.'
      }
      activeRoute="verify-email"
      onNavigate={onNavigate}
    >
      <div className="space-y-5">
        {codeStatus === 'verifying' && (
          <div className="py-6 flex flex-col items-center gap-3 text-sm text-[#665F80]">
            <Loader2 className="h-6 w-6 animate-spin text-[#6B52CC]" aria-hidden="true" />
            <span>Confirming your email address...</span>
          </div>
        )}

        {message && (
          <div className="rounded-xl border border-[#CFC3F3] bg-[#F4F0FC] px-4 py-3 text-sm text-[#3C2F6B] flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-[#6B52CC] shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2.5"
          >
            <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {codeStatus !== 'verifying' && (
          <div className="space-y-3">
            {isVerified ? (
              <button
                type="button"
                onClick={() => onNavigate(user ? '/dashboard' : '/login')}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B52CC] px-6 text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors cursor-pointer"
              >
                <MailCheck className="h-4 w-4" aria-hidden="true" />
                <span>{user ? 'Open dashboard' : 'Continue to sign in'}</span>
              </button>
            ) : (
              <>
                {user && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleResend}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#6B52CC] px-4 text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors disabled:opacity-65 cursor-pointer"
                    >
                      {busyAction === 'resend' && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Resend email</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRefresh}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD4F2] bg-white px-4 text-sm font-semibold text-[#3C2F6B] hover:bg-[#F7F4FD] transition-colors disabled:opacity-65 cursor-pointer"
                    >
                      {busyAction === 'refresh' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>Refresh status</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate(user ? '/dashboard' : '/login')}
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD4F2] bg-white/80 px-5 text-sm font-semibold text-[#3C2F6B] hover:bg-white transition-colors cursor-pointer"
                >
                  {user ? 'Continue to dashboard' : 'Back to sign in'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </AuthShell>
  );
}
