import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateAuthProfile,
  User,
} from 'firebase/auth';
import { Platform } from 'react-native';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  startAt,
  endAt,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseServices } from '../config/firebase';
import {
  buildPublicStatsSummary,
  generateCandidateHandles,
  normalizeHandle,
  validateEmail,
  validatePassword,
  validateProfileInput,
} from '../engine/profileValidation';
import {
  OpenFlightState,
  ProfileFormInput,
  PublicPlayerProfile,
  UserProfile,
} from '../types/models';

export interface SignUpInput {
  email: string;
  password: string;
  profile: ProfileFormInput;
  localState: OpenFlightState;
}

function requireFirebase() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Firebase server is not configured yet. Add EXPO_PUBLIC_FIREBASE_* values in .env.'
    );
  }
  return services;
}

function isTransientFirestoreError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  if (code === 'permission-denied' || code === 'unauthenticated' || code === 'invalid-argument') {
    return false;
  }
  return true;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function isHandleAvailable(rawHandle: string): Promise<boolean> {
  const handle = normalizeHandle(rawHandle);
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) return false;
  const { db } = requireFirebase();
  const delays = [450, 900];
  let lastErr: unknown = null;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const snap = await getDoc(doc(db, 'handles', handle));
      return !snap.exists();
    } catch (err) {
      lastErr = err;
      if (!isTransientFirestoreError(err) || attempt === delays.length) {
        throw err;
      }
      await waitMs(delays[attempt]);
    }
  }
  throw lastErr;
}

export function isGoogleSignInSupported(): boolean {
  return Platform.OS === 'web';
}

export async function findAvailableHandle(
  displayName?: string | null,
  email?: string | null
): Promise<string> {
  const candidates = generateCandidateHandles(displayName, email);
  for (const candidate of candidates) {
    const available = await isHandleAvailable(candidate);
    if (available) return candidate;
  }
  return `player_${String(Date.now()).slice(-6)}`;
}

async function provisionAutoProfile(
  user: User,
  localState: OpenFlightState,
  preferredDisplayName?: string | null
): Promise<UserProfile> {
  const { db } = requireFirebase();
  const displayName = (
    preferredDisplayName?.trim() ||
    user.displayName?.trim() ||
    user.email?.split('@')[0]?.trim() ||
    'uFree Player'
  ).slice(0, 40);
  const email = (user.email ?? '').trim().toLowerCase();
  const stats = buildPublicStatsSummary(localState);

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidateHandle =
      attempt === 0
        ? await findAvailableHandle(displayName, email)
        : `player_${String(Date.now() + attempt).slice(-6)}`;
    const now = new Date().toISOString();

    const profileDoc: UserProfile = {
      uid: user.uid,
      email,
      handle: candidateHandle,
      displayName,
      pdgaNumber: null,
      homeCourse: null,
      throwHand: localState.settings.throwHand,
      distanceUnit: localState.settings.distanceUnit,
      bio: null,
      avatarColor: '#C94A1E',
      avatarDataUrl: null,
      isPublic: true,
      createdAt: now,
      updatedAt: now,
      lastBackupAt: null,
    };

    const publicCard: PublicPlayerProfile = {
      uid: user.uid,
      handle: candidateHandle,
      displayName,
      pdgaNumber: null,
      homeCourse: null,
      throwHand: localState.settings.throwHand,
      bio: null,
      avatarColor: '#C94A1E',
      avatarDataUrl: null,
      stats,
      updatedAt: now,
    };

    try {
      await runTransaction(db, async (tx) => {
        const handleRef = doc(db, 'handles', candidateHandle);
        const handleSnap = await tx.get(handleRef);
        if (handleSnap.exists() && handleSnap.data().uid !== user.uid) {
          throw new Error('HANDLE_COLLISION');
        }
        if (!handleSnap.exists()) {
          tx.set(handleRef, { uid: user.uid, createdAt: now });
        }
        tx.set(doc(db, 'users', user.uid), profileDoc);
        tx.set(doc(db, 'profiles', candidateHandle), publicCard);
      });

      try {
        await updateAuthProfile(user, { displayName });
      } catch {
        // Non-fatal: Firestore profile is authoritative
      }
      return profileDoc;
    } catch (err) {
      lastErr = err;
      if (err instanceof Error && err.message === 'HANDLE_COLLISION') {
        continue;
      }
      throw err;
    }
  }

  throw lastErr ?? new Error('Could not reserve a unique handle. Please try again.');
}

