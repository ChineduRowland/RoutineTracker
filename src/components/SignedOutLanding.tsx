import { useState } from 'react';
import { Bell, CalendarDays, Layers, Moon, Sun } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

const HERO_IMAGE = '/src/assets/images/hero_routine_desk_1798141540599.jpg';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  notice,
  darkMode,
  onToggleDarkMode,
}: SignedOutLandingProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Brand — minimal action */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          RoutineTracker
        </span>
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 pb-16 pt-6 lg:pt-10 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Column: Copy + Google Connect */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1
              className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.08]"
              style={{ textWrap: 'balance' }}
            >
              Build <span className="text-brand-gradient">consistency</span> across every challenge
              that matters.
            </h1>
            <p className="mt-5 text-base sm:text-[17px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-[54ch]">
              Run a 25-day LinkedIn posting streak, a 45-day comeback challenge, or a 21-day prayer
              and fasting season side by side. Set daily or custom-interval schedules, log each
              session, and keep upcoming reminders synced with Google Calendar.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Save your private routines immediately. Connect Google Calendar optionally inside
                the app with your permission.
              </span>
            </div>

            {notice && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
              >
                {notice}
              </div>
            )}
          </div>

          {/* Right Column: Editorial Image */}
          <div className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[280px] sm:min-h-[360px] lg:min-h-[440px] overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-200 dark:bg-slate-800">
              {!imgFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Minimalist linen journal and pen on a sunlit architectural desk"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-slate-200 via-teal-50 to-slate-300 dark:from-slate-800 dark:via-teal-950 dark:to-slate-900 flex items-center justify-center p-8 text-center">
                  <span className="font-display text-2xl font-semibold text-slate-700 dark:text-slate-300">
                    Steady daily rhythm
                  </span>
                </div>
              )}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/55 via-slate-950/20 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between text-xs font-medium text-white/95">
                <span>Daily · Interval · Weekday schedules</span>
                <span className="font-mono-num">Google Calendar sync</span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 3-Column Capability Strip */}
        <section
          aria-label="What connecting unlocks"
          className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-8"
        >
          <div>
            <Layers className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
              Multiple custom challenges
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Customize duration, category, notes, and repeat cadence — daily, every N days, or
              selected weekdays.
            </p>
          </div>
          <div>
            <CalendarDays className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
              Connected to Google Calendar
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Sync recurring session series directly to your Google Calendar and view upcoming
              schedule items in one place.
            </p>
          </div>
          <div>
            <Bell className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
              Timely schedule reminders
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Choose lead times for browser notifications and calendar pop-ups, or export standard
              .ics files for any calendar app.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
