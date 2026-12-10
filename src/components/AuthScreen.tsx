import { useState } from 'react';
import { Moon, Sun, AlertCircle, MessageSquare } from 'lucide-react';

interface AuthScreenProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function AuthScreen({
  onSignIn,
  signingIn,
  authError,
  isDark,
  onToggleTheme,
}: AuthScreenProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => e.preventDefault()}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Relay
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#channels"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('capabilities')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Channels
            </a>
            <a
              href="#direct-messages"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('capabilities')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Direct Messages
            </a>
            <a
              href="#presence"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('capabilities')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Live Presence
            </a>
            <a
              href="#security"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('capabilities')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-column editorial split */}
      <main id="top" className="flex-1 flex items-center">
        <div className="w-full max-w-[1280px] mx-auto px-6 lg:px-10 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
            {/* Left column: Focal value & sign-in action */}
            <div className="lg:col-span-6 flex flex-col justify-between py-2 space-y-10">
              <div className="space-y-6">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  Real-time messaging workspace · Verified Google sign-in
                </p>

                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.1] text-balance max-w-xl">
                  Focused real-time messaging for your team.
                </h1>

                <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
                  Create public and private channels, start direct conversations with teammates,
                  and stay in sync with instant Firestore-backed message delivery and live presence.
                </p>

                <div className="pt-2 space-y-3 max-w-sm">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={signingIn}
                    className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 whitespace-nowrap"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.15 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.17s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.27z"
                      />
                    </svg>
                    {signingIn ? 'Signing in with Google…' : 'Continue with Google'}
                  </button>

                  {authError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Your email stays isolated in a private owner-only account record.
                  </p>
                </div>
              </div>

              {/* Structured capabilities list with subtle hairline dividers */}
              <div
                id="capabilities"
                className="border-t border-slate-200 dark:border-slate-800 pt-6 grid grid-cols-1 sm:grid-cols-3 gap-6"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Public & Private Rooms
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Organize conversations by topic with membership-gated privacy.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    1-on-1 Direct Messages
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Message any discoverable teammate with instant thread quoting.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Live Presence & Typing
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    See who is online, away, or actively composing in real time.
                  </p>
                </div>
              </div>
            </div>

            {/* Right column: Sunlit architectural studio photograph */}
            <div className="lg:col-span-6 flex">
              <div className="relative w-full min-h-[360px] lg:min-h-[540px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/auth_workspace_hero_1796928930725.jpg"
                    alt="Sunlit modern studio workspace with pale oak desk and tall industrial windows"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 text-slate-500 dark:text-slate-400 gap-3">
                    <MessageSquare className="w-10 h-10 text-blue-600 dark:text-blue-400" />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Relay Workspace
                    </span>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6 sm:p-8">
                  <p className="text-sm font-medium text-white">
                    Calm, chronological team communication
                  </p>
                  <p className="text-xs text-slate-200 mt-1">
                    Instant sync across browser tabs and devices · Edit, reply, and search messages in place
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
