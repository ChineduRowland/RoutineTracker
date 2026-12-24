import { Bell, CalendarCheck, CalendarPlus, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { Routine, UserPreferences } from '../types/routine';
import {
  buildGoogleCalendarWebUrl,
  downloadIcsFile,
  formatCadenceLabel,
  formatTime12h,
} from '../utils/schedule';
import { formatLeadTimeLabel } from '../lib/notifications';

interface RemindersViewProps {
  routines: Routine[];
  preferences: UserPreferences;
  permissionState: NotificationPermission | 'unsupported';
  hasCalendarToken: boolean;
  syncingRoutineId: string | null;
  sendingCalendarTest: boolean;
  savingPrefs: boolean;
  onRequestBrowserPermission: () => void;
  onSendTestNotification: () => void;
  onSendCalendarTestReminder: () => void;
  onUpdatePreferences: (updates: Pick<UserPreferences, 'notificationsEnabled' | 'defaultLeadMinutes' | 'timezone'>) => void;
  onReconnectCalendar: () => void;
  onSyncCalendar: (routine: Routine) => void;
}

const DEFAULT_LEAD_CHOICES = [0, 5, 10, 15, 30, 60];

export function RemindersView({
  routines,
  preferences,
  permissionState,
  hasCalendarToken,
  syncingRoutineId,
  sendingCalendarTest,
  savingPrefs,
  onRequestBrowserPermission,
  onSendTestNotification,
  onSendCalendarTestReminder,
  onUpdatePreferences,
  onReconnectCalendar,
  onSyncCalendar,
}: RemindersViewProps) {
  return (
    <div className="space-y-8 max-w-4xl">
      {/* Top 2 Settings Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Browser Notifications */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Browser notifications
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {permissionState === 'granted'
                  ? 'Allowed'
                  : permissionState === 'denied'
                    ? 'Blocked'
                    : permissionState === 'unsupported'
                      ? 'Unsupported'
                      : 'Not enabled'}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Receive desktop or browser alerts when a routine session is approaching while
              RoutineTracker is open.
            </p>

            <div className="mt-5 space-y-4">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="text-sm text-slate-800 dark:text-slate-200">
                  Enable reminder alerts
                </span>
                <input
                  type="checkbox"
                  checked={preferences.notificationsEnabled}
                  disabled={savingPrefs}
                  onChange={(e) =>
                    onUpdatePreferences({
                      notificationsEnabled: e.target.checked,
                      defaultLeadMinutes: preferences.defaultLeadMinutes,
                      timezone: preferences.timezone,
                    })
                  }
                  className="h-4 w-4 accent-teal-700 cursor-pointer"
                />
              </label>

              <div>
                <label
                  htmlFor="default-lead"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Default alert lead time
                </label>
                <select
                  id="default-lead"
                  value={preferences.defaultLeadMinutes}
                  disabled={savingPrefs}
                  onChange={(e) =>
                    onUpdatePreferences({
                      notificationsEnabled: preferences.notificationsEnabled,
                      defaultLeadMinutes: Number(e.target.value),
                      timezone: preferences.timezone,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
                >
                  {DEFAULT_LEAD_CHOICES.map((m) => (
                    <option key={m} value={m}>
                      {formatLeadTimeLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
            {permissionState !== 'granted' && permissionState !== 'unsupported' && (
              <button
                type="button"
                onClick={onRequestBrowserPermission}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-brand-gradient text-white cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Bell className="h-3.5 w-3.5" />
                Allow browser alerts
              </button>
            )}
            <button
              type="button"
              onClick={onSendTestNotification}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Send test reminder
            </button>
          </div>
        </section>

        {/* Google Calendar Connection */}
        <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Google Calendar
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {hasCalendarToken ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Syncing creates recurring calendar events with native popup notifications on your
              phone and desktop — even when this browser tab is closed.
            </p>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between gap-3">
                <span>Timezone</span>
                <span className="font-mono-num text-slate-900 dark:text-slate-100">
                  {preferences.timezone}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>Synced routines</span>
                <span className="font-mono-num text-slate-900 dark:text-slate-100">
                  {routines.filter((r) => Boolean(r.calendarEventId)).length} / {routines.length}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReconnectCalendar}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-brand-gradient text-white cursor-pointer whitespace-nowrap shadow-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {hasCalendarToken ? 'Refresh Calendar access' : 'Connect Google Calendar'}
            </button>
            <button
              type="button"
              disabled={sendingCalendarTest}
              onClick={onSendCalendarTestReminder}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {sendingCalendarTest ? 'Scheduling...' : 'Send 2-min Calendar test'}
            </button>
          </div>
        </section>
      </div>

      {/* Per-Routine Reminder Matrix */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Routine reminder schedules
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sync individual routines to Google Calendar or export universal .ics files
          </p>
        </div>

        {routines.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Create a routine first to configure its reminder schedule.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Routine</th>
                  <th className="py-3 px-4">Cadence</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Alert</th>
                  <th className="py-3 px-6 text-right">Calendar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {routines.map((routine) => (
                  <tr key={routine.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-6 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap max-w-[240px] truncate">
                      {routine.title}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatCadenceLabel(routine)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatTime12h(routine.reminderTime)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatLeadTimeLabel(routine.reminderLeadMinutes)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={syncingRoutineId === routine.id}
                          onClick={() => onSyncCalendar(routine)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                            routine.calendarEventId
                              ? 'border-emerald-200 dark:border-emerald-900 bg-brand-gradient-soft text-emerald-900 dark:text-emerald-200'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                              ? 'Update'
                              : 'Sync'}
                        </button>
                        <a
                          href={buildGoogleCalendarWebUrl(routine, preferences.timezone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Quick add ${routine.title} to Google Calendar web`}
                          title="Quick add via Google Calendar web"
                          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => downloadIcsFile(routine, preferences.timezone)}
                          aria-label={`Download .ics file for ${routine.title}`}
                          title="Download .ics file"
                          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
