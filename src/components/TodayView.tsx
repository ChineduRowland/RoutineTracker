import { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronRight, Plus } from 'lucide-react';
import {
  CATEGORY_LABELS,
  COLOR_META,
  Routine,
  SessionLog,
} from '../types/routine';
import {
  addDaysISO,
  computeRoutineStreak,
  formatCadenceLabel,
  formatDisplayDate,
  formatShortDate,
  formatTime12h,
  generateScheduleDates,
  getTodayISO,
} from '../utils/schedule';

const EMPTY_IMAGE = '/src/assets/images/empty_state_calm_1798141540902.jpg';

interface TodayViewProps {
  routines: Routine[];
  logsByRoutine: Record<string, Map<string, SessionLog>>;
  loading: boolean;
  onCreateRoutine: () => void;
  onOpenRoutine: (routine: Routine) => void;
  onToggleSession: (routine: Routine, date: string, sessionNumber: number) => Promise<void>;
}

interface DueItem {
  routine: Routine;
  date: string;
  sessionNumber: number;
  completed: boolean;
}

export function TodayView({
  routines,
  logsByRoutine,
  loading,
  onCreateRoutine,
  onOpenRoutine,
  onToggleSession,
}: TodayViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const todayStr = getTodayISO();

  const { dueToday, completedTodayCount, activeCount, bestStreak, upcoming } = useMemo(() => {
    const due: DueItem[] = [];
    const nextItems: DueItem[] = [];
    let best = 0;
    let active = 0;

    const horizon = addDaysISO(todayStr, 14);

    for (const r of routines) {
      if (r.status === 'active') active++;
      const logMap = logsByRoutine[r.id] || new Map<string, SessionLog>();
      const completedSet = new Set(logMap.keys());
      const streak = computeRoutineStreak(r, completedSet, todayStr);
      if (streak > best) best = streak;

      if (r.status === 'paused') continue;

      const schedule = generateScheduleDates(r);
      const todaySession = schedule.find((s) => s.date === todayStr);
      if (todaySession) {
        due.push({
          routine: r,
          date: todaySession.date,
          sessionNumber: todaySession.sessionNumber,
          completed: completedSet.has(todaySession.date),
        });
      }

      const future = schedule.find(
        (s) => s.date > todayStr && s.date <= horizon && !completedSet.has(s.date)
      );
      if (future && r.status === 'active') {
        nextItems.push({
          routine: r,
          date: future.date,
          sessionNumber: future.sessionNumber,
          completed: false,
        });
      }
    }

    due.sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        a.routine.reminderTime.localeCompare(b.routine.reminderTime)
    );
    nextItems.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.routine.reminderTime.localeCompare(b.routine.reminderTime)
    );

    return {
      dueToday: due,
      completedTodayCount: due.filter((d) => d.completed).length,
      activeCount: active,
      bestStreak: best,
      upcoming: nextItems,
    };
  }, [routines, logsByRoutine, todayStr]);

  const handleQuickToggle = async (item: DueItem) => {
    const key = `${item.routine.id}_${item.date}`;
    setBusyKey(key);
    try {
      await onToggleSession(item.routine, item.date, item.sessionNumber);
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  if (routines.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {formatDisplayDate(todayStr, { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 leading-tight">
            Start your first routine or challenge
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-[52ch]">
            Create a 25-day LinkedIn posting challenge, a 45-day comeback reset, a 21-day prayer
            and fasting schedule, or any custom interval routine. You can track each session here
            and sync reminders to Google Calendar.
          </p>
          <div className="mt-7">
            <button
              type="button"
              onClick={onCreateRoutine}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-gradient text-white px-5 py-2.5 text-sm font-medium cursor-pointer whitespace-nowrap shadow-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create first routine
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 min-h-[220px] bg-slate-100 dark:bg-slate-800">
          {!imgFailed ? (
            <img
              src={EMPTY_IMAGE}
              alt="Minimalist travertine stone and olive branch in soft daylight"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-slate-200 to-teal-50 dark:from-slate-800 dark:to-teal-950 flex items-center justify-center">
              <CalendarDays className="h-10 w-10 text-teal-700/60 dark:text-teal-400/60" />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* 4-column Summary Strip */}
      <section aria-label="Daily summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Due today</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-slate-900 dark:text-slate-50">
            {dueToday.length}
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Completed today
          </div>
          <div className="mt-2 font-mono-num text-3xl font-semibold">
            <span className="text-brand-gradient">{completedTodayCount}</span>
            <span className="text-base font-normal text-slate-400">/{dueToday.length}</span>
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active routines
          </div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-slate-900 dark:text-slate-50">
            {activeCount}
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Best streak</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-slate-900 dark:text-slate-50">
            {bestStreak}
          </div>
        </div>
      </section>

      {/* Main Split: Today's Sessions + Upcoming Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Today's Checklist */}
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Scheduled for today
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {formatDisplayDate(todayStr, { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
            </div>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              {completedTodayCount} of {dueToday.length} done
            </span>
          </div>

          {dueToday.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No sessions scheduled for today
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Rest day — check your upcoming schedule on the right or add another routine.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {dueToday.map((item) => {
                const colorMeta = COLOR_META[item.routine.color];
                const key = `${item.routine.id}_${item.date}`;
                const isBusy = busyKey === key;

                return (
                  <li
                    key={key}
                    className="flex items-center gap-4 px-6 py-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={
                        item.completed
                          ? `Mark ${item.routine.title} incomplete`
                          : `Complete ${item.routine.title}`
                      }
                      onClick={() => handleQuickToggle(item)}
                      className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                        item.completed
                          ? 'bg-brand-gradient border-transparent text-white shadow-xs'
                          : 'bg-white dark:bg-[#0B0F17] border-slate-300 dark:border-slate-700 text-transparent hover:border-emerald-600'
                      }`}
                    >
                      <Check className="h-4 w-4 stroke-[2.5]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenRoutine(item.routine)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div
                        className={`text-sm font-semibold truncate ${
                          item.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.routine.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 rounded-full ${colorMeta.dot}`} />
                          {CATEGORY_LABELS[item.routine.category]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          Day {item.sessionNumber}/{item.routine.totalSessions}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{formatTime12h(item.routine.reminderTime)}</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={`Open ${item.routine.title}`}
                      onClick={() => onOpenRoutine(item.routine)}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Next Upcoming Sessions */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Next scheduled
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Coming up in the next 14 days
            </p>
          </div>

          {upcoming.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No additional sessions scheduled in the next two weeks.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcoming.map((item) => {
                const colorMeta = COLOR_META[item.routine.color];
                return (
                  <li key={`${item.routine.id}_next`}>
                    <button
                      type="button"
                      onClick={() => onOpenRoutine(item.routine)}
                      className="w-full text-left px-6 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${colorMeta.dot}`} />
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.routine.title}
                          </span>
                        </div>
                        <div className="mt-0.5 pl-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatCadenceLabel(item.routine)}
                          <span aria-hidden="true"> · </span>
                          Session {item.sessionNumber}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatShortDate(item.date)}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                          {formatTime12h(item.routine.reminderTime)}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
