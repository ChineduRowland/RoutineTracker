import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CalendarX,
  Check,
  Download,
  ExternalLink,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  COLOR_META,
  Routine,
  SCHEMA_LIMITS,
  SessionLog,
} from '../types/routine';
import {
  buildGoogleCalendarWebUrl,
  computeRoutineStreak,
  downloadIcsFile,
  formatCadenceLabel,
  formatDisplayDate,
  formatShortDate,
  formatTime12h,
  generateScheduleDates,
  getNextScheduledSession,
  getSessionState,
  getTodayISO,
} from '../utils/schedule';
import { formatLeadTimeLabel } from '../lib/notifications';

interface RoutineDetailDrawerProps {
  routine: Routine | null;
  logs: Map<string, SessionLog>;
  timezone: string;
  hasCalendarToken: boolean;
  syncingCalendar: boolean;
  onClose: () => void;
  onEdit: (routine: Routine) => void;
  onToggleStatus: (routine: Routine) => void;
  onDelete: (routine: Routine) => void;
  onSyncCalendar: (routine: Routine) => void;
  onUnlinkCalendar: (routine: Routine) => void;
  onToggleSession: (routine: Routine, date: string, sessionNumber: number) => Promise<void>;
  onSaveNote: (routine: Routine, date: string, note: string) => Promise<void>;
}

