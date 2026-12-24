import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  Layers,
  LogOut,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignedOutLanding } from './components/SignedOutLanding';
import { TodayView } from './components/TodayView';
import { RoutinesView } from './components/RoutinesView';
import { CalendarView } from './components/CalendarView';
import { RemindersView } from './components/RemindersView';
import { RoutineFormModal } from './components/RoutineFormModal';
import { RoutineDetailDrawer } from './components/RoutineDetailDrawer';
import { ConfirmDialog } from './components/ConfirmDialog';
import {
  AppView,
  GoogleCalendarEvent,
  Routine,
  RoutineDraft,
  SessionLog,
  UserPreferences,
} from './types/routine';
import {
  classifyAuthError,
  clearAccessToken,
  connectGoogleCalendar,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/firebase';
import {
  completeRoutineSession,
  createRoutine,
  deleteRoutineWithLogs,
  getRoutineLogs,
  getUserPreferences,
  saveUserPreferences,
  subscribeUserRoutines,
  uncompleteRoutineSession,
  updateRoutineCalendarLink,
  updateRoutineConfig,
  updateRoutineStatus,
  updateSessionNote,
} from './lib/firestoreService';
import {
  CalendarApiError,
  createRoutineCalendarEvent,
  createTestCalendarReminderEvent,
  deleteRoutineCalendarEvent,
  fetchUpcomingCalendarEvents,
  updateRoutineCalendarEvent,
} from './lib/calendarApi';
import {
  getNotificationPermission,
  requestNotificationPermission,
  triggerBrowserNotification,
} from './lib/notifications';
import {
  combineDateAndTimeLocal,
  formatCadenceLabel,
  formatTime12h,
  generateScheduleDates,
  getLocalTimezone,
  getTodayISO,
} from './utils/schedule';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'error';
}

interface ConfirmState {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof CheckSquare }> = [
  { id: 'today', label: 'Today', icon: CheckSquare },
  { id: 'routines', label: 'Routines', icon: Layers },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'reminders', label: 'Reminders', icon: Bell },
];

const VIEW_TITLES: Record<AppView, string> = {
  today: 'Today',
  routines: 'Routines',
  calendar: 'Calendar',
  reminders: 'Reminders',
};

