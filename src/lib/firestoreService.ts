import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Routine,
  RoutineDraft,
  RoutineStatus,
  SCHEMA_LIMITS,
  SessionLog,
  UserPreferences,
} from '../types/routine';
import { generateSafeId, getLocalTimezone } from '../utils/schedule';
import { db, handleFirestoreError, OperationType } from './firebase';

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number(value));
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeWeekdays(days: number[]): number[] {
  const unique = [...new Set(days.map((d) => Math.round(d)).filter((d) => d >= 0 && d <= 6))];
  return unique.sort((a, b) => a - b).slice(0, SCHEMA_LIMITS.WEEKDAYS_MAX);
}

function sanitizeDraft(draft: RoutineDraft): RoutineDraft {
  const title = draft.title.trim().slice(0, SCHEMA_LIMITS.TITLE_MAX);
  const description = draft.description.trim().slice(0, SCHEMA_LIMITS.DESCRIPTION_MAX);
  const totalSessions = clampInt(
    draft.totalSessions,
    SCHEMA_LIMITS.TOTAL_SESSIONS_MIN,
    SCHEMA_LIMITS.TOTAL_SESSIONS_MAX
  );
  const intervalDays =
    draft.cadenceType === 'interval'
      ? clampInt(draft.intervalDays, SCHEMA_LIMITS.INTERVAL_DAYS_MIN, SCHEMA_LIMITS.INTERVAL_DAYS_MAX)
      : 1;
  const weekdays = draft.cadenceType === 'weekdays' ? sanitizeWeekdays(draft.weekdays) : [];
  const durationMinutes = clampInt(
    draft.durationMinutes,
    SCHEMA_LIMITS.DURATION_MIN,
    SCHEMA_LIMITS.DURATION_MAX
  );
  const reminderLeadMinutes = clampInt(
    draft.reminderLeadMinutes,
    SCHEMA_LIMITS.LEAD_MINUTES_MIN,
    SCHEMA_LIMITS.LEAD_MINUTES_MAX
  );
  const reminderTime = /^[0-2][0-9]:[0-5][0-9]$/.test(draft.reminderTime)
    ? draft.reminderTime
    : '08:00';

  return {
    title,
    description,
    category: draft.category,
    color: draft.color,
    totalSessions,
    startDate: draft.startDate,
    cadenceType: draft.cadenceType,
    intervalDays,
    weekdays,
    reminderTime,
    durationMinutes,
    reminderLeadMinutes,
  };
}