export function RoutineDetailDrawer({
  routine,
  logs,
  timezone,
  hasCalendarToken,
  syncingCalendar,
  onClose,
  onEdit,
  onToggleStatus,
  onDelete,
  onSyncCalendar,
  onUnlinkCalendar,
  onToggleSession,
  onSaveNote,
}: RoutineDetailDrawerProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [busyDate, setBusyDate] = useState<string | null>(null);

  const todayStr = getTodayISO();

  const schedule = useMemo(() => {
    if (!routine) return [];
    return generateScheduleDates(routine);
  }, [routine]);

  const completedSet = useMemo(() => new Set(logs.keys()), [logs]);

  useEffect(() => {
    if (!routine) {
      setSelectedDate(null);
      return;
    }
    const next = getNextScheduledSession(routine, completedSet, todayStr);
    setSelectedDate(next?.date || schedule[0]?.date || null);
  }, [routine?.id]);

  useEffect(() => {
    if (!selectedDate) {
      setNoteDraft('');
      return;
    }
    setNoteDraft(logs.get(selectedDate)?.note || '');
  }, [selectedDate, logs]);

  useEffect(() => {
    if (!routine) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [routine, onClose]);

  if (!routine) return null;

  const colorMeta = COLOR_META[routine.color];
  const progressPct = Math.min(
    100,
    Math.round((completedSet.size / Math.max(1, routine.totalSessions)) * 100)
  );
  const streak = computeRoutineStreak(routine, completedSet, todayStr);
  const nextSession = getNextScheduledSession(routine, completedSet, todayStr);
  const selectedSessionObj = schedule.find((s) => s.date === selectedDate) || null;
  const selectedLog = selectedDate ? logs.get(selectedDate) : undefined;
  const isCompleted = selectedDate ? completedSet.has(selectedDate) : false;

  const handleToggle = async (date: string, sessionNumber: number) => {
    setBusyDate(date);
    try {
      await onToggleSession(routine, date, sessionNumber);
    } finally {
      setBusyDate(null);
    }
  };

  const handleSaveNote = async () => {
    if (!selectedDate || !isCompleted) return;
    setSavingNote(true);
    try {
      await onSaveNote(routine, selectedDate, noteDraft);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${routine.title} details`}
      onClick={onClose}
    >
      <aside
        className="w-full max-w-xl h-full bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${colorMeta.dot}`} />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {CATEGORY_LABELS[routine.category]}
              <span aria-hidden="true"> · </span>
              {routine.status === 'active'
                ? 'Active'
                : routine.status === 'paused'
                  ? 'Paused'
                  : 'Completed'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-2 -mr-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Header Info */}
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50 leading-tight">
              {routine.title}
            </h2>
            {routine.description && (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {routine.description}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{formatCadenceLabel(routine)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{formatTime12h(routine.reminderTime)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{routine.durationMinutes} min</span>
              <span aria-hidden="true">·</span>
              <span>Alert {formatLeadTimeLabel(routine.reminderLeadMinutes).toLowerCase()}</span>
            </div>
          </div>

          {/* Progress Metrics */}
          <div className="grid grid-cols-3 gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Progress</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-slate-900 dark:text-slate-100">
                {completedSet.size}
                <span className="text-sm font-normal text-slate-400">/{routine.totalSessions}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Current streak</div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-slate-900 dark:text-slate-100">
                {streak}
                <span className="text-sm font-normal text-slate-400">
                  {' '}
                  {streak === 1 ? 'session' : 'sessions'}
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Next session</div>
              <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-7 truncate">
                {routine.status === 'completed'
                  ? 'All done'
                  : routine.status === 'paused'
                    ? 'Paused'
                    : nextSession
                      ? formatShortDate(nextSession.date)
                      : 'None'}
              </div>
            </div>

            <div className="col-span-3 pt-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                <span>Completion</span>
                <span className="font-mono-num">{progressPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${colorMeta.bar}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Calendar Integration Section */}
          <div className="pb-6 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Calendar reminders
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {routine.calendarEventId
                    ? 'Synced as a recurring series on your Google Calendar.'
                    : hasCalendarToken
                      ? 'Add this schedule to Google Calendar with popup reminders.'
                      : 'Connect Google Calendar to sync automatically, or download an .ics file.'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingCalendar}
                onClick={() => onSyncCalendar(routine)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-brand-gradient text-white cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-xs"
              >
                {routine.calendarEventId ? (
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingCalendar ? 'animate-spin' : ''}`} />
                ) : (
                  <CalendarPlus className="h-3.5 w-3.5" />
                )}
                {syncingCalendar
                  ? 'Syncing...'
                  : routine.calendarEventId
                    ? 'Update Calendar Event'
                    : 'Sync to Google Calendar'}
              </button>

              {routine.calendarEventLink ? (
                <a
                  href={routine.calendarEventLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Open in Calendar
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <a
                  href={buildGoogleCalendarWebUrl(routine, timezone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Quick add via web
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {routine.calendarEventId && (
                <button
                  type="button"
                  disabled={syncingCalendar}
                  onClick={() => onUnlinkCalendar(routine)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CalendarX className="h-3.5 w-3.5" />
                  Remove Event
                </button>
              )}

              <button
                type="button"
                onClick={() => downloadIcsFile(routine, timezone)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Download .ics
              </button>
            </div>
          </div>

          {/* Interactive Session Matrix */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Session log
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Select a day to check off or add a note
              </span>
            </div>

            <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
              {schedule.map((session) => {
                const state = getSessionState(session.date, completedSet, todayStr);
                const selected = selectedDate === session.date;

                let cellClasses =
                  'bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-slate-700/80';
                if (state === 'completed') {
                  cellClasses =
                    'bg-brand-gradient text-white border-transparent shadow-xs';
                } else if (state === 'due') {
                  cellClasses =
                    'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border-amber-400 dark:border-amber-600 font-semibold';
                } else if (state === 'missed') {
                  cellClasses =
                    'bg-red-50/70 dark:bg-red-950/35 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60';
                }

                return (
                  <button
                    key={session.date}
                    type="button"
                    onClick={() => setSelectedDate(session.date)}
                    title={`Day ${session.sessionNumber} · ${formatDisplayDate(session.date)} · ${state}`}
                    className={`h-10 rounded-lg border text-xs font-mono-num flex items-center justify-center transition-transform cursor-pointer ${cellClasses} ${
                      selected
                        ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-slate-100 dark:ring-offset-[#111827] scale-[1.03]'
                        : 'hover:opacity-90'
                    }`}
                  >
                    {state === 'completed' ? (
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      session.sessionNumber
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Session Inspector */}
            {selectedSessionObj && (
              <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      Session {selectedSessionObj.sessionNumber} of {routine.totalSessions}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {formatDisplayDate(selectedSessionObj.date, {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                      <span aria-hidden="true"> · </span>
                      {getSessionState(selectedSessionObj.date, completedSet, todayStr) === 'completed'
                        ? 'Completed'
                        : getSessionState(selectedSessionObj.date, completedSet, todayStr) === 'due'
                          ? 'Due today'
                          : getSessionState(selectedSessionObj.date, completedSet, todayStr) === 'missed'
                            ? 'Missed'
                            : 'Scheduled'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyDate === selectedSessionObj.date}
                    onClick={() =>
                      handleToggle(selectedSessionObj.date, selectedSessionObj.sessionNumber)
                    }
                    className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      isCompleted
                        ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        : 'bg-brand-gradient text-white shadow-xs'
                    }`}
                  >
                    {busyDate === selectedSessionObj.date
                      ? 'Saving...'
                      : isCompleted
                        ? 'Mark incomplete'
                        : 'Mark complete'}
                  </button>
                </div>

                {isCompleted && (
                  <div className="space-y-2">
                    <label
                      htmlFor="session-note"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      Reflection note
                    </label>
                    <textarea
                      id="session-note"
                      rows={2}
                      maxLength={SCHEMA_LIMITS.NOTE_MAX}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write a brief takeaway from this session..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/40 resize-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingNote || noteDraft === (selectedLog?.note || '')}
                        onClick={handleSaveNote}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40"
                      >
                        {savingNote ? 'Saving...' : 'Save note'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Management Actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F17]/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {routine.status !== 'completed' && (
              <button
                type="button"
                onClick={() => onEdit(routine)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleStatus(routine)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {routine.status === 'active' ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Resume
                </>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={() => onDelete(routine)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </aside>
    </div>
  );
}
