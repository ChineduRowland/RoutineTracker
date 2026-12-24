import { Routine, WEEKDAY_RRULE, WEEKDAY_SHORT } from '../types/routine';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatISODate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const d = parseISODate(dateStr);
  d.setDate(d.getDate() + days);
  return formatISODate(d);
}

export function diffDaysISO(fromDateStr: string, toDateStr: string): number {
  const from = parseISODate(fromDateStr);
  const to = parseISODate(toDateStr);
  const msPerDay = 86_400_000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function formatDisplayDate(
  dateStr: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }
): string {
  return parseISODate(dateStr).toLocaleDateString('en-US', options);
}

export function formatShortDate(dateStr: string): string {
  const today = getTodayISO();
  if (dateStr === today) return 'Today';
  if (dateStr === addDaysISO(today, 1)) return 'Tomorrow';
  if (dateStr === addDaysISO(today, -1)) return 'Yesterday';
  return parseISODate(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${pad2(m)} ${period}`;
}

export function formatCadenceLabel(routine: Pick<Routine, 'cadenceType' | 'intervalDays' | 'weekdays'>): string {
  if (routine.cadenceType === 'daily') return 'Daily';
  if (routine.cadenceType === 'interval') {
    return routine.intervalDays === 1 ? 'Daily' : `Every ${routine.intervalDays} days`;
  }
  const sorted = [...routine.weekdays].sort((a, b) => a - b);
  if (sorted.length === 0) return 'Daily';
  if (sorted.length === 7) return 'Daily';
  return sorted.map((d) => WEEKDAY_SHORT[d]).join(', ');
}

export interface ScheduledSession {
  sessionNumber: number;
  date: string; // YYYY-MM-DD
}

/**
 * Generates exact scheduled dates for a routine honoring daily, every-N-days
 * interval, or selected weekdays cadence.
 */
export function generateScheduleDates(
  input: Pick<Routine, 'startDate' | 'totalSessions' | 'cadenceType' | 'intervalDays' | 'weekdays'>
): ScheduledSession[] {
  const total = Math.max(1, Math.min(365, input.totalSessions));
  const sessions: ScheduledSession[] = [];

  if (input.cadenceType === 'daily') {
    for (let i = 0; i < total; i++) {
      sessions.push({ sessionNumber: i + 1, date: addDaysISO(input.startDate, i) });
    }
    return sessions;
  }

  if (input.cadenceType === 'interval') {
    const step = Math.max(1, Math.min(30, input.intervalDays || 1));
    for (let i = 0; i < total; i++) {
      sessions.push({ sessionNumber: i + 1, date: addDaysISO(input.startDate, i * step) });
    }
    return sessions;
  }

  // weekdays cadence
  const allowed = new Set(input.weekdays.length > 0 ? input.weekdays : [0, 1, 2, 3, 4, 5, 6]);
  const cursor = parseISODate(input.startDate);
  let safety = 0;
  while (sessions.length < total && safety < 2600) {
    if (allowed.has(cursor.getDay())) {
      sessions.push({ sessionNumber: sessions.length + 1, date: formatISODate(cursor) });
    }
    cursor.setDate(cursor.getDate() + 1);
    safety++;
  }
  return sessions;
}

export type SessionVisualState = 'completed' | 'due' | 'missed' | 'upcoming';

export function getSessionState(
  dateStr: string,
  completedSet: Set<string>,
  todayStr: string = getTodayISO()
): SessionVisualState {
  if (completedSet.has(dateStr)) return 'completed';
  if (dateStr === todayStr) return 'due';
  if (dateStr < todayStr) return 'missed';
  return 'upcoming';
}

export function getNextScheduledSession(
  routine: Routine,
  completedSet: Set<string>,
  todayStr: string = getTodayISO()
): ScheduledSession | null {
  if (routine.status !== 'active') return null;
  const schedule = generateScheduleDates(routine);
  // First uncompleted session due today or in the future
  const upcoming = schedule.find((s) => s.date >= todayStr && !completedSet.has(s.date));
  if (upcoming) return upcoming;
  // Otherwise first missed uncompleted session
  return schedule.find((s) => !completedSet.has(s.date)) || null;
}

export function computeRoutineStreak(
  routine: Routine,
  completedSet: Set<string>,
  todayStr: string = getTodayISO()
): number {
  const schedule = generateScheduleDates(routine);
  const pastOrToday = schedule.filter((s) => s.date <= todayStr);
  if (pastOrToday.length === 0) return 0;

  let streak = 0;
  for (let i = pastOrToday.length - 1; i >= 0; i--) {
    const s = pastOrToday[i];
    if (completedSet.has(s.date)) {
      streak++;
    } else if (i === pastOrToday.length - 1 && s.date === todayStr) {
      // Allow today to remain unlogged without breaking an ongoing streak
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function buildRRule(routine: Pick<Routine, 'cadenceType' | 'intervalDays' | 'weekdays' | 'totalSessions'>): string {
  const count = Math.max(1, Math.min(365, routine.totalSessions));
  if (routine.cadenceType === 'daily') {
    return `RRULE:FREQ=DAILY;COUNT=${count}`;
  }
  if (routine.cadenceType === 'interval') {
    const interval = Math.max(1, Math.min(30, routine.intervalDays || 1));
    return `RRULE:FREQ=DAILY;INTERVAL=${interval};COUNT=${count}`;
  }
  const sorted = [...new Set(routine.weekdays)].sort((a, b) => a - b);
  if (sorted.length === 0 || sorted.length === 7) {
    return `RRULE:FREQ=DAILY;COUNT=${count}`;
  }
  const byday = sorted.map((d) => WEEKDAY_RRULE[d]).join(',');
  return `RRULE:FREQ=WEEKLY;BYDAY=${byday};COUNT=${count}`;
}

export function combineDateAndTimeLocal(dateStr: string, time24: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = time24.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

function toIcsLocalTimestamp(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function generateIcsContent(routine: Routine, timezone: string): string {
  const schedule = generateScheduleDates(routine);
  const firstDate = schedule[0]?.date || routine.startDate;
  const start = combineDateAndTimeLocal(firstDate, routine.reminderTime);
  const end = new Date(start.getTime() + routine.durationMinutes * 60_000);
  const rrule = buildRRule(routine);
  const nowUtc = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RoutineTracker//Challenge Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${routine.id}@routinetracker`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART;TZID=${timezone}:${toIcsLocalTimestamp(start)}`,
    `DTEND;TZID=${timezone}:${toIcsLocalTimestamp(end)}`,
    rrule,
    `SUMMARY:${escapeIcsText(routine.title)}`,
    `DESCRIPTION:${escapeIcsText(
      [
        routine.description,
        `${routine.totalSessions} total sessions · ${formatCadenceLabel(routine)}`,
        'Scheduled with RoutineTracker.',
      ]
        .filter(Boolean)
        .join('\n')
    )}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${Math.max(0, routine.reminderLeadMinutes)}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Upcoming: ${routine.title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n');
}

export function downloadIcsFile(routine: Routine, timezone: string): void {
  const content = generateIcsContent(routine, timezone);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = routine.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  a.href = url;
  a.download = `${slug || 'routine'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a direct Google Calendar "Add Event" URL pre-populated with
 * title, description, recurring RRULE, start/end timestamps, and timezone.
 */
export function buildGoogleCalendarWebUrl(routine: Routine, timezone: string): string {
  const schedule = generateScheduleDates(routine);
  const firstDate = schedule[0]?.date || routine.startDate;
  const start = combineDateAndTimeLocal(firstDate, routine.reminderTime);
  const end = new Date(start.getTime() + routine.durationMinutes * 60_000);
  const rrule = buildRRule(routine);

  const details = [
    routine.description.trim(),
    `${routine.totalSessions} total sessions · ${formatCadenceLabel(routine)}`,
    'Scheduled with RoutineTracker.',
  ]
    .filter(Boolean)
    .join('\n');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: routine.title,
    dates: `${toIcsLocalTimestamp(start)}/${toIcsLocalTimestamp(end)}`,
    details,
    ctz: timezone,
    recur: rrule,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function getLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function generateSafeId(prefix = 'rt'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}