function RoutineTrackerApp() {
  // Auth state
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [calendarToken, setCalendarToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Navigation & theme
  const [activeView, setActiveView] = useState<AppView>('today');
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem('rt_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Firestore data state
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loadingRoutines, setLoadingRoutines] = useState(true);
  const [logsByRoutine, setLogsByRoutine] = useState<Record<string, Map<string, SessionLog>>>({});
  const loadedLogIdsRef = useRef<Set<string>>(new Set());

  const [preferences, setPreferences] = useState<UserPreferences>({
    userId: '',
    notificationsEnabled: true,
    defaultLeadMinutes: 15,
    timezone: getLocalTimezone(),
  });
  const [prefsExist, setPrefsExist] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Google Calendar state
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [loadingGoogleEvents, setLoadingGoogleEvents] = useState(false);
  const [googleCalendarError, setGoogleCalendarError] = useState<string | null>(null);
  const [syncingRoutineId, setSyncingRoutineId] = useState<string | null>(null);
  const [sendingCalendarTest, setSendingCalendarTest] = useState(false);

  // Notification state
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(
    () => getNotificationPermission()
  );
  const firedNotificationsRef = useRef<Set<string>>(new Set());

  // Modals / Drawers / Feedback
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastCounterRef = useRef(0);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [userMenuOpen]);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = ++toastCounterRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('rt_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setCalendarToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setCalendarToken(null);
        setRoutines([]);
        setLogsByRoutine({});
        loadedLogIdsRef.current.clear();
        setGoogleEvents([]);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Load preferences once after sign-in
  useEffect(() => {
    if (!user) return;
    let active = true;
    const uid = user.uid;
    (async () => {
      try {
        const stored = await getUserPreferences(uid);
        if (!active) return;
        if (stored) {
          setPreferences(stored);
          setPrefsExist(true);
        } else {
          setPreferences({
            userId: uid,
            notificationsEnabled: true,
            defaultLeadMinutes: 15,
            timezone: getLocalTimezone(),
          });
          setPrefsExist(false);
        }
      } catch (err) {
        console.error('Could not load preferences:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  // Real-time subscription to user's routines
  useEffect(() => {
    if (!user) return;
    setLoadingRoutines(true);
    const uid = user.uid;
    const unsubscribe = subscribeUserRoutines(
      uid,
      (items) => {
        setRoutines(items);
        setLoadingRoutines(false);
      },
      (err) => {
        console.error('Routine listener error:', err);
        setLoadingRoutines(false);
      }
    );
    return unsubscribe;
  }, [user?.uid]);

  // One-time load of session logs for any newly discovered routines
  useEffect(() => {
    if (!user || routines.length === 0) return;
    const uid = user.uid;
    const missing = routines.filter((r) => !loadedLogIdsRef.current.has(r.id));
    if (missing.length === 0) return;

    for (const r of missing) {
      loadedLogIdsRef.current.add(r.id);
    }

    (async () => {
      const results = await Promise.all(
        missing.map(async (r) => {
          try {
            const list = await getRoutineLogs(uid, r.id);
            const map = new Map<string, SessionLog>();
            for (const log of list) map.set(log.date, log);
            return { routineId: r.id, map };
          } catch (err) {
            console.error(`Failed loading logs for ${r.id}:`, err);
            loadedLogIdsRef.current.delete(r.id);
            return null;
          }
        })
      );

      setLogsByRoutine((prev) => {
        const next = { ...prev };
        for (const item of results) {
          if (item) next[item.routineId] = item.map;
        }
        return next;
      });
    })();
  }, [user?.uid, routines]);

  // Fetch upcoming Google Calendar events
  const loadGoogleCalendarEvents = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride || getAccessToken();
    if (!token) return;
    setLoadingGoogleEvents(true);
    setGoogleCalendarError(null);
    try {
      const events = await fetchUpcomingCalendarEvents(token, 25);
      setGoogleEvents(events);
    } catch (err) {
      if (err instanceof CalendarApiError && err.status === 401) {
        clearAccessToken();
        setCalendarToken(null);
        setGoogleCalendarError(null);
      } else {
        setGoogleCalendarError(
          err instanceof Error ? err.message : 'Unable to fetch Google Calendar events.'
        );
      }
    } finally {
      setLoadingGoogleEvents(false);
    }
  }, []);

  useEffect(() => {
    if (activeView === 'calendar' && calendarToken && googleEvents.length === 0 && !loadingGoogleEvents) {
      void loadGoogleCalendarEvents(calendarToken);
    }
  }, [activeView, calendarToken]);

  // Lightweight local browser reminder checker (reads only in-memory routines)
  useEffect(() => {
    if (!user || !preferences.notificationsEnabled) return;

    const checkReminders = () => {
      const now = new Date();
      const todayStr = getTodayISO();

      for (const routine of routines) {
        if (routine.status !== 'active') continue;
        const logMap = logsByRoutine[routine.id];
        if (logMap?.has(todayStr)) continue;

        const schedule = generateScheduleDates(routine);
        const todaySession = schedule.find((s) => s.date === todayStr);
        if (!todaySession) continue;

        const sessionStart = combineDateAndTimeLocal(todayStr, routine.reminderTime);
        const reminderAt = new Date(sessionStart.getTime() - routine.reminderLeadMinutes * 60_000);
        const diffMs = now.getTime() - reminderAt.getTime();
        const key = `${routine.id}_${todayStr}`;

        // Fire once within a 90-second window around the reminder time
        if (diffMs >= 0 && diffMs <= 90_000 && !firedNotificationsRef.current.has(key)) {
          firedNotificationsRef.current.add(key);
          const body = `Day ${todaySession.sessionNumber}/${routine.totalSessions} · Scheduled for ${formatTime12h(
            routine.reminderTime
          )}`;
          const shown = triggerBrowserNotification(routine.title, body, key);
          if (!shown) {
            pushToast(`Reminder: ${routine.title} (${body})`, 'neutral');
          }
        }
      }
    };

    const timer = window.setInterval(checkReminders, 30_000);
    return () => window.clearInterval(timer);
  }, [user?.uid, routines, logsByRoutine, preferences.notificationsEnabled, pushToast]);

  // Auth handlers
  const handleSignIn = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setCalendarToken(result.accessToken);
        setNeedsAuth(false);
        if (result.accessToken) {
          void loadGoogleCalendarEvents(result.accessToken);
        }
      }
    } catch (err) {
      const classified = classifyAuthError(err);
      if (classified.transient && !classified.cancelled) {
        console.warn('Sign in interrupted:', err);
      } else if (!classified.cancelled) {
        console.error('Sign in failed:', err);
      }
      setAuthNotice(classified.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleReconnectCalendar = async () => {
    try {
      const result = await connectGoogleCalendar();
      if (result) {
        setUser(result.user);
        setCalendarToken(result.accessToken);
        pushToast('Google Calendar connected.', 'success');
        void loadGoogleCalendarEvents(result.accessToken);
      }
    } catch (err) {
      const classified = classifyAuthError(err);
      if (classified.transient && !classified.cancelled) {
        console.warn('Calendar connect interrupted:', err);
      } else if (!classified.cancelled) {
        console.error('Calendar connect failed:', err);
      }
      pushToast(classified.message, classified.cancelled ? 'neutral' : 'error');
    }
  };

  const handleSignOut = async () => {
    await logout();
    setSelectedRoutineId(null);
    setFormOpen(false);
    setActiveView('today');
  };

  // Routine CRUD
  const handleSubmitRoutine = async (
    draft: RoutineDraft,
    options: { syncToCalendar: boolean }
  ) => {
    if (!user) return;
    setSavingForm(true);
    try {
      if (editingRoutine) {
        await updateRoutineConfig(user.uid, editingRoutine.id, draft);
        pushToast('Routine updated.', 'success');
      } else {
        const created = await createRoutine(user.uid, draft);
        loadedLogIdsRef.current.add(created.id);
        setLogsByRoutine((prev) => ({ ...prev, [created.id]: new Map() }));
        if (options.syncToCalendar) {
          const token = getAccessToken();
          if (token) {
            try {
              const tz = preferences.timezone || getLocalTimezone();
              const calRes = await createRoutineCalendarEvent(token, created, tz);
              await updateRoutineCalendarLink(user.uid, created.id, calRes.id, calRes.htmlLink);
              pushToast(`Created "${created.title}" and synced to Google Calendar.`, 'success');
              void loadGoogleCalendarEvents(token);
            } catch (err) {
              if (err instanceof CalendarApiError && err.status === 401) {
                clearAccessToken();
                setCalendarToken(null);
              }
              pushToast(
                `Created "${created.title}". Reconnect Google Calendar to enable sync.`,
                'neutral'
              );
            }
          } else {
            pushToast(
              `Created "${created.title}". Connect Google Calendar to sync reminders.`,
              'neutral'
            );
          }
        } else {
          pushToast(`Created "${created.title}".`, 'success');
        }
      }
      setFormOpen(false);
      setEditingRoutine(null);
    } catch (err) {
      console.error('Failed saving routine:', err);
      pushToast('Could not save routine. Please try again.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleRoutineStatus = async (routine: Routine) => {
    if (!user) return;
    const nextStatus = routine.status === 'active' ? 'paused' : 'active';
    try {
      await updateRoutineStatus(user.uid, routine.id, nextStatus);
      pushToast(
        nextStatus === 'paused' ? `"${routine.title}" paused.` : `"${routine.title}" resumed.`,
        'neutral'
      );
    } catch (err) {
      console.error('Status update failed:', err);
      pushToast('Could not update routine status.', 'error');
    }
  };

  const handleDeleteRoutine = (routine: Routine) => {
    if (!user) return;
    const hasCal = Boolean(routine.calendarEventId);
    setConfirmState({
      title: `Delete "${routine.title}"?`,
      description: hasCal
        ? 'This will permanently delete this routine, all session logs, and remove its linked recurring event from Google Calendar.'
        : 'This will permanently delete this routine and all of its session logs. This action cannot be undone.',
      confirmLabel: 'Delete routine',
      destructive: true,
      onConfirm: async () => {
        if (hasCal) {
          const token = getAccessToken();
          if (token) {
            try {
              await deleteRoutineCalendarEvent(token, routine.calendarEventId);
            } catch (err) {
              console.error('Failed deleting calendar event during routine deletion:', err);
            }
          }
        }
        await deleteRoutineWithLogs(user.uid, routine.id);
        loadedLogIdsRef.current.delete(routine.id);
        setLogsByRoutine((prev) => {
          const next = { ...prev };
          delete next[routine.id];
          return next;
        });
        setSelectedRoutineId((curr) => (curr === routine.id ? null : curr));
        pushToast(`Deleted "${routine.title}".`, 'neutral');
        if (hasCal && getAccessToken()) {
          void loadGoogleCalendarEvents();
        }
      },
    });
  };

  // Session Log Completion & Notes
  const handleToggleSession = async (routine: Routine, date: string, sessionNumber: number) => {
    if (!user) return;
    const currentMap = logsByRoutine[routine.id] || new Map<string, SessionLog>();
    const alreadyDone = currentMap.has(date);

    try {
      if (alreadyDone) {
        await uncompleteRoutineSession(user.uid, routine, date, currentMap.size);
        setLogsByRoutine((prev) => {
          const next = new Map(prev[routine.id] || []);
          next.delete(date);
          return { ...prev, [routine.id]: next };
        });
      } else {
        const log = await completeRoutineSession(
          user.uid,
          routine,
          date,
          sessionNumber,
          '',
          currentMap.size
        );
        setLogsByRoutine((prev) => {
          const next = new Map(prev[routine.id] || []);
          next.set(date, log);
          return { ...prev, [routine.id]: next };
        });
        if (currentMap.size + 1 >= routine.totalSessions) {
          pushToast(`Challenge complete! You finished all ${routine.totalSessions} sessions.`, 'success');
        }
      }
    } catch (err) {
      console.error('Toggle session failed:', err);
      pushToast('Could not update session log.', 'error');
    }
  };

  const handleSaveSessionNote = async (routine: Routine, date: string, note: string) => {
    if (!user) return;
    try {
      await updateSessionNote(user.uid, routine.id, date, note);
      setLogsByRoutine((prev) => {
        const next = new Map(prev[routine.id] || []);
        const existing = next.get(date);
        if (existing) {
          next.set(date, { ...existing, note: note.trim() });
        }
        return { ...prev, [routine.id]: next };
      });
      pushToast('Reflection note saved.', 'success');
    } catch (err) {
      console.error('Note save failed:', err);
      pushToast('Could not save note.', 'error');
    }
  };

  // Google Calendar Sync Actions (with mandatory confirmation for updates/deletes)
  const executeCalendarSync = async (routine: Routine) => {
    if (!user) return;
    const token = getAccessToken();
    if (!token) {
      pushToast('Reconnect Google Calendar to sync this routine.', 'error');
      return;
    }

    setSyncingRoutineId(routine.id);
    try {
      const tz = preferences.timezone || getLocalTimezone();
      const result = routine.calendarEventId
        ? await updateRoutineCalendarEvent(token, routine.calendarEventId, routine, tz)
        : await createRoutineCalendarEvent(token, routine, tz);

      await updateRoutineCalendarLink(user.uid, routine.id, result.id, result.htmlLink);
      pushToast(
        routine.calendarEventId
          ? `Updated "${routine.title}" on Google Calendar.`
          : `Synced "${routine.title}" to Google Calendar.`,
        'success'
      );
      void loadGoogleCalendarEvents(token);
    } catch (err) {
      if (err instanceof CalendarApiError && err.status === 401) {
        clearAccessToken();
        setCalendarToken(null);
        pushToast('Calendar session expired. Please reconnect Google Calendar.', 'error');
      } else {
        pushToast(
          err instanceof Error ? err.message : 'Unable to sync with Google Calendar.',
          'error'
        );
      }
    } finally {
      setSyncingRoutineId(null);
    }
  };

  const handleRequestSyncCalendar = (routine: Routine) => {
    if (!getAccessToken()) {
      void handleReconnectCalendar();
      return;
    }

    if (routine.calendarEventId) {
      // Explicit confirmation before modifying existing Google Calendar event
      setConfirmState({
        title: `Update Google Calendar event?`,
        description: `This will update the existing recurring event for "${routine.title}" on your primary Google Calendar with the latest schedule and reminder settings.`,
        details: [
          `Cadence: ${formatCadenceLabel(routine)} · ${routine.totalSessions} sessions`,
          `Time: ${formatTime12h(routine.reminderTime)} (${routine.durationMinutes} min)`,
        ],
        confirmLabel: 'Update event',
        onConfirm: async () => {
          await executeCalendarSync(routine);
        },
      });
    } else {
      void executeCalendarSync(routine);
    }
  };

  const handleRequestUnlinkCalendar = (routine: Routine) => {
    if (!user || !routine.calendarEventId) return;
    setConfirmState({
      title: 'Remove event from Google Calendar?',
      description: `This will delete the recurring series for "${routine.title}" from your primary Google Calendar. Your routine and progress logs in RoutineTracker will be kept.`,
      confirmLabel: 'Remove from Calendar',
      destructive: true,
      onConfirm: async () => {
        const token = getAccessToken();
        if (token) {
          try {
            await deleteRoutineCalendarEvent(token, routine.calendarEventId);
          } catch (err) {
            if (err instanceof CalendarApiError && err.status === 401) {
              clearAccessToken();
              setCalendarToken(null);
              pushToast('Calendar session expired. Reconnect to remove the event.', 'error');
              return;
            }
            throw err;
          }
        }
        await updateRoutineCalendarLink(user.uid, routine.id, '', '');
        pushToast('Removed linked event from Google Calendar.', 'neutral');
        if (token) void loadGoogleCalendarEvents(token);
      },
    });
  };

  // Preferences & Browser Notifications
  const handleUpdatePreferences = async (
    updates: Pick<UserPreferences, 'notificationsEnabled' | 'defaultLeadMinutes' | 'timezone'>
  ) => {
    if (!user) return;
    setSavingPrefs(true);
    try {
      const saved = await saveUserPreferences(user.uid, updates, prefsExist);
      setPreferences(saved);
      setPrefsExist(true);
      pushToast('Reminder settings saved.', 'success');
    } catch (err) {
      console.error('Failed saving preferences:', err);
      pushToast('Could not save settings.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRequestBrowserPermission = async () => {
    const result = await requestNotificationPermission();
    setPermissionState(result);
    if (result === 'granted') {
      pushToast('Browser reminders enabled.', 'success');
    } else if (result === 'denied') {
      pushToast('Notifications are blocked in your browser settings.', 'error');
    }
  };

  const handleSendTestNotification = () => {
    const sent = triggerBrowserNotification(
      'RoutineTracker reminder',
      'Reminders are working — we will alert you before your next scheduled session.',
      'rt-test'
    );
    if (sent) {
      pushToast('Test browser notification sent.', 'success');
    } else {
      pushToast('In-app reminder active. Allow browser alerts to receive desktop notifications.', 'neutral');
    }
  };

  const handleSendCalendarTestReminder = async () => {
    let token = getAccessToken();
    if (!token) {
      try {
        const result = await connectGoogleCalendar();
        if (!result) return;
        token = result.accessToken;
        setUser(result.user);
        setCalendarToken(token);
      } catch (err) {
        const classified = classifyAuthError(err);
        if (!classified.cancelled) {
          console.warn('Calendar connect failed for test reminder:', err);
        }
        pushToast(classified.message, classified.cancelled ? 'neutral' : 'error');
        return;
      }
    }

    setSendingCalendarTest(true);
    try {
      const tz = preferences.timezone || getLocalTimezone();
      const res = await createTestCalendarReminderEvent(token, tz);
      const timeLabel = res.startsAt.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      pushToast(
        `Test Google Calendar alert scheduled for ${timeLabel}. You will get notified even if this tab is closed.`,
        'success'
      );
      void loadGoogleCalendarEvents(token);
    } catch (err) {
      if (err instanceof CalendarApiError && err.status === 401) {
        clearAccessToken();
        setCalendarToken(null);
        pushToast('Calendar session expired. Please reconnect Google Calendar.', 'error');
      } else {
        pushToast(
          err instanceof Error ? err.message : 'Unable to schedule test Calendar reminder.',
          'error'
        );
      }
    } finally {
      setSendingCalendarTest(false);
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      console.error('Confirmed action failed:', err);
      pushToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setConfirmLoading(false);
    }
  };

  const selectedRoutine = selectedRoutineId
    ? routines.find((r) => r.id === selectedRoutineId) || null
    : null;

  // Loading state while checking auth
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#0B0F17]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-teal-700 dark:border-t-teal-400 animate-spin" />
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Loading RoutineTracker...
          </span>
        </div>
      </div>
    );
  }

  // Signed-out landing gate
  if (needsAuth || !user) {
    return (
      <SignedOutLanding
        onSignIn={handleSignIn}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-[#111827] border-r border-slate-200/90 dark:border-slate-800 z-20">
        <div className="h-16 px-6 flex items-center border-b border-slate-100 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            RoutineTracker
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-brand-gradient-soft text-emerald-900 dark:text-emerald-200'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'Account'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar (compact on mobile to keep aggregate sticky height < 15%) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 bg-white/90 dark:bg-[#111827]/90 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-sm font-bold text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
              RoutineTracker
            </span>
            <h1 className="hidden lg:block font-display text-xl font-bold text-slate-900 dark:text-slate-50 truncate">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingRoutine(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-gradient text-white px-3.5 lg:px-4 py-2 text-xs lg:text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Routine
            </button>

            {/* First-letter email avatar & account menu */}
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-label="Account menu"
                aria-expanded={userMenuOpen}
                title={user.email || user.displayName || 'Account'}
                className="h-9 w-9 lg:h-10 lg:w-10 rounded-full bg-brand-gradient text-white font-display font-semibold text-sm flex items-center justify-center cursor-pointer shadow-xs ring-2 ring-white dark:ring-[#111827] hover:ring-emerald-200 dark:hover:ring-emerald-800 transition-all shrink-0"
              >
                {(user.email?.trim()?.[0] || user.displayName?.trim()?.[0] || 'U').toUpperCase()}
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl py-2 z-50"
                >
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {user.displayName || 'Signed-in account'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user.email}
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1.5 font-medium">
                      Calendar: {calendarToken ? 'Connected' : 'Not connected'}
                    </div>
                  </div>
                  <div className="px-2 pt-2 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDarkMode((d) => !d);
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      {darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        void handleSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-12">
          <div className="lg:hidden mb-4">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          {activeView === 'today' && (
            <TodayView
              routines={routines}
              logsByRoutine={logsByRoutine}
              loading={loadingRoutines}
              onCreateRoutine={() => {
                setEditingRoutine(null);
                setFormOpen(true);
              }}
              onOpenRoutine={(r) => setSelectedRoutineId(r.id)}
              onToggleSession={handleToggleSession}
            />
          )}

          {activeView === 'routines' && (
            <RoutinesView
              routines={routines}
              logsByRoutine={logsByRoutine}
              syncingRoutineId={syncingRoutineId}
              onCreateRoutine={() => {
                setEditingRoutine(null);
                setFormOpen(true);
              }}
              onOpenRoutine={(r) => setSelectedRoutineId(r.id)}
              onSyncCalendar={handleRequestSyncCalendar}
            />
          )}

          {activeView === 'calendar' && (
            <CalendarView
              routines={routines}
              logsByRoutine={logsByRoutine}
              googleEvents={googleEvents}
              loadingGoogleEvents={loadingGoogleEvents}
              googleCalendarError={googleCalendarError}
              needsCalendarReconnect={!calendarToken}
              onRefreshGoogleEvents={() => void loadGoogleCalendarEvents()}
              onReconnectCalendar={() => void handleReconnectCalendar()}
              onOpenRoutine={(r) => setSelectedRoutineId(r.id)}
            />
          )}

          {activeView === 'reminders' && (
            <RemindersView
              routines={routines}
              preferences={preferences}
              permissionState={permissionState}
              hasCalendarToken={Boolean(calendarToken)}
              syncingRoutineId={syncingRoutineId}
              sendingCalendarTest={sendingCalendarTest}
              savingPrefs={savingPrefs}
              onRequestBrowserPermission={() => void handleRequestBrowserPermission()}
              onSendTestNotification={handleSendTestNotification}
              onSendCalendarTestReminder={() => void handleSendCalendarTestReminder()}
              onUpdatePreferences={(updates) => void handleUpdatePreferences(updates)}
              onReconnectCalendar={() => void handleReconnectCalendar()}
              onSyncCalendar={handleRequestSyncCalendar}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (60px high, well inside 15% cap with 52px top bar) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[60px] bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <RoutineFormModal
        open={formOpen}
        editingRoutine={editingRoutine}
        defaultLeadMinutes={preferences.defaultLeadMinutes}
        hasCalendarToken={Boolean(calendarToken)}
        saving={savingForm}
        onClose={() => {
          setFormOpen(false);
          setEditingRoutine(null);
        }}
        onSubmit={handleSubmitRoutine}
      />

      <RoutineDetailDrawer
        routine={selectedRoutine}
        logs={selectedRoutine ? logsByRoutine[selectedRoutine.id] || new Map() : new Map()}
        timezone={preferences.timezone}
        hasCalendarToken={Boolean(calendarToken)}
        syncingCalendar={Boolean(selectedRoutine && syncingRoutineId === selectedRoutine.id)}
        onClose={() => setSelectedRoutineId(null)}
        onEdit={(r) => {
          setEditingRoutine(r);
          setFormOpen(true);
        }}
        onToggleStatus={(r) => void handleToggleRoutineStatus(r)}
        onDelete={handleDeleteRoutine}
        onSyncCalendar={handleRequestSyncCalendar}
        onUnlinkCalendar={handleRequestUnlinkCalendar}
        onToggleSession={handleToggleSession}
        onSaveNote={handleSaveSessionNote}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        details={confirmState?.details}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        loading={confirmLoading}
        onConfirm={() => void executeConfirm()}
        onCancel={() => {
          if (!confirmLoading) setConfirmState(null);
        }}
      />

      {/* Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-auto"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`rounded-xl border px-4 py-3 text-sm shadow-lg flex items-center justify-between gap-3 ${
                toast.tone === 'error'
                  ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                  : toast.tone === 'success'
                    ? 'bg-white dark:bg-[#111827] border-teal-200 dark:border-teal-800 text-slate-900 dark:text-slate-100'
                    : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RoutineTrackerApp />
    </ErrorBoundary>
  );
}