export async function signInWithGoogle(localState: OpenFlightState): Promise<{
  user: User;
  profile: UserProfile;
  wasCreated: boolean;
}> {
  if (!isGoogleSignInSupported()) {
    throw new Error(
      'Google Sign-In popup is available on web. Use Email & Password on this device.'
    );
  }
  const { auth } = requireFirebase();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const existing = await fetchMyProfile(cred.user.uid);
  if (existing) {
    return { user: cred.user, profile: existing, wasCreated: false };
  }
  const created = await provisionAutoProfile(cred.user, localState);
  return { user: cred.user, profile: created, wasCreated: true };
}

export async function signUpQuick(input: {
  displayName: string;
  email: string;
  password: string;
  localState: OpenFlightState;
}): Promise<{ user: User; profile: UserProfile }> {
  const { auth } = requireFirebase();
  const displayName = input.displayName.trim().slice(0, 40);
  if (!displayName) {
    throw new Error('Your name is required.');
  }

  const emailErr = validateEmail(input.email);
  if (emailErr) throw new Error(emailErr);

  const passErr = validatePassword(input.password);
  if (passErr) throw new Error(passErr);

  const email = input.email.trim().toLowerCase();

  // Pre-verify Firestore reachability and handle availability before Auth creation
  await findAvailableHandle(displayName, email);

  const cred = await createUserWithEmailAndPassword(auth, email, input.password);
  try {
    const profile = await provisionAutoProfile(cred.user, input.localState, displayName);
    return { user: cred.user, profile };
  } catch (err) {
    try {
      await deleteUser(cred.user);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }
}

export async function fetchMyProfile(uid: string): Promise<UserProfile | null> {
  const { db } = requireFirebase();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

export async function fetchPublicProfileByHandle(
  rawHandle: string
): Promise<PublicPlayerProfile | null> {
  const handle = normalizeHandle(rawHandle);
  if (!/^[a-z0-9_]{3,20}$/.test(handle)) return null;
  const { db } = requireFirebase();
  const snap = await getDoc(doc(db, 'profiles', handle));
  if (!snap.exists()) return null;
  return snap.data() as PublicPlayerProfile;
}

export async function searchPublicProfilesByPrefix(
  rawPrefix: string
): Promise<PublicPlayerProfile[]> {
  const prefix = normalizeHandle(rawPrefix);
  const { db } = requireFirebase();
  const profilesRef = collection(db, 'profiles');
  const q = prefix
    ? query(profilesRef, orderBy('handle'), startAt(prefix), endAt(`${prefix}\uf8ff`), limit(15))
    : query(profilesRef, orderBy('handle'), limit(15));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as PublicPlayerProfile);
}

export async function signUpAndCreateProfile(input: SignUpInput): Promise<{
  user: User;
  profile: UserProfile;
}> {
  const { auth, db } = requireFirebase();

  const emailErr = validateEmail(input.email);
  if (emailErr) throw new Error(emailErr);

  const passErr = validatePassword(input.password);
  if (passErr) throw new Error(passErr);

  const validated = validateProfileInput(input.profile);
  if (!validated.ok) {
    const firstErr = Object.values(validated.errors)[0] ?? 'Check your profile details.';
    throw new Error(firstErr);
  }

  const email = input.email.trim().toLowerCase();
  const { cleaned } = validated;

  // Pre-check handle availability before creating an Auth account
  const available = await isHandleAvailable(cleaned.handle);
  if (!available) {
    throw new Error(`Handle @${cleaned.handle} is already taken.`);
  }

  const cred = await createUserWithEmailAndPassword(auth, email, input.password);
  const user = cred.user;
  const now = new Date().toISOString();
  const stats = buildPublicStatsSummary(input.localState);

  const profileDoc: UserProfile = {
    uid: user.uid,
    email,
    handle: cleaned.handle,
    displayName: cleaned.displayName,
    pdgaNumber: cleaned.pdgaNumber,
    homeCourse: cleaned.homeCourse,
    throwHand: cleaned.throwHand,
    distanceUnit: cleaned.distanceUnit,
    bio: cleaned.bio,
    avatarColor: cleaned.avatarColor,
    avatarDataUrl: cleaned.avatarDataUrl,
    isPublic: cleaned.isPublic,
    createdAt: now,
    updatedAt: now,
    lastBackupAt: null,
  };

  const publicCard: PublicPlayerProfile = {
    uid: user.uid,
    handle: cleaned.handle,
    displayName: cleaned.displayName,
    pdgaNumber: cleaned.pdgaNumber,
    homeCourse: cleaned.homeCourse,
    throwHand: cleaned.throwHand,
    bio: cleaned.bio,
    avatarColor: cleaned.avatarColor,
    avatarDataUrl: cleaned.avatarDataUrl,
    stats,
    updatedAt: now,
  };

  try {
    await runTransaction(db, async (tx) => {
      const handleRef = doc(db, 'handles', cleaned.handle);
      const handleSnap = await tx.get(handleRef);
      if (handleSnap.exists()) {
        throw new Error(`Handle @${cleaned.handle} is already taken.`);
      }

      tx.set(handleRef, {
        uid: user.uid,
        createdAt: now,
      });
      tx.set(doc(db, 'users', user.uid), profileDoc);
      if (cleaned.isPublic) {
        tx.set(doc(db, 'profiles', cleaned.handle), publicCard);
      }
    });
  } catch (err) {
    // Clean up orphaned Auth account if the handle reservation raced and lost
    try {
      await deleteUser(user);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }

  try {
    await updateAuthProfile(user, { displayName: cleaned.displayName });
  } catch {
    // Non-fatal: Firestore profile is authoritative
  }

  return { user, profile: profileDoc };
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: User; profile: UserProfile | null }> {
  const { auth } = requireFirebase();
  const emailErr = validateEmail(email);
  if (emailErr) throw new Error(emailErr);
  if (!password) throw new Error('Password is required.');

  const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  const profile = await fetchMyProfile(cred.user.uid);
  return { user: cred.user, profile };
}

export async function sendResetPassword(email: string): Promise<void> {
  const { auth } = requireFirebase();
  const emailErr = validateEmail(email);
  if (emailErr) throw new Error(emailErr);
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function signOutAccount(): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  await signOut(services.auth);
}

/**
 * Ensures an authenticated Firebase Auth user without a Firestore doc (rare interrupted signup)
 * can finish creating their uFree profile document cleanly.
 */
export async function completeMissingProfile(
  user: User,
  input: ProfileFormInput,
  localState: OpenFlightState
): Promise<UserProfile> {
  const { db } = requireFirebase();
  const validated = validateProfileInput(input);
  if (!validated.ok) {
    throw new Error(Object.values(validated.errors)[0] ?? 'Check your profile details.');
  }

  const { cleaned } = validated;
  const now = new Date().toISOString();
  const email = (user.email ?? '').trim().toLowerCase();
  const stats = buildPublicStatsSummary(localState);

  const profileDoc: UserProfile = {
    uid: user.uid,
    email,
    handle: cleaned.handle,
    displayName: cleaned.displayName,
    pdgaNumber: cleaned.pdgaNumber,
    homeCourse: cleaned.homeCourse,
    throwHand: cleaned.throwHand,
    distanceUnit: cleaned.distanceUnit,
    bio: cleaned.bio,
    avatarColor: cleaned.avatarColor,
    avatarDataUrl: cleaned.avatarDataUrl,
    isPublic: cleaned.isPublic,
    createdAt: now,
    updatedAt: now,
    lastBackupAt: null,
  };

  const publicCard: PublicPlayerProfile = {
    uid: user.uid,
    handle: cleaned.handle,
    displayName: cleaned.displayName,
    pdgaNumber: cleaned.pdgaNumber,
    homeCourse: cleaned.homeCourse,
    throwHand: cleaned.throwHand,
    bio: cleaned.bio,
    avatarColor: cleaned.avatarColor,
    avatarDataUrl: cleaned.avatarDataUrl,
    stats,
    updatedAt: now,
  };

  await runTransaction(db, async (tx) => {
    const handleRef = doc(db, 'handles', cleaned.handle);
    const handleSnap = await tx.get(handleRef);
    if (handleSnap.exists() && handleSnap.data().uid !== user.uid) {
      throw new Error(`Handle @${cleaned.handle} is already taken.`);
    }
    if (!handleSnap.exists()) {
      tx.set(handleRef, { uid: user.uid, createdAt: now });
    }
    tx.set(doc(db, 'users', user.uid), profileDoc);
    if (cleaned.isPublic) {
      tx.set(doc(db, 'profiles', cleaned.handle), publicCard);
    }
  });

  return profileDoc;
}

export async function updateMyProfile(
  current: UserProfile,
  input: ProfileFormInput,
  localState: OpenFlightState
): Promise<UserProfile> {
  const { auth, db } = requireFirebase();
  const validated = validateProfileInput(input);
  if (!validated.ok) {
    throw new Error(Object.values(validated.errors)[0] ?? 'Check your profile details.');
  }

  const { cleaned } = validated;
  const now = new Date().toISOString();
  const oldHandle = current.handle;
  const handleChanged = cleaned.handle !== oldHandle;
  const stats = buildPublicStatsSummary(localState);

  const nextProfile: UserProfile = {
    ...current,
    handle: cleaned.handle,
    displayName: cleaned.displayName,
    pdgaNumber: cleaned.pdgaNumber,
    homeCourse: cleaned.homeCourse,
    throwHand: cleaned.throwHand,
    distanceUnit: cleaned.distanceUnit,
    bio: cleaned.bio,
    avatarColor: cleaned.avatarColor,
    avatarDataUrl: cleaned.avatarDataUrl,
    isPublic: cleaned.isPublic,
    updatedAt: now,
  };

  const publicCard: PublicPlayerProfile = {
    uid: current.uid,
    handle: cleaned.handle,
    displayName: cleaned.displayName,
    pdgaNumber: cleaned.pdgaNumber,
    homeCourse: cleaned.homeCourse,
    throwHand: cleaned.throwHand,
    bio: cleaned.bio,
    avatarColor: cleaned.avatarColor,
    avatarDataUrl: cleaned.avatarDataUrl,
    stats,
    updatedAt: now,
  };

  await runTransaction(db, async (tx) => {
    const newHandleRef = doc(db, 'handles', cleaned.handle);
    const oldHandleRef = doc(db, 'handles', oldHandle);
    const oldPublicRef = doc(db, 'profiles', oldHandle);
    const newPublicRef = doc(db, 'profiles', cleaned.handle);

    if (handleChanged) {
      const newHandleSnap = await tx.get(newHandleRef);
      if (newHandleSnap.exists() && newHandleSnap.data().uid !== current.uid) {
        throw new Error(`Handle @${cleaned.handle} is already taken.`);
      }
      if (!newHandleSnap.exists()) {
        tx.set(newHandleRef, { uid: current.uid, createdAt: now });
      }
      tx.delete(oldHandleRef);
      tx.delete(oldPublicRef);
    }

    tx.set(doc(db, 'users', current.uid), nextProfile);

    if (cleaned.isPublic) {
      tx.set(newPublicRef, publicCard);
    } else if (!handleChanged) {
      tx.delete(oldPublicRef);
    }
  });

  if (auth.currentUser) {
    try {
      await updateAuthProfile(auth.currentUser, { displayName: cleaned.displayName });
    } catch {
      // Non-fatal
    }
  }

  return nextProfile;
}

export async function refreshPublicCardStats(
  profile: UserProfile,
  localState: OpenFlightState
): Promise<void> {
  if (!profile.isPublic) return;
  const { db } = requireFirebase();
  const stats = buildPublicStatsSummary(localState);
  await updateDoc(doc(db, 'profiles', profile.handle), {
    stats,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteMyAccountAndData(profile: UserProfile): Promise<void> {
  const { auth, db } = requireFirebase();
  const user = auth.currentUser;
  if (!user || user.uid !== profile.uid) {
    throw new Error('Sign in again before deleting your account.');
  }

  // Delete user-owned Firestore documents first while auth token is valid
  await deleteDoc(doc(db, 'users', profile.uid, 'backups', 'latest')).catch(() => {});
  await deleteDoc(doc(db, 'profiles', profile.handle)).catch(() => {});
  await deleteDoc(doc(db, 'handles', profile.handle)).catch(() => {});
  await deleteDoc(doc(db, 'users', profile.uid));

  await deleteUser(user);
}
