/**
 * Security Rule Test Suite Specification for RoutineTracker
 * Covers all 12 adversarial "Dirty Dozen" payloads defined in security_spec.md.
 * Run against the Firebase Emulator Suite when `@firebase/rules-unit-testing` is installed.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actorUid: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const validRoutinePayload = (ownerId = 'userA', id = 'routine_1') => ({
  id,
  ownerId,
  title: '25-Day LinkedIn Posting Challenge',
  description: 'Publish one clear insight each weekday morning.',
  category: 'career',
  color: 'teal',
  totalSessions: 25,
  startDate: '2026-12-24',
  cadenceType: 'daily',
  intervalDays: 1,
  weekdays: [],
  reminderTime: '09:00',
  durationMinutes: 30,
  reminderLeadMinutes: 15,
  status: 'active',
  calendarEventId: '',
  calendarEventLink: '',
  completedCount: 0,
  createdAt: 'SERVER_TIMESTAMP',
  updatedAt: 'SERVER_TIMESTAMP',
});

export const dirtyDozenCases: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-Tenant Routine Read',
    operation: 'get',
    path: 'users/userA/routines/routine_1',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Owner Spoofing on Create',
    operation: 'create',
    path: 'users/userA/routines/r_spoof',
    actorUid: 'userA',
    emailVerified: true,
    payload: validRoutinePayload('userB', 'r_spoof'),
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Create',
    operation: 'create',
    path: 'users/userA/routines/r_shadow',
    actorUid: 'userA',
    emailVerified: true,
    payload: { ...validRoutinePayload('userA', 'r_shadow'), isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Update',
    operation: 'update',
    path: 'users/userA/routines/routine_1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { ...validRoutinePayload('userA', 'routine_1'), ghostField: 'pwned' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Timestamp Forgery on Create',
    operation: 'create',
    path: 'users/userA/routines/r_time',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      ...validRoutinePayload('userA', 'r_time'),
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: `users/userA/routines/${'a'.repeat(200)}`,
    actorUid: 'userA',
    emailVerified: true,
    payload: validRoutinePayload('userA', 'a'.repeat(200)),
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized Title Denial of Wallet',
    operation: 'create',
    path: 'users/userA/routines/r_big',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      ...validRoutinePayload('userA', 'r_big'),
      title: 'x'.repeat(5000),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unbounded Weekdays Array',
    operation: 'create',
    path: 'users/userA/routines/r_days',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      ...validRoutinePayload('userA', 'r_days'),
      cadenceType: 'weekdays',
      weekdays: [0, 1, 2, 3, 4, 5, 6, 0],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value Poisoning on Update',
    operation: 'update',
    path: 'users/userA/routines/routine_1',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      ...validRoutinePayload('userA', 'routine_1'),
      completedCount: 99999,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned Session Log Create',
    operation: 'create',
    path: 'users/userA/routines/nonexistent/logs/2026-12-24',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      id: '2026-12-24',
      routineId: 'nonexistent',
      ownerId: 'userA',
      date: '2026-12-24',
      sessionNumber: 1,
      note: '',
      completedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified Email Write',
    operation: 'create',
    path: 'users/userA/routines/r_unverified',
    actorUid: 'userA',
    emailVerified: false,
    payload: validRoutinePayload('userA', 'r_unverified'),
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Mutating Immutable Owner Field',
    operation: 'update',
    path: 'users/userA/routines/routine_1',
    actorUid: 'userA',
    emailVerified: true,
    payload: {
      ...validRoutinePayload('userB', 'routine_1'),
    },
    expected: 'PERMISSION_DENIED',
  },
];
