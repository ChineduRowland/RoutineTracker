import { CATEGORY_LABELS, GoogleCalendarEvent, Routine } from '../types/routine';
import {
  buildRRule,
  combineDateAndTimeLocal,
  formatCadenceLabel,
  generateScheduleDates,
  pad2,
} from '../utils/schedule';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

export class CalendarApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CalendarApiError';
    this.status = status;
  }
}

function toLocalDateTimeRFC3339(date: Date): string {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:00`
  );
}

function buildCalendarEventBody(routine: Routine, timezone: string) {
  const schedule = generateScheduleDates(routine);
  const firstDate = schedule[0]?.date || routine.startDate;
  const startLocal = combineDateAndTimeLocal(firstDate, routine.reminderTime);
  const endLocal = new Date(startLocal.getTime() + routine.durationMinutes * 60_000);
  const rrule = buildRRule(routine);

  const descriptionParts = [
    routine.description.trim(),
    `Category: ${CATEGORY_LABELS[routine.category]}`,
    `Cadence: ${formatCadenceLabel(routine)} · ${routine.totalSessions} total sessions`,
    'Managed with RoutineTracker.',
  ].filter(Boolean);

  return {
    summary: routine.title,
    description: descriptionParts.join('\n'),
    start: {
      dateTime: toLocalDateTimeRFC3339(startLocal),
      timeZone: timezone,
    },
    end: {
      dateTime: toLocalDateTimeRFC3339(endLocal),
      timeZone: timezone,
    },
    recurrence: [rrule],
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: Math.max(0, routine.reminderLeadMinutes) }],
    },
  };
}

async function handleResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (res.ok) {
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }
  let detail = fallbackMessage;
  try {
    const errBody = await res.json();
    if (errBody?.error?.message) detail = errBody.error.message;
  } catch {
    // ignore JSON parse failure
  }
  throw new CalendarApiError(detail, res.status);
}

export async function fetchUpcomingCalendarEvents(
  accessToken: string,
  maxResults = 25
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(maxResults),
  });

  const res = await fetch(`${CALENDAR_API_BASE}/calendars/primary/events?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await handleResponse<{ items?: GoogleCalendarEvent[] }>(
    res,
    'Unable to load upcoming Google Calendar events.'
  );
  return data.items || [];
}

export async function createRoutineCalendarEvent(
  accessToken: string,
  routine: Routine,
  timezone: string
): Promise<{ id: string; htmlLink: string }> {
  const body = buildCalendarEventBody(routine, timezone);

  const res = await fetch(`${CALENDAR_API_BASE}/calendars/primary/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await handleResponse<{ id: string; htmlLink?: string }>(
    res,
    'Unable to create event in Google Calendar.'
  );
  return { id: data.id, htmlLink: data.htmlLink || '' };
}

export async function updateRoutineCalendarEvent(
  accessToken: string,
  eventId: string,
  routine: Routine,
  timezone: string
): Promise<{ id: string; htmlLink: string }> {
  const body = buildCalendarEventBody(routine, timezone);

  const res = await fetch(
    `${CALENDAR_API_BASE}/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (res.status === 404 || res.status === 410) {
    return createRoutineCalendarEvent(accessToken, routine, timezone);
  }

  const data = await handleResponse<{ id: string; htmlLink?: string }>(
    res,
    'Unable to update event in Google Calendar.'
  );
  return { id: data.id, htmlLink: data.htmlLink || '' };
}

export async function createTestCalendarReminderEvent(
  accessToken: string,
  timezone: string
): Promise<{ id: string; htmlLink: string; startsAt: Date }> {
  const startsAt = new Date(Date.now() + 2 * 60_000);
  const endsAt = new Date(startsAt.getTime() + 15 * 60_000);

  const res = await fetch(`${CALENDAR_API_BASE}/calendars/primary/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: 'RoutineTracker Test Reminder',
      description:
        'This confirms Google Calendar background notifications are working even when RoutineTracker is closed.',
      start: {
        dateTime: toLocalDateTimeRFC3339(startsAt),
        timeZone: timezone,
      },
      end: {
        dateTime: toLocalDateTimeRFC3339(endsAt),
        timeZone: timezone,
      },
      reminders: {
        useDefault: false,
        overrides: [{ method: 'popup', minutes: 0 }],
      },
    }),
  });

  const data = await handleResponse<{ id: string; htmlLink?: string }>(
    res,
    'Unable to create test reminder in Google Calendar.'
  );
  return { id: data.id, htmlLink: data.htmlLink || '', startsAt };
}

export async function deleteRoutineCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  const res = await fetch(
    `${CALENDAR_API_BASE}/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  // 404 or 410 means the event was already removed in Google Calendar
  if (res.status === 404 || res.status === 410) return;
  await handleResponse<void>(res, 'Unable to delete event from Google Calendar.');
}
