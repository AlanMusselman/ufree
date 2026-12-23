import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp, FirebaseOptions, getApps, initializeApp } from 'firebase/app';
import * as firebaseAuth from 'firebase/auth';
import { Auth, connectAuthEmulator, getAuth, initializeAuth, Persistence } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  Firestore,
  getFirestore,
} from 'firebase/firestore';
import { Platform } from 'react-native';

export interface FirebaseEnvConfig extends FirebaseOptions {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const rawConfig: FirebaseEnvConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || undefined,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || undefined,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    rawConfig.apiKey.trim() &&
      rawConfig.authDomain.trim() &&
      rawConfig.projectId.trim() &&
      rawConfig.appId.trim()
  );
}

export function getFirebaseProjectId(): string | null {
  return isFirebaseConfigured() ? rawConfig.projectId.trim() : null;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let emulatorsConnected = false;

function shouldUseEmulator(): boolean {
  return process.env.EXPO_PUBLIC_FIREBASE_USE_EMULATOR === 'true';
}

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  if (!isFirebaseConfigured()) {
    return null;
  }

  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(rawConfig);
  }

  if (!cachedAuth) {
    if (Platform.OS === 'web') {
      cachedAuth = getAuth(cachedApp);
    } else {
      const rnPersistenceFactory = (
        firebaseAuth as unknown as {
          getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
        }
      ).getReactNativePersistence;
      if (typeof rnPersistenceFactory === 'function') {
        try {
          cachedAuth = initializeAuth(cachedApp, {
            persistence: rnPersistenceFactory(AsyncStorage),
          });
        } catch {
          cachedAuth = getAuth(cachedApp);
        }
      } else {
        cachedAuth = getAuth(cachedApp);
      }
    }
  }

  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }

  if (shouldUseEmulator() && !emulatorsConnected) {
    emulatorsConnected = true;
    const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
    try {
      connectAuthEmulator(cachedAuth, `http://${host}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(cachedDb, host, 8080);
    } catch {
      // Already connected during fast refresh
    }
  }

  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}
