import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_AVATAR_PATH,
  evaluatePasswordStrength,
  passwordChangeSchema,
  profileUpdateSchema,
  type PasswordChangeInput,
  type ProfileUpdateInput,
} from '../lib/validation';

interface ProfilePageProps {
  initialTab?: 'profile' | 'security';
  onNavigate: (path: string) => void;
}

export function ProfilePage({ initialTab = 'profile', onNavigate }: ProfilePageProps) {
  const { user, profile, updateUserProfile, changeUserPassword, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>(initialTab);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [showNewPw, setShowNewPw] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const profileForm = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      fullName: profile?.fullName || '',
      username: profile?.username || '',
      bio: profile?.bio || '',
      avatarUrl: profile?.avatarUrl || DEFAULT_AVATAR_PATH,
    },
  });

  useEffect(() => {
    if (profile) {
      profileForm.reset({
        fullName: profile.fullName,
        username: profile.username,
        bio: profile.bio || '',
        avatarUrl: profile.avatarUrl || DEFAULT_AVATAR_PATH,
      });
      setAvatarFailed(false);
    }
  }, [profile, profileForm]);

  const pwForm = useForm<PasswordChangeInput>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const watchedAvatar = profileForm.watch('avatarUrl');
  const watchedBio = profileForm.watch('bio') || '';
  const watchedNewPw = pwForm.watch('newPassword') || '';
  const pwStrength = evaluatePasswordStrength(watchedNewPw);

  const onSaveProfile = async (values: ProfileUpdateInput) => {
    setSaveMessage(null);
    setSaveError(null);
    const result = await updateUserProfile(values);
    if (!result.ok) {
      if (result.field === 'username') {
        profileForm.setError('username', { message: result.error });
      } else {
        setSaveError(result.error || 'Could not save your profile.');
      }
      return;
    }
    setSaveMessage('Your profile changes have been saved.');
  };

  const onChangePassword = async (values: PasswordChangeInput) => {
    setPwMessage(null);
    setPwError(null);
    const result = await changeUserPassword(values.newPassword);
    if (!result.ok) {
      setPwError(result.error || 'Could not update your password.');
      return;
    }
    pwForm.reset();
    setPwMessage('Your password has been updated.');
  };

  const isPasswordAccount = profile?.provider === 'password' ||
    Boolean(user?.providerData.some((p) => p.providerId === 'password'));

  const switchTab = (tab: 'profile' | 'security') => {
    setActiveTab(tab);
    onNavigate(tab === 'security' ? '/profile?tab=security' : '/profile');
  };

  return (
    <WorkspaceShell
      activePath={activeTab === 'security' ? '/profile?tab=security' : '/profile'}
      onNavigate={onNavigate}
    >
      <div className="max-w-3xl mx-auto space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[#231F36]">
              {activeTab === 'profile' ? 'Profile settings' : 'Account security'}
            </h1>
            <p className="mt-1.5 text-sm text-[#665F80]">
              {activeTab === 'profile'
                ? 'Update how your name, handle, and avatar appear across your account.'
                : 'Manage your sign-in method, password, and active session.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Profile sections"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECE6FA] shrink-0 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => switchTab('profile')}
              className={`min-h-[38px] px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'profile'
                  ? 'bg-white text-[#231F36] shadow-sm'
                  : 'text-[#665F80] hover:text-[#231F36]'
              }`}
            >
              Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'security'}
              onClick={() => switchTab('security')}
              className={`min-h-[38px] px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'security'
                  ? 'bg-white text-[#231F36] shadow-sm'
                  : 'text-[#665F80] hover:text-[#231F36]'
              }`}
            >
              Security
            </button>
          </div>
        </div>

        {activeTab === 'profile' ? (
          <section className="glass-surface rounded-[28px] p-6 sm:p-9">
            <form onSubmit={profileForm.handleSubmit(onSaveProfile)} noValidate className="space-y-6">
              {saveMessage && (
                <div className="rounded-xl border border-[#CFC3F3] bg-[#F4F0FC] px-4 py-3 text-sm text-[#3C2F6B] flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#6B52CC] shrink-0" aria-hidden="true" />
                  <span>{saveMessage}</span>
                </div>
              )}
              {saveError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {saveError}
                </div>
              )}

              {/* Avatar Preview */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[#EAE3F7]">
                <div className="h-20 w-20 rounded-2xl overflow-hidden border border-[#DDD4F2] bg-white shrink-0">
                  <img
                    src={!avatarFailed && watchedAvatar ? watchedAvatar : DEFAULT_AVATAR_PATH}
                    alt="Profile avatar preview"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover object-bottom"
                  />
                </div>
                <div className="flex-1 space-y-1.5">
                  <label htmlFor="prof-avatar" className="block text-sm font-medium text-[#2E2747]">
                    Avatar URL
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="prof-avatar"
                      type="text"
                      placeholder="https://example.com/avatar.png"
                      {...profileForm.register('avatarUrl', {
                        onChange: () => setAvatarFailed(false),
                      })}
                      className="flex-1 min-h-[44px] rounded-xl border border-[#DDD4F2] bg-white/90 px-3.5 py-2 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        profileForm.setValue('avatarUrl', DEFAULT_AVATAR_PATH, { shouldValidate: true });
                        setAvatarFailed(false);
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#DDD4F2] bg-white text-xs font-semibold text-[#3C2F6B] hover:bg-[#F7F4FD] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Use chibi mascot
                    </button>
                  </div>
                  {profileForm.formState.errors.avatarUrl && (
                    <p className="text-xs font-medium text-rose-700">
                      {profileForm.formState.errors.avatarUrl.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label htmlFor="prof-fullname" className="block text-sm font-medium text-[#2E2747]">
                    Full name
                  </label>
                  <input
                    id="prof-fullname"
                    type="text"
                    {...profileForm.register('fullName')}
                    className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-2.5 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                  />
                  {profileForm.formState.errors.fullName && (
                    <p className="text-xs font-medium text-rose-700">
                      {profileForm.formState.errors.fullName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="prof-username" className="block text-sm font-medium text-[#2E2747]">
                    Username
                  </label>
                  <input
                    id="prof-username"
                    type="text"
                    {...profileForm.register('username')}
                    className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-2.5 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                  />
                  {profileForm.formState.errors.username && (
                    <p className="text-xs font-medium text-rose-700">
                      {profileForm.formState.errors.username.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prof-email" className="block text-sm font-medium text-[#2E2747]">
                  Email address
                </label>
                <input
                  id="prof-email"
                  type="email"
                  value={user?.email || profile?.email || ''}
                  readOnly
                  disabled
                  className="w-full min-h-[46px] rounded-xl border border-[#E6E0F4] bg-[#F5F2FB] px-4 py-2.5 text-sm text-[#6E668A] cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="prof-bio" className="block text-sm font-medium text-[#2E2747]">
                    Bio
                  </label>
                  <span className="text-xs text-[#7D7599] tabular-nums">{watchedBio.length}/240</span>
                </div>
                <textarea
                  id="prof-bio"
                  rows={3}
                  maxLength={240}
                  {...profileForm.register('bio')}
                  placeholder="Share a short line about yourself."
                  className="w-full rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-3 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25 resize-none"
                />
                {profileForm.formState.errors.bio && (
                  <p className="text-xs font-medium text-rose-700">
                    {profileForm.formState.errors.bio.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="min-h-[44px] px-5 rounded-xl border border-[#DDD4F2] bg-white text-sm font-semibold text-[#3C2F6B] hover:bg-[#F7F4FD] transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={profileForm.formState.isSubmitting}
                  className="min-h-[44px] inline-flex items-center gap-2 px-6 rounded-xl bg-[#6B52CC] text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors disabled:opacity-65 cursor-pointer"
                >
                  {profileForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Save changes</span>
                </button>
              </div>
            </form>
          </section>
        ) : (
          <div className="space-y-6">
            <section className="glass-surface rounded-[28px] p-6 sm:p-9 space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-[#231F36]">Password</h2>
                <p className="mt-1 text-sm text-[#665F80]">
                  {isPasswordAccount
                    ? 'Choose a new strong password for your email sign-in.'
                    : 'This account signs in through Google. Password management is handled by your Google account.'}
                </p>
              </div>

              {isPasswordAccount && (
                <form onSubmit={pwForm.handleSubmit(onChangePassword)} noValidate className="space-y-4">
                  {pwMessage && (
                    <div className="rounded-xl border border-[#CFC3F3] bg-[#F4F0FC] px-4 py-3 text-sm text-[#3C2F6B] flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-[#6B52CC] shrink-0" aria-hidden="true" />
                      <span>{pwMessage}</span>
                    </div>
                  )}
                  {pwError && (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                      {pwError}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor="sec-new-pw" className="block text-sm font-medium text-[#2E2747]">
                      New password
                    </label>
                    <div className="relative">
                      <input
                        id="sec-new-pw"
                        type={showNewPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        {...pwForm.register('newPassword')}
                        className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white/90 pl-4 pr-11 py-2.5 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((prev) => !prev)}
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#665F80] hover:bg-[#F1ECFA] cursor-pointer"
                      >
                        {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {watchedNewPw.length > 0 && (
                      <p className="text-xs text-[#665F80]">
                        Strength: <span className="font-semibold text-[#3B325E]">{pwStrength.label}</span>
                      </p>
                    )}
                    {pwForm.formState.errors.newPassword && (
                      <p className="text-xs font-medium text-rose-700">
                        {pwForm.formState.errors.newPassword.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sec-confirm-pw" className="block text-sm font-medium text-[#2E2747]">
                      Confirm new password
                    </label>
                    <input
                      id="sec-confirm-pw"
                      type={showNewPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...pwForm.register('confirmPassword')}
                      className="w-full min-h-[46px] rounded-xl border border-[#DDD4F2] bg-white/90 px-4 py-2.5 text-sm text-[#231F36] focus:outline-none focus:border-[#6B52CC] focus:ring-2 focus:ring-[#6B52CC]/25"
                    />
                    {pwForm.formState.errors.confirmPassword && (
                      <p className="text-xs font-medium text-rose-700">
                        {pwForm.formState.errors.confirmPassword.message}
                      </p>
                    )}
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={pwForm.formState.isSubmitting}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#6B52CC] px-6 text-sm font-semibold text-white hover:bg-[#5840B5] transition-colors disabled:opacity-65 cursor-pointer"
                    >
                      {pwForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Update password</span>
                    </button>
                  </div>
                </form>
              )}
            </section>

            <section className="glass-subtle rounded-[24px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#231F36]">Sign out of this device</h2>
                <p className="mt-1 text-sm text-[#665F80]">
                  Clears your secure session cookie and returns you to the sign-in screen.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onNavigate('/login');
                }}
                className="min-h-[44px] px-5 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-800 hover:bg-rose-100 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                Sign out
              </button>
            </section>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
