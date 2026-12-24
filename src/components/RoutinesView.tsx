import { useMemo, useState } from 'react';
import { CalendarCheck, CalendarPlus, Plus, Search } from 'lucide-react';
import {
  CATEGORY_LABELS,
  COLOR_META,
  Routine,
  RoutineStatus,
  SessionLog,
} from '../types/routine';
import {
  computeRoutineStreak,
  formatCadenceLabel,
  formatShortDate,
  formatTime12h,
  getNextScheduledSession,
  getTodayISO,
} from '../utils/schedule';

interface RoutinesViewProps {
  routines: Routine[];
  logsByRoutine: Record<string, Map<string, SessionLog>>;
  syncingRoutineId: string | null;
  onCreateRoutine: () => void;
  onOpenRoutine: (routine: Routine) => void;
  onSyncCalendar: (routine: Routine) => void;
}

type StatusFilter = 'all' | RoutineStatus;

export function RoutinesView({
  routines,
  logsByRoutine,
  syncingRoutineId,
  onCreateRoutine,
  onOpenRoutine,
  onSyncCalendar,
}: RoutinesViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const todayStr = getTodayISO();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routines.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[r.category].toLowerCase().includes(q)
      );
    });
  }, [routines, filter, search]);

  return (
    <div className="space-y-6">
      {/* Toolbar: Search + Segmented Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search routines..."
            aria-label="Search routines"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/35"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'paused', label: 'Paused' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty state */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {routines.length === 0 ? 'No routines yet' : 'No matching routines'}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            {routines.length === 0
              ? 'Create your first multi-day challenge or recurring routine to start tracking.'
              : 'Try adjusting your search or filter.'}
          </p>
          {routines.length === 0 && (
            <button
              type="button"
              onClick={onCreateRoutine}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-gradient text-white px-4 py-2 text-sm font-medium cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              New Routine
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((routine) => {
            const colorMeta = COLOR_META[routine.color];
            const logMap = logsByRoutine[routine.id] || new Map<string, SessionLog>();
            const completedSet = new Set(logMap.keys());
            const completedCount = completedSet.size;
            const pct = Math.min(
              100,
              Math.round((completedCount / Math.max(1, routine.totalSessions)) * 100)
            );
            const nextSession = getNextScheduledSession(routine, completedSet, todayStr);
            const streak = computeRoutineStreak(routine, completedSet, todayStr);

            return (
              <article
                key={routine.id}
                className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenRoutine(routine)}
                    className="w-full text-left cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${colorMeta.dot}`} />
                        {CATEGORY_LABELS[routine.category]}
                        <span aria-hidden="true">·</span>
                        {formatCadenceLabel(routine)}
                      </span>
                      <span className="font-mono-num">
                        {routine.status === 'active'
                          ? 'Active'
                          : routine.status === 'paused'
                            ? 'Paused'
                            : 'Completed'}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-50 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors truncate">
                      {routine.title}
                    </h3>

                    {routine.description && (
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {routine.description}
                      </p>
                    )}
                  </button>

                  {/* Progress bar */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                      <span className="font-mono-num">
                        {completedCount} / {routine.totalSessions} sessions
                      </span>
                      <span className="font-mono-num">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${colorMeta.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Bottom Row Metadata + Direct Actions */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {nextSession ? (
                      <span className="tabular-nums">
                        Next: {formatShortDate(nextSession.date)} at{' '}
                        {formatTime12h(routine.reminderTime)}
                      </span>
                    ) : (
                      <span className="tabular-nums">
                        {streak > 0 ? `Streak: ${streak}` : formatTime12h(routine.reminderTime)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={syncingRoutineId === routine.id}
                      onClick={() => onSyncCalendar(routine)}
                      title={
                        routine.calendarEventId
                          ? 'Update linked Google Calendar event'
                          : 'Sync to Google Calendar'
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                        routine.calendarEventId
                          ? 'border-emerald-200 dark:border-emerald-900 bg-brand-gradient-soft text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {routine.calendarEventId ? (
                        <CalendarCheck className="h-3.5 w-3.5" />
                      ) : (
                        <CalendarPlus className="h-3.5 w-3.5" />
                      )}
                      {syncingRoutineId === routine.id
                        ? 'Syncing...'
                        : routine.calendarEventId
                          ? 'Synced'
                          : 'Sync'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenRoutine(routine)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                    >
                      Open
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
