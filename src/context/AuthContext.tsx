import AsyncStorage from '@react-native-async-storage/async-storage';
import { onAuthStateChanged, User } from 'firebase/auth';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getFirebaseProjectId,
  getFirebaseServices,
  isFirebaseConfigured,
} from '../config/firebase';
import { mapFirebaseAuthError, mergeCaddyBooks } from '../engine/profileValidation';
import {
  downloadCloudBackup,
  fetchCloudBackupMeta,
  uploadCloudBackup,
} from '../services/cloudSyncService';
import {
  completeMissingProfile,
  deleteMyAccountAndData,
  fetchMyProfile,
  isGoogleSignInSupported,
  refreshPublicCardStats,
  sendResetPassword,
  signInWithEmail,
  signInWithGoogle as signInWithGoogleService,
  signOutAccount,
  signUpAndCreateProfile,
  signUpQuick as signUpQuickService,
  updateMyProfile,
} from '../services/profileService';
import { loadCaddyBook, replaceCaddyBook } from '../storage/caddyBookStorage';
import { CloudBackupMeta, ProfileFormInput, UserProfile } from '../types/models';
import { useOpenFlight } from './OpenFlightContext';

const CACHED_PROFILE_KEY = 'openflight:v1:profile_cache';

interface AuthContextValue {
  configured: boolean;
  projectId: string | null;
  googleSignInSupported: boolean;
  authLoading: boolean;
  busy: boolean;
  user: User | null;
  profile: UserProfile | null;
  backupMeta: CloudBackupMeta | null;
  signUp: (
    email: string,
    password: string,
    form: ProfileFormInput
  ) => Promise<{ ok: boolean; message: string }>;
  signUpQuick: (
    displayName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; message: string }>;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  signInWithGoogle: () => Promise<{
    ok: boolean;
    message: string;
    needsProfileSetup?: boolean;
  }>;
  completeProfile: (form: ProfileFormInput) => Promise<{ ok: boolean; message: string }>;
  saveProfile: (form: ProfileFormInput) => Promise<{ ok: boolean; message: string }>;
  quickUpdateAvatar: (
    avatarDataUrl: string | null
  ) => Promise<{ ok: boolean; message: string }>;
  syncPublicStats: () => Promise<{ ok: boolean; message: string }>;
  backupNow: () => Promise<{ ok: boolean; message: string }>;
  restoreFromCloud: () => Promise<{ ok: boolean; message: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<{ ok: boolean; message: string }>;
  refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function cacheProfile(profile: UserProfile | null): Promise<void> {
  try {
    if (!profile) {
      await AsyncStorage.removeItem(CACHED_PROFILE_KEY);
    } else {
      await AsyncStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Non-fatal
  }
}

async function loadCachedProfile(): Promise<UserProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, updateSettings, mergeCloudState } = useOpenFlight();
  const configured = isFirebaseConfigured();
  const projectId = getFirebaseProjectId();
  const googleSignInSupported = isGoogleSignInSupported();

  const [authLoading, setAuthLoading] = useState(configured);
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [backupMeta, setBackupMeta] = useState<CloudBackupMeta | null>(null);

  const applyProfileLocally = useCallback(
    (p: UserProfile) => {
      updateSettings({
        primaryPlayerName: p.displayName,
        throwHand: p.throwHand,
        distanceUnit: p.distanceUnit,
      });
    },
    [updateSettings]
  );

  useEffect(() => {
    let active = true;
    loadCachedProfile().then((cached) => {
      if (active && cached) {
        setProfile((prev) => prev ?? cached);
      }
    });

    const services = getFirebaseServices();
    if (!services) {
      setAuthLoading(false);
      return () => {
        active = false;
      };
    }

    const unsubscribe = onAuthStateChanged(services.auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setBackupMeta(null);
        await cacheProfile(null);
        setAuthLoading(false);
        return;
      }

      try {
        const [remoteProfile, meta] = await Promise.all([
          fetchMyProfile(nextUser.uid),
          fetchCloudBackupMeta(nextUser.uid).catch(() => null),
        ]);
        if (!active) return;
        setProfile(remoteProfile);
        setBackupMeta(meta);
        await cacheProfile(remoteProfile);
      } catch {
        // Offline — keep cached profile so user can view handle & stats
      } finally {
        if (active) setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const refreshAccount = useCallback(async () => {
    if (!user) return;
    try {
      const [remoteProfile, meta] = await Promise.all([
        fetchMyProfile(user.uid),
        fetchCloudBackupMeta(user.uid).catch(() => null),
      ]);
      setProfile(remoteProfile);
      setBackupMeta(meta);
      await cacheProfile(remoteProfile);
    } catch {
      // Non-fatal offline
    }
  }, [user]);

  const signUp = useCallback(
    async (email: string, password: string, form: ProfileFormInput) => {
      setBusy(true);
      try {
        const res = await signUpAndCreateProfile({
          email,
          password,
          profile: form,
          localState: state,
        });
        setUser(res.user);
        setProfile(res.profile);
        await cacheProfile(res.profile);
        applyProfileLocally(res.profile);
        return {
          ok: true,
          message: `Profile @${res.profile.handle} created and stored on server.`,
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      } finally {
        setBusy(false);
      }
    },
    [state, applyProfileLocally]
  );

  const signUpQuick = useCallback(
    async (displayName: string, email: string, password: string) => {
      setBusy(true);
      try {
        const res = await signUpQuickService({
          displayName,
          email,
          password,
          localState: state,
        });
        setUser(res.user);
        setProfile(res.profile);
        await cacheProfile(res.profile);
        applyProfileLocally(res.profile);
        return {
          ok: true,
          message: `Welcome! @${res.profile.handle} is ready. Customize anytime in Edit.`,
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      } finally {
        setBusy(false);
      }
    },
    [state, applyProfileLocally]
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      setBusy(true);
      try {
        const res = await signInWithEmail(email, password);
        setUser(res.user);
        setProfile(res.profile);
        await cacheProfile(res.profile);
        if (res.profile) {
          applyProfileLocally(res.profile);
        }
        const meta = await fetchCloudBackupMeta(res.user.uid).catch(() => null);
        setBackupMeta(meta);
        return {
          ok: true,
          message: res.profile
            ? `Signed in as @${res.profile.handle}.`
            : 'Signed in. Finish creating your player profile.',
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      } finally {
        setBusy(false);
      }
    },
    [applyProfileLocally]
  );

  const signInWithGoogle = useCallback(async () => {
    setBusy(true);
    try {
      const res = await signInWithGoogleService(state);
      setUser(res.user);
      setProfile(res.profile);
      await cacheProfile(res.profile);
      applyProfileLocally(res.profile);
      const meta = await fetchCloudBackupMeta(res.user.uid).catch(() => null);
      setBackupMeta(meta);
      return {
        ok: true,
        message: res.wasCreated
          ? `Welcome! @${res.profile.handle} is ready. Customize anytime in Edit.`
          : `Signed in as @${res.profile.handle}.`,
        needsProfileSetup: !res.profile,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    } finally {
      setBusy(false);
    }
  }, [state, applyProfileLocally]);

  const completeProfile = useCallback(
    async (form: ProfileFormInput) => {
      if (!user) return { ok: false, message: 'Sign in first.' };
      setBusy(true);
      try {
        const created = await completeMissingProfile(user, form, state);
        setProfile(created);
        await cacheProfile(created);
        applyProfileLocally(created);
        return { ok: true, message: `Profile @${created.handle} saved to server.` };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      } finally {
        setBusy(false);
      }
    },
    [user, state, applyProfileLocally]
  );

  const saveProfile = useCallback(
    async (form: ProfileFormInput) => {
      if (!profile) return { ok: false, message: 'No active profile to update.' };
      setBusy(true);
      try {
        const updated = await updateMyProfile(profile, form, state);
        setProfile(updated);
        await cacheProfile(updated);
        applyProfileLocally(updated);
        return { ok: true, message: `Profile @${updated.handle} updated on server.` };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      } finally {
        setBusy(false);
      }
    },
    [profile, state, applyProfileLocally]
  );

  const quickUpdateAvatar = useCallback(
    async (avatarDataUrl: string | null) => {
      if (!profile) return { ok: false, message: 'No active profile to update.' };
      setBusy(true);
      try {
        const form: ProfileFormInput = {
          handle: profile.handle,
          displayName: profile.displayName,
          pdgaNumber: profile.pdgaNumber ? String(profile.pdgaNumber) : null,
          homeCourse: profile.homeCourse,
          throwHand: profile.throwHand,
          distanceUnit: profile.distanceUnit,
          bio: profile.bio,
          avatarColor: profile.avatarColor,
          avatarDataUrl,
          isPublic: profile.isPublic,
        };
        const updated = await updateMyProfile(profile, form, state);
        setProfile(updated);
        await cacheProfile(updated);
        return {
          ok: true,
          message: avatarDataUrl
            ? 'Profile photo saved to server.'
            : 'Profile photo removed.',
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      } finally {
        setBusy(false);
      }
    },
    [profile, state]
  );

  const syncPublicStats = useCallback(async () => {
    if (!profile) return { ok: false, message: 'Sign in to refresh public stats.' };
    if (!profile.isPublic) {
      return { ok: false, message: 'Enable Public Player Card to publish stats.' };
    }
    setBusy(true);
    try {
      await refreshPublicCardStats(profile, state);
      return { ok: true, message: 'Public player card stats refreshed.' };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    } finally {
      setBusy(false);
    }
  }, [profile, state]);

  const backupNow = useCallback(async () => {
    if (!profile) return { ok: false, message: 'Sign in to back up to the server.' };
    setBusy(true);
    try {
      const caddyBook = await loadCaddyBook();
      const meta = await uploadCloudBackup(profile, state, caddyBook);
      setBackupMeta(meta);
      const updatedProfile: UserProfile = {
        ...profile,
        lastBackupAt: meta.updatedAt,
        updatedAt: meta.updatedAt,
      };
      setProfile(updatedProfile);
      await cacheProfile(updatedProfile);
      if (profile.isPublic) {
        await refreshPublicCardStats(updatedProfile, state).catch(() => {});
      }
      return {
        ok: true,
        message: `Backed up ${meta.counts.rounds} round(s), ${meta.counts.courses} course(s), and ${meta.counts.bag} disc(s) (${Math.max(1, Math.round(meta.bytes / 1024))} KB).`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    } finally {
      setBusy(false);
    }
  }, [profile, state]);

  const restoreFromCloud = useCallback(async () => {
    if (!user) return { ok: false, message: 'Sign in to restore from the server.' };
    setBusy(true);
    try {
      const result = await downloadCloudBackup(user.uid);
      mergeCloudState(result.state);
      const localBook = await loadCaddyBook();
      const mergedBook = mergeCaddyBooks(localBook, result.caddyBook);
      await replaceCaddyBook(mergedBook);
      setBackupMeta(result.meta);
      return {
        ok: true,
        message: `Merged backup from ${result.meta.deviceLabel} (${result.meta.counts.rounds} rounds, ${result.meta.counts.courses} courses checked).`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    } finally {
      setBusy(false);
    }
  }, [user, mergeCloudState]);

  const resetPassword = useCallback(async (email: string) => {
    setBusy(true);
    try {
      await sendResetPassword(email);
      return {
        ok: true,
        message: 'Password reset link sent if an account exists for that email.',
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      await signOutAccount();
      setUser(null);
      setProfile(null);
      setBackupMeta(null);
      await cacheProfile(null);
    } finally {
      setBusy(false);
    }
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!profile) return { ok: false, message: 'No active profile to delete.' };
    setBusy(true);
    try {
      await deleteMyAccountAndData(profile);
      setUser(null);
      setProfile(null);
      setBackupMeta(null);
      await cacheProfile(null);
      return {
        ok: true,
        message: 'Account and server data deleted. Local scorecards remain on this device.',
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    } finally {
      setBusy(false);
    }
  }, [profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      projectId,
      googleSignInSupported,
      authLoading,
      busy,
      user,
      profile,
      backupMeta,
      signUp,
      signUpQuick,
      signIn,
      signInWithGoogle,
      completeProfile,
      saveProfile,
      quickUpdateAvatar,
      syncPublicStats,
      backupNow,
      restoreFromCloud,
      resetPassword,
      signOut,
      deleteAccount,
      refreshAccount,
    }),
    [
      configured,
      projectId,
      googleSignInSupported,
      authLoading,
      busy,
      user,
      profile,
      backupMeta,
      signUp,
      signUpQuick,
      signIn,
      signInWithGoogle,
      completeProfile,
      saveProfile,
      quickUpdateAvatar,
      syncPublicStats,
      backupNow,
      restoreFromCloud,
      resetPassword,
      signOut,
      deleteAccount,
      refreshAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
