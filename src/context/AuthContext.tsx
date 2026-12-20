import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  applyActionCode,
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile as updateAuthProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { apiRequest, extractBlockingApiError, syncOptionalApi } from '../lib/api';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_AVATAR_PATH,
  deriveFallbackUsername,
  forgotPasswordSchema,
  normalizeUsername,
  profileUpdateSchema,
  serverRegisterPayloadSchema,
  type ProfileUpdateInput,
  type RegisterInput,
} from '../lib/validation';

export interface UserAccountRecord {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'user' | 'admin';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserProfileRecord {
  uid: string;
  username: string;
  usernameLower: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  bio: string;
  provider: 'password' | 'google.com';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ActivityEventRecord {
  id: string;
  uid: string;
  action:
    | 'account_created'
    | 'signed_in'
    | 'profile_updated'
    | 'username_changed'
    | 'password_changed'
    | 'verification_sent';
  summary: string;
  createdAt?: Timestamp | null;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  field?: 'username' | 'email' | 'password';
  code?: string;
}

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  userDoc: UserAccountRecord | null;
  profile: UserProfileRecord | null;
  activity: ActivityEventRecord[];
  profileLoading: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  loginWithEmail: (email: string, password: string, remember: boolean) => Promise<AuthActionResult>;
  registerWithEmail: (input: RegisterInput) => Promise<AuthActionResult>;
  loginWithGoogle: (remember?: boolean) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  verifyResetToken: (oobCode: string) => Promise<{ ok: boolean; email?: string; error?: string }>;
  confirmResetPassword: (oobCode: string, newPassword: string) => Promise<AuthActionResult>;
  verifyEmailCode: (oobCode: string) => Promise<AuthActionResult>;
  resendVerification: () => Promise<AuthActionResult>;
  updateUserProfile: (input: ProfileUpdateInput) => Promise<AuthActionResult>;
  changeUserPassword: (newPassword: string, currentPassword?: string) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  }
  return `ev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function mapAuthErrorMessage(error: unknown): { message: string; code?: string } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : undefined;

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'Incorrect email or password. Please check and try again.', code };
    case 'auth/email-already-in-use':
      return { message: 'An account with that email already exists. Try signing in instead.', code };
    case 'auth/invalid-email':
      return { message: 'Please enter a valid email address.', code };
    case 'auth/weak-password':
      return { message: 'Choose a stronger password with at least 12 characters.', code };
    case 'auth/expired-action-code':
      return { message: 'This link has expired. Please request a fresh one.', code };
    case 'auth/invalid-action-code':
      return { message: 'This verification or reset link is invalid or has already been used.', code };
    case 'auth/too-many-requests':
      return { message: 'Too many attempts. Please wait a moment before trying again.', code };
    case 'auth/popup-closed-by-user':
      return { message: 'Google sign-in was cancelled before finishing.', code };
    case 'auth/popup-blocked':
      return { message: 'Your browser blocked the sign-in popup. Please allow popups for this site.', code };
    case 'auth/operation-not-allowed':
      return {
        message:
          'Email/password sign-in is not yet enabled in Firebase Console. Enable it under Authentication > Sign-in method, or use Continue with Google.',
        code,
      };
    case 'auth/requires-recent-login':
      return { message: 'For security, please sign out and sign in again before changing your password.', code };
    case 'auth/network-request-failed':
      return { message: 'Network issue detected. Check your connection and try again.', code };
    default: {
      if (error instanceof Error) {
        if (error.message.startsWith('{') && error.message.includes('"operationType"')) {
          try {
            const parsed = JSON.parse(error.message) as { error?: string; path?: string | null };
            const detail = parsed.error || 'Permission denied while accessing Cloud Firestore.';
            if (detail.includes('Missing or insufficient permissions')) {
              return {
                message: `Cloud Firestore denied access to ${parsed.path || 'your profile'}. Check your Firestore security rules or sign in again.`,
                code: 'firestore/permission-denied',
              };
            }
            if (detail.includes('Quota exceeded')) {
              return {
                message: 'Cloud Firestore daily quota exceeded. Quota resets at midnight Pacific time.',
                code: 'firestore/resource-exhausted',
              };
            }
            return {
              message: `Could not save account data to Cloud Firestore: ${detail}`,
              code: 'firestore/error',
            };
          } catch {
            // Fall through to raw message below.
          }
        }
        return { message: error.message, code };
      }
      return { message: 'Something went wrong. Please try again.', code };
    }
  }
}

async function applyPersistence(remember: boolean) {
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
}

function sanitizeDisplayName(raw?: string | null): string {
  const cleaned = (raw ?? '').trim().slice(0, 64);
  return cleaned.length >= 2 ? cleaned : 'New Member';
}

function sanitizePhotoUrl(raw?: string | null): string {
  const cleaned = (raw ?? '').trim();
  if (
    cleaned.length <= 300 &&
    (cleaned === '' ||
      /^https?:\/\//.test(cleaned) ||
      /^\/assets\/[a-zA-Z0-9_\-/.]+$/.test(cleaned))
  ) {
    return cleaned || DEFAULT_AVATAR_PATH;
  }
  return DEFAULT_AVATAR_PATH;
}

function sanitizeUsername(raw: string, uid: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24);
  if (cleaned.length >= 3) return cleaned;
  return `user_${uid.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 8) || 'member'}`.slice(0, 24);
}

async function fetchProfileAndActivity(uid: string): Promise<{
  userDoc: UserAccountRecord | null;
  profile: UserProfileRecord | null;
  activity: ActivityEventRecord[];
}> {
  const userPath = `users/${uid}`;
  let userDoc: UserAccountRecord | null = null;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      userDoc = userSnap.data() as UserAccountRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const profilePath = `profiles/${uid}`;
  let profile: UserProfileRecord | null = null;
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (snap.exists()) {
      profile = snap.data() as UserProfileRecord;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let activity: ActivityEventRecord[] = [];
  if (profile) {
    const activityPath = `profiles/${uid}/activity`;
    try {
      const q = query(
        collection(db, 'profiles', uid, 'activity'),
        where('uid', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(12),
      );
      const listSnap = await getDocs(q);
      activity = listSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityEventRecord, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, activityPath);
    }
  }

  return { userDoc, profile, activity };
}

async function pickAvailableUsername(desired: string, uid: string): Promise<string> {
  const base = desired.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || `user_${uid.slice(0, 6)}`;
  const candidates = [
    base.length >= 3 ? base : `user_${base}`,
    `${base.slice(0, 19)}_${uid.slice(0, 4).toLowerCase()}`,
    `u_${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12).toLowerCase()}`,
  ];

  for (const candidate of candidates) {
    const lower = normalizeUsername(candidate);
    try {
      const claim = await getDoc(doc(db, 'usernames', lower));
      if (!claim.exists() || claim.data()?.uid === uid) {
        return candidate;
      }
    } catch {
      continue;
    }
  }

  return `u_${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toLowerCase()}_${Date.now().toString(36).slice(-4)}`.slice(0, 24);
}

async function appendActivityEvent(
  uid: string,
  action: ActivityEventRecord['action'],
  summary: string,
) {
  const eventId = makeEventId();
  const path = `profiles/${uid}/activity/${eventId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', uid, 'activity', eventId), {
      uid,
      action,
      summary: summary.slice(0, 140),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function ensureProfileExists(
  user: User,
  desired: { fullName: string; username: string; provider: 'password' | 'google.com' },
  allowFallbackUsername: boolean,
): Promise<{ created: boolean; usernameTaken?: boolean }> {
  const [userSnap, profileSnap] = await Promise.all([
    getDoc(doc(db, 'users', user.uid)),
    getDoc(doc(db, 'profiles', user.uid)),
  ]);

  if (userSnap.exists() && profileSnap.exists()) {
    return { created: false };
  }

  const email = (user.email || '').slice(0, 120);

  // Backfill users/{uid} if a legacy account already has profiles/{uid}.
  if (profileSnap.exists() && !userSnap.exists()) {
    const existingProfile = profileSnap.data() as UserProfileRecord;
    const backfillPath = `users/${user.uid}`;
    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        username: sanitizeUsername(existingProfile.username || desired.username, user.uid),
        displayName: sanitizeDisplayName(existingProfile.fullName || user.displayName || desired.fullName),
        email: (existingProfile.email || email).slice(0, 120),
        photoURL: sanitizePhotoUrl(existingProfile.avatarUrl || user.photoURL),
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { created: false };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, backfillPath);
    }
  }

  const existingUserDoc = userSnap.exists() ? (userSnap.data() as UserAccountRecord) : null;
  let finalUsername = sanitizeUsername(existingUserDoc?.username || desired.username, user.uid);
  const desiredLower = normalizeUsername(finalUsername);
  const claimSnap = await getDoc(doc(db, 'usernames', desiredLower));

  if (claimSnap.exists() && claimSnap.data()?.uid !== user.uid) {
    if (!allowFallbackUsername) {
      return { created: false, usernameTaken: true };
    }
    finalUsername = await pickAvailableUsername(finalUsername, user.uid);
  }

  const finalLower = normalizeUsername(finalUsername);
  const displayName = sanitizeDisplayName(existingUserDoc?.displayName || desired.fullName || user.displayName);
  const avatarUrl = sanitizePhotoUrl(existingUserDoc?.photoURL || user.photoURL);

  const eventId = makeEventId();
  const path = `users/${user.uid}`;
  try {
    const batch = writeBatch(db);
    if (!userSnap.exists()) {
      batch.set(doc(db, 'users', user.uid), {
        uid: user.uid,
        username: finalUsername,
        displayName,
        email,
        photoURL: avatarUrl,
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'profiles', user.uid), {
      uid: user.uid,
      username: finalUsername,
      usernameLower: finalLower,
      fullName: displayName,
      email,
      avatarUrl,
      bio: 'Excited to be here.',
      provider: desired.provider,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'usernames', finalLower), {
      uid: user.uid,
      username: finalUsername,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', user.uid, 'activity', eventId), {
      uid: user.uid,
      action: 'account_created',
      summary:
        desired.provider === 'google.com'
          ? 'Account created with Google sign-in.'
          : 'Account created with email and password.',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { created: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userDoc, setUserDoc] = useState<UserAccountRecord | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [activity, setActivity] = useState<ActivityEventRecord[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const authFlowInFlightRef = useRef(false);

  const loadForUser = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setUserDoc(null);
      setProfile(null);
      setActivity([]);
      setProfileError(null);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    setProfileError(null);
    try {
      const data = await fetchProfileAndActivity(currentUser.uid);
      if (!data.userDoc || !data.profile) {
        const provider = currentUser.providerData.some((p) => p.providerId === 'google.com')
          ? 'google.com'
          : 'password';
        await ensureProfileExists(
          currentUser,
          {
            fullName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Member',
            username: deriveFallbackUsername(currentUser.email || 'member@example.com', currentUser.uid),
            provider,
          },
          true,
        );
        const reloaded = await fetchProfileAndActivity(currentUser.uid);
        setUserDoc(reloaded.userDoc);
        setProfile(reloaded.profile);
        setActivity(reloaded.activity);
      } else {
        setUserDoc(data.userDoc);
        setProfile(data.profile);
        setActivity(data.activity);
      }
    } catch {
      setProfileError('Unable to load your profile right now. Please refresh.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && authFlowInFlightRef.current) {
        return;
      }
      await loadForUser(nextUser);
    });
    return unsubscribe;
  }, [loadForUser]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload().catch(() => undefined);
      setUser(auth.currentUser);
      await loadForUser(auth.currentUser);
    }
  }, [loadForUser]);

  const loginWithEmail = useCallback(
    async (email: string, password: string, remember: boolean): Promise<AuthActionResult> => {
      try {
        await applyPersistence(remember);
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        const idToken = await credential.user.getIdToken(true);
        await syncOptionalApi('/api/auth/login', {
          method: 'POST',
          body: { idToken, remember },
          idToken,
        });
        await loadForUser(credential.user);
        await appendActivityEvent(credential.user.uid, 'signed_in', 'Signed in with email and password.');
        await loadForUser(credential.user);
        return { ok: true };
      } catch (error) {
        const mapped = mapAuthErrorMessage(error);
        return { ok: false, error: mapped.message, code: mapped.code };
      }
    },
    [loadForUser],
  );

  const registerWithEmail = useCallback(
    async (input: RegisterInput): Promise<AuthActionResult> => {
      const localCheck = serverRegisterPayloadSchema.safeParse({
        fullName: input.fullName,
        username: input.username,
        email: input.email,
      });
      if (!localCheck.success) {
        const firstErr = Object.values(localCheck.error.flatten().fieldErrors).flat()[0];
        return {
          ok: false,
          error: firstErr || 'Please check your name, username, and email address.',
          code: 'VALIDATION_ERROR',
        };
      }

      // Optional backend validation & rate-limiting; never blocks Firebase if /api/* is unavailable on static hosting.
      try {
        const precheck = await apiRequest<{ valid?: boolean }>('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: localCheck.data.fullName,
            username: localCheck.data.username,
            email: localCheck.data.email,
          },
        });
        const blocking = extractBlockingApiError(precheck);
        if (blocking) {
          return { ok: false, error: blocking.error, code: blocking.code };
        }
      } catch {
        // Proceed directly with Firebase Auth + Cloud Firestore when /api/* is unreachable.
      }

      authFlowInFlightRef.current = true;
      try {
        await applyPersistence(true);
        const credential = await createUserWithEmailAndPassword(
          auth,
          localCheck.data.email,
          input.password,
        );
        await updateAuthProfile(credential.user, {
          displayName: localCheck.data.fullName,
        }).catch(() => undefined);

        const created = await ensureProfileExists(
          credential.user,
          {
            fullName: localCheck.data.fullName,
            username: localCheck.data.username,
            provider: 'password',
          },
          true,
        );

        await sendEmailVerification(credential.user).catch(() => undefined);

        const idToken = await credential.user.getIdToken(true);
        await syncOptionalApi('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: localCheck.data.fullName,
            username: localCheck.data.username,
            email: localCheck.data.email,
            idToken,
            remember: true,
          },
          idToken,
        });

        await loadForUser(credential.user);
        return { ok: created.created || true };
      } catch (error) {
        const mapped = mapAuthErrorMessage(error);
        return {
          ok: false,
          error: mapped.message,
          field: mapped.code === 'auth/email-already-in-use' ? 'email' : undefined,
          code: mapped.code,
        };
      } finally {
        authFlowInFlightRef.current = false;
      }
    },
    [loadForUser],
  );

  const loginWithGoogle = useCallback(
    async (remember: boolean = true): Promise<AuthActionResult> => {
      authFlowInFlightRef.current = true;
      try {
        await applyPersistence(remember);
        const credential = await signInWithPopup(auth, googleProvider);
        const idToken = await credential.user.getIdToken(true);
        await syncOptionalApi('/api/auth/login', {
          method: 'POST',
          body: { idToken, remember },
          idToken,
        });

        const { created } = await ensureProfileExists(
          credential.user,
          {
            fullName: credential.user.displayName || credential.user.email?.split('@')[0] || 'Member',
            username: deriveFallbackUsername(
              credential.user.email || 'member@example.com',
              credential.user.uid,
            ),
            provider: 'google.com',
          },
          true,
        );

        if (!created) {
          await appendActivityEvent(credential.user.uid, 'signed_in', 'Signed in with Google.');
        }

        await loadForUser(credential.user);
        return { ok: true };
      } catch (error) {
        const mapped = mapAuthErrorMessage(error);
        return { ok: false, error: mapped.message, code: mapped.code };
      } finally {
        authFlowInFlightRef.current = false;
      }
    },
    [loadForUser],
  );

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    const localCheck = forgotPasswordSchema.safeParse({ email });
    if (!localCheck.success) {
      return {
        ok: false,
        error: 'Please enter a valid email address.',
        code: 'VALIDATION_ERROR',
      };
    }

    try {
      const serverCheck = await apiRequest<{ sent?: boolean }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: localCheck.data.email },
      });
      const blocking = extractBlockingApiError(serverCheck);
      if (blocking) {
        return { ok: false, error: blocking.error, code: blocking.code };
      }
    } catch {
      // Proceed directly with Firebase Auth password reset when /api/* is unavailable.
    }

    try {
      await sendPasswordResetEmail(auth, localCheck.data.email);
      return { ok: true };
    } catch (error) {
      const mapped = mapAuthErrorMessage(error);
      if (mapped.code === 'auth/user-not-found') {
        // Avoid email enumeration: return neutral success.
        return { ok: true };
      }
      return { ok: false, error: mapped.message, code: mapped.code };
    }
  }, []);

  const verifyResetToken = useCallback(async (oobCode: string) => {
    try {
      const email = await verifyPasswordResetCode(auth, oobCode);
      return { ok: true, email };
    } catch (error) {
      const mapped = mapAuthErrorMessage(error);
      return { ok: false, error: mapped.message };
    }
  }, []);

  const confirmResetPassword = useCallback(
    async (oobCode: string, newPassword: string): Promise<AuthActionResult> => {
      try {
        await confirmPasswordReset(auth, oobCode, newPassword);
        await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: { token: oobCode },
        }).catch(() => undefined);
        return { ok: true };
      } catch (error) {
        const mapped = mapAuthErrorMessage(error);
        return { ok: false, error: mapped.message, code: mapped.code };
      }
    },
    [],
  );

  const verifyEmailCode = useCallback(
    async (oobCode: string): Promise<AuthActionResult> => {
      try {
        await applyActionCode(auth, oobCode);
        if (auth.currentUser) {
          await auth.currentUser.reload().catch(() => undefined);
          setUser(auth.currentUser);
          await loadForUser(auth.currentUser);
        }
        return { ok: true };
      } catch (error) {
        const mapped = mapAuthErrorMessage(error);
        return { ok: false, error: mapped.message, code: mapped.code };
      }
    },
    [loadForUser],
  );

  const resendVerification = useCallback(async (): Promise<AuthActionResult> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'Please sign in first.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      await appendActivityEvent(
        auth.currentUser.uid,
        'verification_sent',
        'Sent a new email verification link.',
      );
      await loadForUser(auth.currentUser);
      return { ok: true };
    } catch (error) {
      const mapped = mapAuthErrorMessage(error);
      return { ok: false, error: mapped.message, code: mapped.code };
    }
  }, [loadForUser]);

  const updateUserProfile = useCallback(
    async (input: ProfileUpdateInput): Promise<AuthActionResult> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !profile) {
        return { ok: false, error: 'Please sign in to update your profile.' };
      }

      const localCheck = profileUpdateSchema.safeParse(input);
      if (!localCheck.success) {
        const firstErr = Object.values(localCheck.error.flatten().fieldErrors).flat()[0];
        return {
          ok: false,
          error: firstErr || 'Please review your profile details.',
          code: 'VALIDATION_ERROR',
        };
      }

      try {
        const validation = await apiRequest<{ valid?: boolean }>('/api/user/profile', {
          method: 'PATCH',
          body: localCheck.data,
        });
        const blocking = extractBlockingApiError(validation);
        if (blocking) {
          return { ok: false, error: blocking.error, code: blocking.code };
        }
      } catch {
        // Proceed directly with atomic Firestore commit when /api/* is unavailable.
      }

      const newLower = normalizeUsername(input.username);
      const oldLower = profile.usernameLower;
      const usernameChanged = newLower !== oldLower;

      if (usernameChanged) {
        try {
          const claimSnap = await getDoc(doc(db, 'usernames', newLower));
          if (claimSnap.exists() && claimSnap.data()?.uid !== currentUser.uid) {
            return {
              ok: false,
              field: 'username',
              error: `The username @${input.username} is already taken.`,
            };
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `usernames/${newLower}`);
        }
      }

      const eventId = makeEventId();
      const cleanUsername = input.username.trim();
      const cleanDisplayName = sanitizeDisplayName(input.fullName);
      const cleanPhotoUrl = sanitizePhotoUrl(input.avatarUrl);
      const cleanBio = input.bio.trim();

      try {
        const batch = writeBatch(db);
        const profileRef = doc(db, 'profiles', currentUser.uid);
        const userRef = doc(db, 'users', currentUser.uid);

        if (usernameChanged) {
          batch.update(profileRef, {
            username: cleanUsername,
            usernameLower: newLower,
            fullName: cleanDisplayName,
            bio: cleanBio,
            avatarUrl: cleanPhotoUrl,
            updatedAt: serverTimestamp(),
          });
          if (userDoc) {
            batch.update(userRef, {
              username: cleanUsername,
              displayName: cleanDisplayName,
              photoURL: cleanPhotoUrl,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(userRef, {
              uid: currentUser.uid,
              username: cleanUsername,
              displayName: cleanDisplayName,
              email: (currentUser.email || profile.email).slice(0, 120),
              photoURL: cleanPhotoUrl,
              role: 'user',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          batch.set(doc(db, 'usernames', newLower), {
            uid: currentUser.uid,
            username: cleanUsername,
            createdAt: serverTimestamp(),
          });
          batch.delete(doc(db, 'usernames', oldLower));
          batch.set(doc(db, 'profiles', currentUser.uid, 'activity', eventId), {
            uid: currentUser.uid,
            action: 'username_changed',
            summary: `Updated username to @${cleanUsername}.`,
            createdAt: serverTimestamp(),
          });
        } else {
          batch.update(profileRef, {
            fullName: cleanDisplayName,
            bio: cleanBio,
            avatarUrl: cleanPhotoUrl,
            updatedAt: serverTimestamp(),
          });
          if (userDoc) {
            batch.update(userRef, {
              displayName: cleanDisplayName,
              photoURL: cleanPhotoUrl,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(userRef, {
              uid: currentUser.uid,
              username: sanitizeUsername(profile.username, currentUser.uid),
              displayName: cleanDisplayName,
              email: (currentUser.email || profile.email).slice(0, 120),
              photoURL: cleanPhotoUrl,
              role: 'user',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          batch.set(doc(db, 'profiles', currentUser.uid, 'activity', eventId), {
            uid: currentUser.uid,
            action: 'profile_updated',
            summary: 'Updated profile details.',
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();
        await updateAuthProfile(currentUser, {
          displayName: cleanDisplayName,
          ...(/^https?:\/\//.test(cleanPhotoUrl) ? { photoURL: cleanPhotoUrl } : {}),
        }).catch(() => undefined);
        await loadForUser(currentUser);
        return { ok: true };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${currentUser.uid}`);
      }
    },
    [loadForUser, profile, userDoc],
  );

  const changeUserPassword = useCallback(
    async (newPassword: string, currentPassword?: string): Promise<AuthActionResult> => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        return { ok: false, error: 'Please sign in first.' };
      }
      try {
        if (currentPassword && currentUser.email) {
          const cred = EmailAuthProvider.credential(currentUser.email, currentPassword);
          await reauthenticateWithCredential(currentUser, cred);
        }
        await updatePassword(currentUser, newPassword);
        await appendActivityEvent(currentUser.uid, 'password_changed', 'Account password updated.');
        await loadForUser(currentUser);
        return { ok: true };
      } catch (error) {
        const mapped = mapAuthErrorMessage(error);
        return { ok: false, error: mapped.message, code: mapped.code };
      }
    },
    [loadForUser],
  );

  const logout = useCallback(async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    await signOut(auth);
    setUserDoc(null);
    setProfile(null);
    setActivity([]);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      user,
      userDoc,
      profile,
      activity,
      profileLoading,
      profileError,
      refreshProfile,
      loginWithEmail,
      registerWithEmail,
      loginWithGoogle,
      requestPasswordReset,
      verifyResetToken,
      confirmResetPassword,
      verifyEmailCode,
      resendVerification,
      updateUserProfile,
      changeUserPassword,
      logout,
    }),
    [
      authReady,
      user,
      userDoc,
      profile,
      activity,
      profileLoading,
      profileError,
      refreshProfile,
      loginWithEmail,
      registerWithEmail,
      loginWithGoogle,
      requestPasswordReset,
      verifyResetToken,
      confirmResetPassword,
      verifyEmailCode,
      resendVerification,
      updateUserProfile,
      changeUserPassword,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
