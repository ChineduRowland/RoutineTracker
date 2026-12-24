import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  CadenceType,
  CATEGORY_LABELS,
  COLOR_META,
  Routine,
  ROUTINE_TEMPLATES,
  RoutineCategory,
  RoutineColor,
  RoutineDraft,
  SCHEMA_LIMITS,
  WEEKDAY_SHORT,
} from '../types/routine';
import {
  formatCadenceLabel,
  formatDisplayDate,
  generateScheduleDates,
  getTodayISO,
} from '../utils/schedule';

interface RoutineFormModalProps {
  open: boolean;
  editingRoutine: Routine | null;
  defaultLeadMinutes: number;
  hasCalendarToken: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (draft: RoutineDraft, options: { syncToCalendar: boolean }) => Promise<void>;
}

const LEAD_OPTIONS = [
  { value: 0, label: 'At time' },
  { value: 5, label: '5 min before' },
  { value: 10, label: '10 min before' },
  { value: 15, label: '15 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
];

export function RoutineFormModal({
  open,
  editingRoutine,
  defaultLeadMinutes,
  hasCalendarToken,
  saving,
  onClose,
  onSubmit,
}: RoutineFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RoutineCategory>('personal');
  const [color, setColor] = useState<RoutineColor>('teal');
  const [totalSessions, setTotalSessions] = useState(21);
  const [startDate, setStartDate] = useState(getTodayISO());
  const [cadenceType, setCadenceType] = useState<CadenceType>('daily');
  const [intervalDays, setIntervalDays] = useState(2);
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [reminderTime, setReminderTime] = useState('08:00');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState(defaultLeadMinutes);
  const [syncToCalendar, setSyncToCalendar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingRoutine) {
      setTitle(editingRoutine.title);
      setDescription(editingRoutine.description);
      setCategory(editingRoutine.category);
      setColor(editingRoutine.color);
      setTotalSessions(editingRoutine.totalSessions);
      setStartDate(editingRoutine.startDate);
      setCadenceType(editingRoutine.cadenceType);
      setIntervalDays(editingRoutine.intervalDays);
      setWeekdays(editingRoutine.weekdays.length > 0 ? editingRoutine.weekdays : [1, 3, 5]);
      setReminderTime(editingRoutine.reminderTime);
      setDurationMinutes(editingRoutine.durationMinutes);
      setReminderLeadMinutes(editingRoutine.reminderLeadMinutes);
    } else {
      setTitle('');
      setDescription('');
      setCategory('personal');
      setColor('teal');
      setTotalSessions(25);
      setStartDate(getTodayISO());
      setCadenceType('daily');
      setIntervalDays(2);
      setWeekdays([1, 3, 5]);
      setReminderTime('08:00');
      setDurationMinutes(30);
      setReminderLeadMinutes(defaultLeadMinutes);
      setSyncToCalendar(hasCalendarToken);
    }
    setError(null);
  }, [open, editingRoutine, defaultLeadMinutes, hasCalendarToken]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  const previewSchedule = useMemo(() => {
    if (!startDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(startDate)) return null;
    const dates = generateScheduleDates({
      startDate,
      totalSessions: Math.max(1, Math.min(365, totalSessions || 1)),
      cadenceType,
      intervalDays: Math.max(1, Math.min(30, intervalDays || 1)),
      weekdays: cadenceType === 'weekdays' ? weekdays : [],
    });
    if (dates.length === 0) return null;
    return {
      first: dates[0].date,
      last: dates[dates.length - 1].date,
      count: dates.length,
    };
  }, [startDate, totalSessions, cadenceType, intervalDays, weekdays]);

  if (!open) return null;

  const applyTemplate = (templateDraft: Omit<RoutineDraft, 'startDate'>) => {
    setTitle(templateDraft.title);
    setDescription(templateDraft.description);
    setCategory(templateDraft.category);
    setColor(templateDraft.color);
    setTotalSessions(templateDraft.totalSessions);
    setCadenceType(templateDraft.cadenceType);
    setIntervalDays(templateDraft.intervalDays);
    setWeekdays(templateDraft.weekdays.length > 0 ? templateDraft.weekdays : [1, 3, 5]);
    setReminderTime(templateDraft.reminderTime);
    setDurationMinutes(templateDraft.durationMinutes);
    setReminderLeadMinutes(templateDraft.reminderLeadMinutes);
    setError(null);
  };

  const toggleWeekday = (dayIndex: number) => {
    setWeekdays((prev) => {
      if (prev.includes(dayIndex)) {
        if (prev.length === 1) return prev; // Keep at least 1 selected day
        return prev.filter((d) => d !== dayIndex);
      }
      return [...prev, dayIndex].sort((a, b) => a - b);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Enter a name for your routine or challenge.');
      return;
    }
    if (trimmedTitle.length > SCHEMA_LIMITS.TITLE_MAX) {
      setError(`Title must be ${SCHEMA_LIMITS.TITLE_MAX} characters or fewer.`);
      return;
    }
    if (description.trim().length > SCHEMA_LIMITS.DESCRIPTION_MAX) {
      setError(`Description must be ${SCHEMA_LIMITS.DESCRIPTION_MAX} characters or fewer.`);
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(startDate)) {
      setError('Choose a valid start date.');
      return;
    }
    if (totalSessions < SCHEMA_LIMITS.TOTAL_SESSIONS_MIN || totalSessions > SCHEMA_LIMITS.TOTAL_SESSIONS_MAX) {
      setError('Total sessions must be between 1 and 365.');
      return;
    }
    if (cadenceType === 'interval' && (intervalDays < 1 || intervalDays > 30)) {
      setError('Interval must be between 1 and 30 days.');
      return;
    }
    if (cadenceType === 'weekdays' && weekdays.length === 0) {
      setError('Select at least one day of the week.');
      return;
    }
    if (editingRoutine && totalSessions < editingRoutine.completedCount) {
      setError(
        `Total sessions cannot be less than your ${editingRoutine.completedCount} completed sessions.`
      );
      return;
    }

    setError(null);
    await onSubmit(
      {
        title: trimmedTitle,
        description: description.trim(),
        category,
        color,
        totalSessions,
        startDate,
        cadenceType,
        intervalDays: cadenceType === 'interval' ? intervalDays : 1,
        weekdays: cadenceType === 'weekdays' ? weekdays : [],
        reminderTime,
        durationMinutes,
        reminderLeadMinutes,
      },
      { syncToCalendar: !editingRoutine && syncToCalendar }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="routine-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="routine-modal-title"
            className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {editingRoutine ? 'Edit Routine' : 'New Routine or Challenge'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close form"
            className="p-2 -mr-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick-Start Templates (Create only) */}
          {!editingRoutine && (
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
                Start from a preset (optional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ROUTINE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl.draft)}
                    className="text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/30 transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {tpl.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {tpl.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Title & Description */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="rt-title"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Challenge or routine name
              </label>
              <input
                id="rt-title"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 25-Day LinkedIn Posting Challenge"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/40 focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="rt-desc"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Intention or daily prompt <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="rt-desc"
                rows={2}
                maxLength={SCHEMA_LIMITS.DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does completing one session look like?"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/40 focus:border-teal-600 resize-none"
              />
            </div>
          </div>

          {/* Category & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="rt-category"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Category
              </label>
              <select
                id="rt-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RoutineCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40 focus:border-teal-600"
              >
                {(Object.keys(CATEGORY_LABELS) as RoutineCategory[]).map((key) => (
                  <option key={key} value={key}>
                    {CATEGORY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                Marker color
              </span>
              <div className="flex items-center gap-2.5 h-[42px]">
                {(Object.keys(COLOR_META) as RoutineColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select ${COLOR_META[c].label} color`}
                    onClick={() => setColor(c)}
                    className={`h-8 w-8 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                      color === c
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-slate-100 dark:ring-offset-[#111827] scale-105'
                        : 'hover:scale-105'
                    }`}
                  >
                    <span className={`h-5 w-5 rounded-full ${COLOR_META[c].dot}`} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sessions & Start Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="rt-total"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Total sessions / days
              </label>
              <input
                id="rt-total"
                type="number"
                min={1}
                max={365}
                required
                value={totalSessions}
                onChange={(e) => setTotalSessions(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40 focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="rt-start"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Start date
              </label>
              <input
                id="rt-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40 focus:border-teal-600"
              />
            </div>
          </div>

          {/* Repeat Schedule / Cadence */}
          <div className="space-y-3 pt-1">
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
              Schedule frequency
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'interval', label: 'Day interval' },
                  { id: 'weekdays', label: 'Specific days' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCadenceType(opt.id)}
                  className={`py-2 px-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    cadenceType === opt.id
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {cadenceType === 'interval' && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-sm text-slate-600 dark:text-slate-400">Repeat every</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(Number(e.target.value))}
                  aria-label="Interval in days"
                  className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm font-mono-num text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
                />
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  {intervalDays === 1 ? 'day' : 'days'}
                </span>
              </div>
            )}

            {cadenceType === 'weekdays' && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {WEEKDAY_SHORT.map((label, idx) => {
                  const selected = weekdays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleWeekday(idx)}
                      className={`h-10 min-w-[44px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-brand-gradient border-transparent text-white shadow-xs'
                          : 'bg-white dark:bg-[#0B0F17] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Time, Duration & Reminder */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="rt-time"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Reminder time
              </label>
              <input
                id="rt-time"
                type="time"
                required
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>

            <div>
              <label
                htmlFor="rt-duration"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Duration (min)
              </label>
              <input
                id="rt-duration"
                type="number"
                min={5}
                max={480}
                step={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>

            <div>
              <label
                htmlFor="rt-lead"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Alert before
              </label>
              <select
                id="rt-lead"
                value={reminderLeadMinutes}
                onChange={(e) => setReminderLeadMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              >
                {LEAD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Schedule Summary */}
          {previewSchedule && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Schedule preview:
              </span>
              <span className="tabular-nums">{previewSchedule.count} sessions</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatCadenceLabel({
                  cadenceType,
                  intervalDays,
                  weekdays,
                })}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatDisplayDate(previewSchedule.first)} to{' '}
                {formatDisplayDate(previewSchedule.last)}
              </span>
            </div>
          )}

          {!editingRoutine && (
            <label className="flex items-start gap-3 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncToCalendar}
                onChange={(e) => setSyncToCalendar(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-700 cursor-pointer shrink-0"
              />
              <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-snug">
                Sync recurring reminders to Google Calendar
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Receive push notifications on your phone and desktop even when RoutineTracker is
                  closed.
                </span>
              </span>
            </label>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Footer Actions inside form */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-brand-gradient text-white cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-sm"
            >
              {saving ? 'Saving...' : editingRoutine ? 'Save changes' : 'Create routine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
