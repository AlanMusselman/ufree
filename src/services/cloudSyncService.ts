import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { getFirebaseServices } from '../config/firebase';
import {
  buildCloudBackupEnvelope,
  parseAndValidateBackupPayload,
  utf8ByteLength,
} from '../engine/profileValidation';
import { CaddyBookStore } from '../storage/caddyBookStorage';
import {
  CloudBackupDocument,
  CloudBackupMeta,
  OpenFlightState,
  UserProfile,
} from '../types/models';

function getDeviceLabel(): string {
  if (Platform.OS === 'web') return 'Web Browser';
  if (Platform.OS === 'ios') return 'iOS Device';
  if (Platform.OS === 'android') return 'Android Device';
  return 'uFree Device';
}

function requireDb() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Firebase server is not configured yet. Add EXPO_PUBLIC_FIREBASE_* values in .env.'
    );
  }
  return services.db;
}

export async function fetchCloudBackupMeta(uid: string): Promise<CloudBackupMeta | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'users', uid, 'backups', 'latest'));
  if (!snap.exists()) return null;
  const data = snap.data() as CloudBackupDocument;
  return {
    schemaVersion: data.schemaVersion,
    updatedAt: data.updatedAt,
    deviceLabel: data.deviceLabel,
    counts: data.counts,
    bytes: utf8ByteLength(data.payloadJson ?? ''),
  };
}

export async function uploadCloudBackup(
  profile: UserProfile,
  localState: OpenFlightState,
  caddyBook: CaddyBookStore
): Promise<CloudBackupMeta> {
  const db = requireDb();
  const now = new Date().toISOString();
  const built = buildCloudBackupEnvelope(
    localState,
    caddyBook,
    profile.uid,
    getDeviceLabel(),
    now
  );

  if (!built.ok || !built.doc) {
    throw new Error(built.error ?? 'Could not build cloud backup.');
  }

  await setDoc(doc(db, 'users', profile.uid, 'backups', 'latest'), built.doc);
  await updateDoc(doc(db, 'users', profile.uid), {
    lastBackupAt: now,
    updatedAt: now,
  });

  return {
    schemaVersion: built.doc.schemaVersion,
    updatedAt: built.doc.updatedAt,
    deviceLabel: built.doc.deviceLabel,
    counts: built.doc.counts,
    bytes: built.bytes,
  };
}

export async function downloadCloudBackup(uid: string): Promise<{
  state: OpenFlightState;
  caddyBook: CaddyBookStore;
  meta: CloudBackupMeta;
}> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'users', uid, 'backups', 'latest'));
  if (!snap.exists()) {
    throw new Error('No cloud backup found for this account yet.');
  }
  const data = snap.data() as CloudBackupDocument;
  const parsed = parseAndValidateBackupPayload(data.payloadJson);
  if (!parsed.ok || !parsed.state) {
    throw new Error(parsed.error ?? 'Invalid cloud backup.');
  }
  return {
    state: parsed.state,
    caddyBook: parsed.caddyBook ?? {},
    meta: {
      schemaVersion: data.schemaVersion,
      updatedAt: data.updatedAt,
      deviceLabel: data.deviceLabel,
      counts: data.counts,
      bytes: utf8ByteLength(data.payloadJson),
    },
  };
}
