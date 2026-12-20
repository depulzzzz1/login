import { lazy, Suspense, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, MailCheck, ShieldCheck, UserRound } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_AVATAR_PATH } from '../lib/validation';
import { sanitizeDracoDecoderPath, sanitizeModelUrl } from '../components/three/glbRigAdapter';

const Character3D = lazy(() => import('../components/three/Character3D'));

interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

function formatTimestamp(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate());
  } catch {
    return 'Recently';
  }
}

function formatMemberSince(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Today';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
    }).format(ts.toDate());
  } catch {
    return 'Recently';
  }
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user, userDoc, profile, activity, profileLoading, profileError, resendVerification, refreshProfile } =
    useAuth();
  const [sendingVerify, setSendingVerify] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleResend = async () => {
    setSendingVerify(true);
    setVerifyNotice(null);
    const result = await resendVerification();
    setSendingVerify(false);
    setVerifyNotice(
      result.ok
        ? 'Verification link sent. Open your email and click refresh once verified.'
        : result.error || 'Could not send verification email.',
    );
  };

  const displayName =
    userDoc?.displayName || profile?.fullName || user?.displayName || user?.email?.split('@')[0] || 'Member';
  const usernameHandle = userDoc?.username || profile?.username;
  const username = usernameHandle ? `@${usernameHandle}` : 'Setting up handle';
  const emailDisplay = userDoc?.email || user?.email || '';
  const roleLabel = userDoc?.role === 'admin' ? 'Admin' : 'User';
  const joinedAt = userDoc?.createdAt ?? profile?.createdAt;
  const updatedAt = userDoc?.updatedAt ?? profile?.updatedAt;
  const avatarUrl =
    !avatarFailed && (userDoc?.photoURL || profile?.avatarUrl)
      ? userDoc?.photoURL || profile?.avatarUrl || DEFAULT_AVATAR_PATH
      : DEFAULT_AVATAR_PATH;

  return (
    <WorkspaceShell activePath="/dashboard" onNavigate={onNavigate}>
      <div className="space-y-8">
        {/* Email Verification Notice (shown only when unverified) */}
        {user && !user.emailVerified && (
          <div className="glass-subtle rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-amber-200/90 bg-amber-50/75">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-amber-900">Verify your email address</p>
              <p className="text-sm text-amber-800/90">
                {verifyNotice || `Confirm ${user.email} to finish securing your account.`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResend}
                disabled={sendingVerify}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {sendingVerify && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Resend email</span>
              </button>
              <button
                type="button"
                onClick={() => void refreshProfile()}
                className="min-h-[40px] inline-flex items-center rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                I verified it
              </button>
            </div>
          </div>
        )}

        {profileError && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
            {profileError}
          </div>
        )}

        {/* Hero Welcome Surface */}
        <section className="glass-surface rounded-[30px] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="h-14 w-14 rounded-2xl overflow-hidden border border-[#DDD4F2] bg-white shrink-0">
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover object-bottom"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm text-[#665F80] truncate">{username}</p>
                <p className="text-xs text-[#80789C] truncate tabular-nums">
                  {emailDisplay} · Joined {formatMemberSince(joinedAt)}
                </p>
              </div>
            </div>

            <div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#231F36]">
                Welcome back, {displayName}
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-[#665F80] max-w-xl">
                {profile?.bio || 'Your profile and account settings are ready whenever you want to make an update.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#6B52CC] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5840B5] cursor-pointer"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span>Edit profile</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/profile?tab=security')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#D4C9F2] bg-white px-5 py-2.5 text-sm font-semibold text-[#3C2F6B] transition-colors hover:bg-[#F7F4FD] cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Account settings</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center">
            <Suspense
              fallback={
                <div className="h-[285px] w-full max-w-[280px] flex items-center justify-center">
                  <div className="h-44 w-44 rounded-full bg-violet-200/50 blur-xl animate-pulse" />
                </div>
              }
            >
              <Character3D
                view="dashboard"
                mood="welcome"
                caption={`Good to see you, ${displayName.split(' ')[0]}.`}
                compact
                modelUrl={sanitizeModelUrl(import.meta.env.VITE_CHARACTER_MODEL_URL)}
                dracoDecoderPath={sanitizeDracoDecoderPath(import.meta.env.VITE_DRACO_DECODER_PATH)}
              />
            </Suspense>
          </div>
        </section>

        {/* Clean Hairline Account Overview Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E3DAF4] glass-subtle rounded-[24px] overflow-hidden">
          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-[#7B7396]">Email verification</p>
            <div className="flex items-center gap-2 text-lg font-semibold text-[#231F36]">
              {user?.emailVerified ? (
                <>
                  <MailCheck className="h-5 w-5 text-[#6B52CC]" aria-hidden="true" />
                  <span>Verified</span>
                </>
              ) : (
                <span>Pending confirmation</span>
              )}
            </div>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-[#7B7396]">Account role</p>
            <p className="text-lg font-semibold text-[#231F36]">{roleLabel}</p>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-[#7B7396]">Sign-in method</p>
            <p className="text-lg font-semibold text-[#231F36]">
              {profile?.provider === 'google.com' ? 'Google OAuth' : 'Email & Password'}
            </p>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-[#7B7396]">Last updated</p>
            <p className="text-sm font-semibold text-[#231F36] tabular-nums pt-1">
              {profileLoading ? '—' : formatTimestamp(updatedAt)}
            </p>
          </div>
        </section>

        {/* Recent Account Activity */}
        <section className="glass-subtle rounded-[26px] p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#E5DDF5]">
            <div>
              <h2 className="text-xl font-semibold text-[#231F36]">Recent account activity</h2>
              <p className="mt-1 text-sm text-[#665F80]">
                Sign-ins and profile updates recorded for your account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/profile')}
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-[#6B52CC] hover:text-[#5840B5] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Manage account</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {profileLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#665F80]">
              <Loader2 className="h-4 w-4 animate-spin text-[#6B52CC]" />
              <span>Loading activity...</span>
            </div>
          ) : activity.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#2E2747]">No account events yet</p>
              <p className="text-sm text-[#665F80]">
                Updates to your profile and future sign-ins will show up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#ECE6FA]">
              {activity.map((event) => (
                <li key={event.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <CheckCircle2 className="h-4 w-4 text-[#6B52CC] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-medium text-[#231F36] truncate">
                      {event.summary}
                    </span>
                  </div>
                  <time className="text-xs text-[#7D7599] font-mono tabular-nums pl-7 sm:pl-0 shrink-0">
                    {formatTimestamp(event.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </WorkspaceShell>
  );
}
