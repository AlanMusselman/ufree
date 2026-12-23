import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseServices } from '../config/firebase';
import {
  buildLiveRoomDocument,
  generateRoomCode,
  LiveRoomDoc,
  LiveRoomStatus,
  normalizeRoomCode,
} from '../engine/liveRoomEngine';
import { Round } from '../types/models';

function requireDb() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Firebase server is not configured. Configure .env to use Live Rooms.'
    );
  }
  return services;
}

export async function createLiveRoom(
  round: Round,
  opts: {
    hostUid: string;
    hostName: string;
    allowAnyoneScore: boolean;
    currentHole: number;
  }
): Promise<LiveRoomDoc> {
  const { db } = requireDb();

  // Retry code generation if an active room collision occurs
  let code = generateRoomCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const existing = await getDoc(doc(db, 'liveRounds', code));
    if (!existing.exists()) break;
    code = generateRoomCode();
  }

  const built = buildLiveRoomDocument(round, {
    code,
    hostUid: opts.hostUid,
    hostName: opts.hostName,
    allowAnyoneScore: opts.allowAnyoneScore,
    currentHole: opts.currentHole,
    status: 'live',
  });

  if (!built.ok || !built.doc) {
    throw new Error(built.error ?? 'Could not create live scorecard room.');
  }

  await setDoc(doc(db, 'liveRounds', built.doc.code), built.doc);
  return built.doc;
}

export async function syncHostRoundToLiveRoom(
  code: string,
  round: Round,
  currentHole: number,
  opts: {
    hostUid: string;
    hostName: string;
    allowAnyoneScore: boolean;
    status?: LiveRoomStatus;
  }
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  const built = buildLiveRoomDocument(round, {
    code,
    hostUid: opts.hostUid,
    hostName: opts.hostName,
    allowAnyoneScore: opts.allowAnyoneScore,
    currentHole,
    status: opts.status ?? 'live',
  });
  if (!built.ok || !built.doc) return;

  await updateDoc(doc(services.db, 'liveRounds', built.doc.code), {
    courseId: built.doc.courseId,
    courseName: built.doc.courseName,
    layoutId: built.doc.layoutId,
    layoutName: built.doc.layoutName,
    gameMode: built.doc.gameMode,
    status: built.doc.status,
    allowAnyoneScore: built.doc.allowAnyoneScore,
    currentHole: built.doc.currentHole,
    updatedAt: built.doc.updatedAt,
    roundJson: built.doc.roundJson,
  });
}

export async function updateLiveRoomScore(
  code: string,
  nextRound: Round,
  currentHole: number
): Promise<void> {
  const { db } = requireDb();
  const normalized = normalizeRoomCode(code);
  const now = new Date().toISOString();
  const holeCount = Math.max(1, nextRound.players[0]?.holes.length ?? 18);
  const safeHole = Math.max(1, Math.min(Math.min(36, holeCount), Math.round(currentHole || 1)));

  await updateDoc(doc(db, 'liveRounds', normalized), {
    currentHole: safeHole,
    updatedAt: now,
    roundJson: JSON.stringify(nextRound),
  });
}

export async function toggleLiveRoomOpenScoring(
  code: string,
  allowAnyoneScore: boolean
): Promise<void> {
  const { db } = requireDb();
  await updateDoc(doc(db, 'liveRounds', normalizeRoomCode(code)), {
    allowAnyoneScore: Boolean(allowAnyoneScore),
    updatedAt: new Date().toISOString(),
  });
}

export async function closeLiveRoom(code: string, finalRound?: Round): Promise<void> {
  const { db } = requireDb();
  const patch: Record<string, unknown> = {
    status: 'finished',
    updatedAt: new Date().toISOString(),
  };
  if (finalRound) {
    patch.roundJson = JSON.stringify(finalRound);
  }
  await updateDoc(doc(db, 'liveRounds', normalizeRoomCode(code)), patch);
}

export async function deleteLiveRoom(code: string): Promise<void> {
  const { db } = requireDb();
  await deleteDoc(doc(db, 'liveRounds', normalizeRoomCode(code)));
}

export function subscribeToLiveRoom(
  code: string,
  onData: (room: LiveRoomDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services) {
    onData(null);
    return () => {};
  }
  const normalized = normalizeRoomCode(code);
  return onSnapshot(
    doc(services.db, 'liveRounds', normalized),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as LiveRoomDoc);
    },
    (err) => {
      onError?.(err);
    }
  );
}