// --- Preferences ---
export async function getUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserPreferences;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  uid: string,
  updates: Pick<UserPreferences, 'notificationsEnabled' | 'defaultLeadMinutes' | 'timezone'>,
  exists: boolean
): Promise<UserPreferences> {
  const path = `users/${uid}`;
  const cleanLead = clampInt(
    updates.defaultLeadMinutes,
    SCHEMA_LIMITS.LEAD_MINUTES_MIN,
    SCHEMA_LIMITS.LEAD_MINUTES_MAX
  );
  const cleanTz = (updates.timezone || getLocalTimezone()).trim().slice(0, SCHEMA_LIMITS.TIMEZONE_MAX);

  try {
    if (!exists) {
      const payload = {
        userId: uid,
        notificationsEnabled: Boolean(updates.notificationsEnabled),
        defaultLeadMinutes: cleanLead,
        timezone: cleanTz,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', uid), payload);
    } else {
      await updateDoc(doc(db, 'users', uid), {
        notificationsEnabled: Boolean(updates.notificationsEnabled),
        defaultLeadMinutes: cleanLead,
        timezone: cleanTz,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      userId: uid,
      notificationsEnabled: Boolean(updates.notificationsEnabled),
      defaultLeadMinutes: cleanLead,
      timezone: cleanTz,
    };
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// --- Routines ---
export function subscribeUserRoutines(
  uid: string,
  onData: (routines: Routine[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/routines`;
  const q = query(collection(db, 'users', uid, 'routines'), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as Routine);
      items.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.reminderTime.localeCompare(b.reminderTime));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createRoutine(uid: string, draft: RoutineDraft): Promise<Routine> {
  const clean = sanitizeDraft(draft);
  const id = generateSafeId('rt');
  const path = `users/${uid}/routines/${id}`;

  const docData = {
    id,
    ownerId: uid,
    ...clean,
    status: 'active' as RoutineStatus,
    calendarEventId: '',
    calendarEventLink: '',
    completedCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'routines', id), docData);
    return { ...docData, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRoutineConfig(
  uid: string,
  routineId: string,
  draft: RoutineDraft
): Promise<void> {
  const clean = sanitizeDraft(draft);
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'routines', routineId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoutineStatus(
  uid: string,
  routineId: string,
  status: RoutineStatus
): Promise<void> {
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'routines', routineId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoutineCalendarLink(
  uid: string,
  routineId: string,
  calendarEventId: string,
  calendarEventLink: string
): Promise<void> {
  const path = `users/${uid}/routines/${routineId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'routines', routineId), {
      calendarEventId: calendarEventId.slice(0, SCHEMA_LIMITS.CALENDAR_EVENT_ID_MAX),
      calendarEventLink: calendarEventLink.slice(0, SCHEMA_LIMITS.CALENDAR_EVENT_LINK_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoutineWithLogs(uid: string, routineId: string): Promise<void> {
  const logsPath = `users/${uid}/routines/${routineId}/logs`;
  const routinePath = `users/${uid}/routines/${routineId}`;
  try {
    const q = query(
      collection(db, 'users', uid, 'routines', routineId, 'logs'),
      where('ownerId', '==', uid),
      limit(400)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      for (const logDoc of snap.docs) {
        batch.delete(logDoc.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'routines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${logsPath} -> ${routinePath}`);
  }
}

// --- Session Logs ---
export async function getRoutineLogs(uid: string, routineId: string): Promise<SessionLog[]> {
  const path = `users/${uid}/routines/${routineId}/logs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'routines', routineId, 'logs'),
      where('ownerId', '==', uid),
      limit(400)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SessionLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function completeRoutineSession(
  uid: string,
  routine: Routine,
  date: string,
  sessionNumber: number,
  note: string,
  currentCompletedCount: number
): Promise<SessionLog> {
  const logPath = `users/${uid}/routines/${routine.id}/logs/${date}`;
  const routineRef = doc(db, 'users', uid, 'routines', routine.id);
  const logRef = doc(db, 'users', uid, 'routines', routine.id, 'logs', date);

  const cleanNote = note.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX);
  const cleanSessionNumber = clampInt(sessionNumber, 1, routine.totalSessions);
  const nextCount = clampInt(currentCompletedCount + 1, 0, routine.totalSessions);
  const nextStatus: RoutineStatus = nextCount >= routine.totalSessions ? 'completed' : routine.status;

  try {
    const batch = writeBatch(db);
    batch.set(logRef, {
      id: date,
      routineId: routine.id,
      ownerId: uid,
      date,
      sessionNumber: cleanSessionNumber,
      note: cleanNote,
      completedAt: serverTimestamp(),
    });
    batch.update(routineRef, {
      completedCount: nextCount,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: date,
      routineId: routine.id,
      ownerId: uid,
      date,
      sessionNumber: cleanSessionNumber,
      note: cleanNote,
      completedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, logPath);
  }
}

export async function uncompleteRoutineSession(
  uid: string,
  routine: Routine,
  date: string,
  currentCompletedCount: number
): Promise<void> {
  const logPath = `users/${uid}/routines/${routine.id}/logs/${date}`;
  const routineRef = doc(db, 'users', uid, 'routines', routine.id);
  const logRef = doc(db, 'users', uid, 'routines', routine.id, 'logs', date);

  const nextCount = clampInt(currentCompletedCount - 1, 0, routine.totalSessions);
  const nextStatus: RoutineStatus =
    routine.status === 'completed' && nextCount < routine.totalSessions ? 'active' : routine.status;

  try {
    const batch = writeBatch(db);
    batch.delete(logRef);
    batch.update(routineRef, {
      completedCount: nextCount,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, logPath);
  }
}

export async function updateSessionNote(
  uid: string,
  routineId: string,
  date: string,
  note: string
): Promise<void> {
  const logPath = `users/${uid}/routines/${routineId}/logs/${date}`;
  const cleanNote = note.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX);
  try {
    await updateDoc(doc(db, 'users', uid, 'routines', routineId, 'logs', date), {
      note: cleanNote,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, logPath);
  }
}
