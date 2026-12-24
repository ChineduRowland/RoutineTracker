import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  COLOR_META,
  GoogleCalendarEvent,
  Routine,
  SessionLog,
  WEEKDAY_SHORT,
} from '../types/routine';
import {
  formatDisplayDate,
  formatISODate,
  formatTime12h,
  generateScheduleDates,
  getTodayISO,
} from '../utils/schedule';

interface CalendarViewProps {
  routines: Routine[];
  logsByRoutine: Record<string, Map<string, SessionLog>>;
  googleEvents: GoogleCalendarEvent[];
  loadingGoogleEvents: boolean;
  googleCalendarError: string | null;
  needsCalendarReconnect: boolean;
  onRefreshGoogleEvents: () => void;
  onReconnectCalendar: () => void;
  onOpenRoutine: (routine: Routine) => void;
}

interface DayEntry {
  routine: Routine;
  sessionNumber: number;
  completed: boolean;
}

export function CalendarView({
  routines,
  logsByRoutine,
  googleEvents,
  loadingGoogleEvents,
  googleCalendarError,
  needsCalendarReconnect,
  onRefreshGoogleEvents,
  onReconnectCalendar,
  onOpenRoutine,
}: CalendarViewProps) {
  const todayStr = getTodayISO();
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string>(todayStr);

  const scheduleByDate = useMemo(() => {
    const map = new Map<string, DayEntry[]>();
    for (const r of routines) {
      if (r.status === 'paused') continue;
      const logMap = logsByRoutine[r.id] || new Map<string, SessionLog>();
      const dates = generateScheduleDates(r);
      for (const s of dates) {
        const list = map.get(s.date) || [];
        list.push({
          routine: r,
          sessionNumber: s.sessionNumber,
          completed: logMap.has(s.date),
        });
        map.set(s.date, list);
      }
    }
    return map;
  }, [routines, logsByRoutine]);

  const calendarCells = useMemo(() => {
    const year = cursorMonth.getFullYear();
    const month = cursorMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: formatISODate(new Date(year, month, d)), dayNum: d });
    }
    return cells;
  }, [cursorMonth]);

  const monthLabel = cursorMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedEntries = scheduleByDate.get(selectedDay) || [];

  const formatGoogleEventTime = (event: GoogleCalendarEvent): string => {
    if (event.start.dateTime) {
      const dt = new Date(event.start.dateTime);
      return dt.toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
    if (event.start.date) {
      return `${formatDisplayDate(event.start.date, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })} · All day`;
    }
    return '';
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Left: Monthly Routine Schedule Grid */}
      <section className="xl:col-span-7 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {monthLabel}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setCursorMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                )
              }
              aria-label="Previous month"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursorMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDay(todayStr);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() =>
                setCursorMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                )
              }
              aria-label="Next month"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 mb-2">
            {WEEKDAY_SHORT.map((d) => (
              <div
                key={d}
                className="text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 py-1"
              >
                {d}
              </div>
            ))}
          </div>

          {/* Date Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.iso || cell.dayNum === null) {
                return <div key={`empty_${idx}`} className="h-14" />;
              }
              const entries = scheduleByDate.get(cell.iso) || [];
              const isToday = cell.iso === todayStr;
              const isSelected = cell.iso === selectedDay;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDay(cell.iso!)}
                  className={`h-14 rounded-xl border flex flex-col items-center justify-start pt-2 px-1 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-700 bg-brand-gradient-soft dark:border-emerald-400'
                      : isToday
                        ? 'border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/60'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span
                    className={`text-xs font-mono-num ${
                      isToday || isSelected
                        ? 'font-semibold text-slate-900 dark:text-slate-50'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {entries.length > 0 && (
                    <div className="mt-1.5 flex items-center justify-center gap-1 flex-wrap max-w-full">
                      {entries.slice(0, 4).map((entry) => (
                        <span
                          key={entry.routine.id}
                          className={`h-1.5 w-1.5 rounded-full ${
                            entry.completed
                              ? 'bg-teal-600 dark:bg-teal-400 opacity-50'
                              : COLOR_META[entry.routine.color].dot
                          }`}
                        />
                      ))}
                      {entries.length > 4 && (
                        <span className="text-[9px] font-mono-num text-slate-400 leading-none">
                          +{entries.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Date Schedule Breakdown */}
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatDisplayDate(selectedDay, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </h3>
            {selectedEntries.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                No routines scheduled on this date.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {selectedEntries.map((entry) => (
                  <li key={entry.routine.id}>
                    <button
                      type="button"
                      onClick={() => onOpenRoutine(entry.routine)}
                      className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:opacity-80 transition-opacity cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            COLOR_META[entry.routine.color].dot
                          }`}
                        />
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.routine.title}
                        </span>
                      </div>
                      <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                        {entry.completed ? 'Done · ' : ''}Day {entry.sessionNumber} ·{' '}
                        {formatTime12h(entry.routine.reminderTime)}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Right: Live Google Calendar Agenda */}
      <section className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Google Calendar agenda
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live upcoming events from your primary calendar
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshGoogleEvents}
            disabled={loadingGoogleEvents || needsCalendarReconnect}
            aria-label="Refresh Google Calendar events"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${loadingGoogleEvents ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="p-6">
          {needsCalendarReconnect ? (
            <div className="text-center py-6 space-y-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Connect Google Calendar
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                Grant Calendar access to view your agenda and sync recurring routine reminders. You
                can also download <span className="font-mono-num">.ics</span> files from any
                routine at any time.
              </p>
              <button
                type="button"
                onClick={onReconnectCalendar}
                className="mt-2 px-4 py-2 text-xs font-medium rounded-lg bg-brand-gradient text-white cursor-pointer shadow-xs"
              >
                Connect Google Calendar
              </button>
            </div>
          ) : loadingGoogleEvents ? (
            <div className="space-y-3 animate-pulse">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/70"
                />
              ))}
            </div>
          ) : googleCalendarError ? (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-center space-y-2">
              <p className="text-xs text-red-800 dark:text-red-300">{googleCalendarError}</p>
              <button
                type="button"
                onClick={onRefreshGoogleEvents}
                className="text-xs font-medium text-red-800 dark:text-red-200 underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : googleEvents.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No upcoming Calendar events
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Sync any routine to Google Calendar and it will appear here automatically.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 -my-2">
              {googleEvents.map((ev) => (
                <li key={ev.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ev.summary || '(Untitled event)'}
                    </div>
                    <div className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
                      {formatGoogleEventTime(ev)}
                    </div>
                  </div>
                  {ev.htmlLink && (
                    <a
                      href={ev.htmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${ev.summary || 'event'} in Google Calendar`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
