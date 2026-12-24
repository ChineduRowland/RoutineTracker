export type RoutineCategory =
  | 'career'
  | 'faith'
  | 'fitness'
  | 'study'
  | 'creative'
  | 'personal';

export type RoutineColor = 'teal' | 'indigo' | 'amber' | 'rose' | 'slate' | 'cyan';

export type CadenceType = 'daily' | 'interval' | 'weekdays';

export type RoutineStatus = 'active' | 'paused' | 'completed';

export type AppView = 'today' | 'routines' | 'calendar' | 'reminders';

/**
 * Verbatim validation constants synchronized with firebase-blueprint.json
 * and firestore.rules.
 */
export const SCHEMA_LIMITS = {
  ID_MAX: 128,
  TITLE_MIN: 1,
  TITLE_MAX: 80,
  DESCRIPTION_MAX: 400,
  TOTAL_SESSIONS_MIN: 1,
  TOTAL_SESSIONS_MAX: 365,
  INTERVAL_DAYS_MIN: 1,
  INTERVAL_DAYS_MAX: 30,
  WEEKDAYS_MAX: 7,
  DURATION_MIN: 5,
  DURATION_MAX: 480,
  LEAD_MINUTES_MIN: 0,
  LEAD_MINUTES_MAX: 1440,
  NOTE_MAX: 500,
  TIMEZONE_MAX: 100,
  CALENDAR_EVENT_ID_MAX: 256,
  CALENDAR_EVENT_LINK_MAX: 512,
} as const;

export const SCHEMA_PATTERNS = {
  ID: /^[a-zA-Z0-9_\-]+$/,
  DATE: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  TIME: /^[0-2][0-9]:[0-5][0-9]$/,
} as const;

export interface UserPreferences {
  userId: string;
  notificationsEnabled: boolean;
  defaultLeadMinutes: number;
  timezone: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Routine {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: RoutineCategory;
  color: RoutineColor;
  totalSessions: number;
  startDate: string; // YYYY-MM-DD
  cadenceType: CadenceType;
  intervalDays: number; // 1..30
  weekdays: number[]; // 0=Sun..6=Sat (max 7)
  reminderTime: string; // HH:MM
  durationMinutes: number;
  reminderLeadMinutes: number;
  status: RoutineStatus;
  calendarEventId: string;
  calendarEventLink: string;
  completedCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoutineDraft {
  title: string;
  description: string;
  category: RoutineCategory;
  color: RoutineColor;
  totalSessions: number;
  startDate: string;
  cadenceType: CadenceType;
  intervalDays: number;
  weekdays: number[];
  reminderTime: string;
  durationMinutes: number;
  reminderLeadMinutes: number;
}

export interface SessionLog {
  id: string; // YYYY-MM-DD
  routineId: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  sessionNumber: number;
  note: string;
  completedAt?: unknown;
}

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  start: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
}

export const CATEGORY_LABELS: Record<RoutineCategory, string> = {
  career: 'Career',
  faith: 'Faith & Prayer',
  fitness: 'Fitness & Health',
  study: 'Study & Focus',
  creative: 'Creative',
  personal: 'Personal Growth',
};

export const COLOR_META: Record<
  RoutineColor,
  { label: string; dot: string; bar: string; softBg: string; softText: string; hex: string }
> = {
  teal: {
    label: 'Emerald',
    dot: 'bg-emerald-700 dark:bg-emerald-400',
    bar: 'bg-brand-gradient-bar',
    softBg: 'bg-brand-gradient-soft',
    softText: 'text-emerald-900 dark:text-emerald-300',
    hex: '#047857',
  },
  indigo: {
    label: 'Indigo',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
    bar: 'bg-indigo-600 dark:bg-indigo-500',
    softBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    softText: 'text-indigo-800 dark:text-indigo-300',
    hex: '#4f46e5',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-600 dark:bg-amber-400',
    bar: 'bg-amber-500 dark:bg-amber-500',
    softBg: 'bg-amber-50 dark:bg-amber-950/60',
    softText: 'text-amber-800 dark:text-amber-300',
    hex: '#d97706',
  },
  rose: {
    label: 'Rose',
    dot: 'bg-rose-600 dark:bg-rose-400',
    bar: 'bg-rose-600 dark:bg-rose-500',
    softBg: 'bg-rose-50 dark:bg-rose-950/60',
    softText: 'text-rose-800 dark:text-rose-300',
    hex: '#e11d48',
  },
  slate: {
    label: 'Slate',
    dot: 'bg-slate-600 dark:bg-slate-400',
    bar: 'bg-slate-700 dark:bg-slate-400',
    softBg: 'bg-slate-100 dark:bg-slate-800/80',
    softText: 'text-slate-700 dark:text-slate-300',
    hex: '#475569',
  },
  cyan: {
    label: 'Cyan',
    dot: 'bg-cyan-600 dark:bg-cyan-400',
    bar: 'bg-cyan-600 dark:bg-cyan-500',
    softBg: 'bg-cyan-50 dark:bg-cyan-950/60',
    softText: 'text-cyan-800 dark:text-cyan-300',
    hex: '#0891b2',
  },
};

export interface RoutineTemplate {
  name: string;
  subtitle: string;
  draft: Omit<RoutineDraft, 'startDate'>;
}

export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    name: '25-Day LinkedIn Posting',
    subtitle: 'Daily · 25 sessions · 09:00',
    draft: {
      title: '25-Day LinkedIn Posting Challenge',
      description: 'Draft and publish one practical insight or lesson learned every morning.',
      category: 'career',
      color: 'teal',
      totalSessions: 25,
      cadenceType: 'daily',
      intervalDays: 1,
      weekdays: [],
      reminderTime: '09:00',
      durationMinutes: 30,
      reminderLeadMinutes: 15,
    },
  },
  {
    name: '45-Day Comeback Challenge',
    subtitle: 'Daily · 45 sessions · 06:30',
    draft: {
      title: '45-Day Comeback Challenge',
      description: 'Focused daily reset: deep work block, reading, and physical training.',
      category: 'personal',
      color: 'indigo',
      totalSessions: 45,
      cadenceType: 'daily',
      intervalDays: 1,
      weekdays: [],
      reminderTime: '06:30',
      durationMinutes: 60,
      reminderLeadMinutes: 15,
    },
  },
  {
    name: '21-Day Prayer & Fasting',
    subtitle: 'Daily · 21 sessions · 05:30',
    draft: {
      title: '21-Day Prayer & Fasting',
      description: 'Dedicated early morning prayer, scripture reading, and quiet reflection.',
      category: 'faith',
      color: 'amber',
      totalSessions: 21,
      cadenceType: 'daily',
      intervalDays: 1,
      weekdays: [],
      reminderTime: '05:30',
      durationMinutes: 45,
      reminderLeadMinutes: 15,
    },
  },
  {
    name: 'Alternate-Day Strength',
    subtitle: 'Every 2 days · 15 sessions · 07:00',
    draft: {
      title: '30-Day Strength Reset',
      description: 'Full-body training session every other day with deliberate recovery.',
      category: 'fitness',
      color: 'rose',
      totalSessions: 15,
      cadenceType: 'interval',
      intervalDays: 2,
      weekdays: [],
      reminderTime: '07:00',
      durationMinutes: 45,
      reminderLeadMinutes: 30,
    },
  },
];

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_RRULE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
