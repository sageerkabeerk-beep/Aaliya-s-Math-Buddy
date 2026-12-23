import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, EyeOff, Hand, LogOut, Moon, Sun } from 'lucide-react';
import {
  authFetch,
  getCurrentAppwriteUser,
  isAppwriteClientConfigured,
  logOut,
  pingAppwrite,
} from './lib/appwrite.ts';
import { invokeTauri, isTauriDesktop, listenTauriEvent } from './lib/desktop-bridge.ts';
import {
  GENERATED_IMAGES,
  type AchievementRow,
  type AiConfig,
  type AppSettings,
  type AppUser,
  type NotificationRow,
  type ScheduleBlock,
  type StudentProfile,
  type StudentProgressRow,
  type TextbookChapter,
} from './types.ts';
import { ClassroomView } from './components/ClassroomView.tsx';
import { TextbookView } from './components/TextbookView.tsx';
import { PracticeView } from './components/PracticeView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AdminConsoleView } from './components/AdminConsoleView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { StreakFlameBadge } from './components/StreakFlameBadge.tsx';
import { collectSubjects, getSubjectPreset } from './lib/subjects.ts';

type PageKey = 'home' | 'classroom' | 'textbook' | 'practice' | 'reports' | 'admin';

export default function App() {
  const [page, setPage] = useState<PageKey>('home');
  const [darkMode, setDarkMode] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [authUser, setAuthUser] = useState<Awaited<ReturnType<typeof getCurrentAppwriteUser>>>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [recoveryParams, setRecoveryParams] = useState<{ userId: string; secret: string } | null>(null);
  const [serverAppwriteConfigured, setServerAppwriteConfigured] = useState(true);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [aiConfig, setAiConfig] = useState<AiConfig | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [chapters, setChapters] = useState<TextbookChapter[]>([]);
  const [homeSubject, setHomeSubject] = useState<string>('All');
  const [progress, setProgress] = useState<StudentProgressRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [practiceChapterId, setPracticeChapterId] = useState<string | null>(null);
  const [dailySchedule, setDailySchedule] = useState<ScheduleBlock[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const reloadChapters = async (focusChapterId?: string) => {
    try {
      const chData = await fetch('/api/chapters').then((r) => r.json());
      const list: TextbookChapter[] = chData.chapters ?? [];
      setChapters(list);
      if (focusChapterId) {
        setActiveChapterId(focusChapterId);
      } else if (list[0]) {
        setActiveChapterId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0]!.id));
      } else {
        setActiveChapterId(null);
      }
      setHomeSubject((prev) =>
        prev === 'All' || list.some((c) => c.subject.toLowerCase() === prev.toLowerCase())
          ? prev
          : 'All',
      );
    } catch {
      // keep existing chapters
    }
  };

  useEffect(() => {
    // Load public textbook catalog & school schedule immediately
    Promise.all([
      fetch('/api/chapters').then((r) => r.json()),
      fetch('/api/public/meta').then((r) => r.json()),
    ])
      .then(([chData, metaData]) => {
        const list: TextbookChapter[] = chData.chapters ?? [];
        setChapters(list);
        if (list[0]) setActiveChapterId((prev) => prev ?? list[0]!.id);
        if (typeof metaData.appwriteConfigured === 'boolean') {
          setServerAppwriteConfigured(metaData.appwriteConfigured);
        }
        if (Array.isArray(metaData.dailySchedule)) {
          setDailySchedule(metaData.dailySchedule);
        }
        if (metaData.appName || metaData.schoolName) {
          setSettings((prev) =>
            prev ?? {
              settingKey: 'global',
              appName: metaData.appName ?? "Aaliya's Math Buddy",
              schoolName: metaData.schoolName ?? 'The Oxford School, Trivandrum, Kerala',
              defaultLanguage: 'en',
              dailyScheduleJson: Array.isArray(metaData.dailySchedule) ? metaData.dailySchedule : [],
              monitoringGlobalEnabled: true,
              notificationsEnabled: true,
              maintenanceMode: Boolean(metaData.maintenanceMode),
              enabledModulesJson: metaData.enabledModules ?? {
                classroom3d: true,
                visualDemos: true,
                voiceTutor: true,
                malayalamAssist: true,
                assessments: true,
                parentPortal: true,
                monitoring: true,
              },
            },
          );
        }
        if (metaData.teacherName) {
          setAiConfig((prev) =>
            prev ?? {
              configKey: 'default',
              teacherName: metaData.teacherName,
              avatarStyle: metaData.avatarStyle ?? 'classic_teal',
              voiceName: 'studio:Kore',
              personality: '',
              englishRatioPct: 92,
              malayalamAssistEnabled: true,
              systemPromptAddon: '',
            },
          );
        }
      })
      .catch(() => {
        setErrorMsg('Could not load textbook chapters. Please refresh.');
      });
  }, []);

  const loadAccountData = async () => {
    try {
      const [meRes, progRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/progress'),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setAppUser(me.user);
        setStudentProfile(me.studentProfile);
        if (me.aiConfig) setAiConfig(me.aiConfig);
        if (me.settings) {
          setSettings(me.settings);
          setDailySchedule(me.settings.dailyScheduleJson ?? []);
        }
        setNotifications(me.notifications ?? []);
      } else {
        const err = await meRes.json().catch(() => ({}));
        setErrorMsg(err.error || 'Unable to load account details.');
      }
      if (progRes.ok) {
        const pd = await progRes.json();
        setProgress(pd.progress ?? []);
        setAchievements(pd.achievements ?? []);
      }
    } catch {
      // handled cleanly in UI
    }
  };

  const syncSession = async () => {
    const user = await getCurrentAppwriteUser();
    setAuthUser(user);
    setAuthReady(true);
    if (user) {
      await loadAccountData();
    } else {
      setAppUser(null);
      setStudentProfile(null);
      setProgress([]);
      setAchievements([]);
      setNotifications([]);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let urlChanged = false;
    if (params.get('authError') === 'oauth') {
      setErrorMsg('Google sign-in was cancelled or could not complete. Please try again.');
      params.delete('authError');
      urlChanged = true;
    }
    const recUserId = params.get('userId');
    const recSecret = params.get('secret');
    if (recUserId && recSecret) {
      setRecoveryParams({ userId: recUserId, secret: recSecret });
      setAuthModalOpen(true);
      params.delete('userId');
      params.delete('secret');
      urlChanged = true;
    }
    if (urlChanged) {
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`,
      );
    }
    void pingAppwrite();
    void syncSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isTauriDesktop()) return;
    let unlisten: (() => void) | null = null;
    void listenTauriEvent('desktop-raise-hand', () => {
      if (authUser) setPage('classroom');
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, [authUser]);

  const handleSignIn = () => {
    setErrorMsg('');
    setAuthModalOpen(true);
  };

  const handleSignOut = async () => {
    await logOut();
    setAuthUser(null);
    setAppUser(null);
    setStudentProfile(null);
    setProgress([]);
    setAchievements([]);
    setNotifications([]);
    setPage('home');
  };

  const navigate = (target: PageKey) => {
    setErrorMsg('');
    if ((target === 'classroom' || target === 'practice' || target === 'reports' || target === 'admin') && !authUser) {
      handleSignIn();
      return;
    }
    setPage(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeChapter =
    chapters.find((c) => c.id === activeChapterId) ?? chapters[0] ?? null;

  const isAdmin = appUser?.role === 'super_admin' || appUser?.role === 'admin';
  const studentName = studentProfile?.fullName ?? appUser?.displayName ?? 'Aaliya';
  const teacherName = aiConfig?.teacherName ?? 'Meera Teacher';
  const appName = settings?.appName ?? "Aaliya's Math Buddy";
  const completedChapters = progress.filter((p) => p.status === 'completed').length;
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    if (typeof document !== 'undefined' && appName) {
      document.title = appName;
    }
  }, [appName]);
  const isFloatingAssistantMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'floating-assistant';

  if (isFloatingAssistantMode) {
    return (
      <div className="min-h-screen w-full bg-transparent flex items-center justify-center p-2 select-none">
        <div className="w-full max-w-[264px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#151E29]/95 shadow-2xl overflow-hidden">
          <div
            data-tauri-drag-region=""
            className="px-3 py-2 bg-slate-100/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-grab"
          >
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              {teacherName}
            </span>
            <button
              type="button"
              onClick={() => {
                if (isTauriDesktop()) {
                  void invokeTauri('toggle_floating_meera', { visible: false });
                } else {
                  window.location.search = '';
                }
              }}
              aria-label="Hide floating teacher assistant"
              className="p-1 rounded-md text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-3.5 flex flex-col items-center text-center space-y-3">
            <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-teal-600 shadow-md">
              <img
                src={GENERATED_IMAGES.teacherAvatar}
                alt={teacherName}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 right-1 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#151E29]" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Hi {studentName}!
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeChapter
                  ? `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}`
                  : 'Ready to help with Grade 5 Maths'}
              </p>
            </div>
            <div className="w-full space-y-2">
              <button
                type="button"
                onClick={() => {
                  if (isTauriDesktop()) {
                    void invokeTauri('trigger_floating_raise_hand');
                  } else {
                    window.location.search = '';
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700 transition-colors"
              >
                <Hand className="w-3.5 h-3.5" />
                Raise Hand · Ask Doubt
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isTauriDesktop()) {
                    void invokeTauri('open_main_classroom');
                  } else {
                    window.location.search = '';
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Classroom
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-[#111827] dark:bg-[#0D131A] dark:text-[#F1F5F9]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0D131A]/95 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          {appName}
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          {([
            ['home', 'Home'],
            ['classroom', 'Classroom'],
            ['textbook', 'Textbook'],
            ['practice', 'Practice'],
            ['reports', 'Reports'],
            ...(isAdmin ? ([['admin', 'Admin']] as const) : []),
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => navigate(key)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                page === key
                  ? 'text-teal-800 dark:text-teal-300 border-teal-700 dark:border-teal-400'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {!authReady ? (
            <span className="text-xs text-slate-400 whitespace-nowrap">Loading...</span>
          ) : authUser ? (
            <>
              <StreakFlameBadge
                streakDays={studentProfile?.streakDays ?? 1}
                studentName={studentName}
                size="sm"
                align="right"
              />
              <button
                type="button"
                onClick={() => navigate('classroom')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Classroom
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Mobile compact nav */}
      <div className="md:hidden flex items-center gap-1 overflow-x-auto px-4 py-2 bg-white dark:bg-[#151E29] border-b border-slate-200 dark:border-slate-800">
        {([
          ['home', 'Home'],
          ['classroom', 'Classroom'],
          ['textbook', 'Textbook'],
          ['practice', 'Practice'],
          ['reports', 'Reports'],
          ...(isAdmin ? ([['admin', 'Admin']] as const) : []),
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => navigate(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              page === key
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main content container */}
      <main
        className={
          page === 'classroom'
            ? 'flex-1 w-full max-w-[1680px] mx-auto px-3 sm:px-5 py-3 space-y-3'
            : 'flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-8 space-y-8'
        }
      >
        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {page === 'home' && (
          <div className="space-y-10">
            {/* Hero 2-column balanced split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  The Oxford School, Trivandrum, Kerala · Grade 5 · English &amp; മലയാളം
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.12]">
                  Learn Mathematics. Understand Everything. Enjoy Every Step.
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  &ldquo;Hello {studentName}! I am {teacherName}, your personal mathematics teacher. We are going to learn mathematics together through visual demonstrations, interactive blackboards, and friendly challenges. Don&apos;t worry about mistakes — mistakes help us learn!&rdquo;
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('classroom')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                  >
                    {authUser ? 'Continue Learning' : 'Start Learning'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPracticeChapterId(null);
                      navigate('practice');
                    }}
                    className="px-5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    Friendly Start Quiz
                  </button>
                </div>
              </div>
              <div className="lg:col-span-6">
                <div className="h-64 sm:h-80 lg:h-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <img
                    src={GENERATED_IMAGES.classroomBanner}
                    alt="Sunlit Trivandrum Grade 5 mathematics classroom desk and teal blackboard"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Full-width 4-column status strip below hero */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-slate-200 dark:border-slate-800 py-5">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Textbook Chapters</div>
                <div className="font-display text-2xl font-semibold font-mono-num mt-0.5">
                  {authUser ? `${completedChapters} / ${chapters.length || 14}` : chapters.length || 14}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">Learning Streak</div>
                <StreakFlameBadge
                  streakDays={studentProfile?.streakDays ?? 1}
                  studentName={studentName}
                  size="lg"
                  align="left"
                />
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Adaptive Level</div>
                <div className="font-display text-2xl font-semibold font-mono-num mt-0.5">
                  Level {studentProfile?.currentLevel ?? 1}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Study Minutes</div>
                <div className="font-display text-2xl font-semibold font-mono-num mt-0.5">
                  {studentProfile?.totalMinutes ?? 0} min
                </div>
              </div>
            </section>

            {/* Daily 30-minute programme */}
            {dailySchedule.length > 0 && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold">Today&apos;s 30-Minute Learning Programme</h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Flexible daily plan · customizable by Super Admin
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {dailySchedule.map((block, i) => (
                    <div
                      key={block.label}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29]"
                    >
                      <div className="text-xs font-mono-num text-teal-700 dark:text-teal-400">
                        {i + 1}. {block.minutes} min
                      </div>
                      <div className="text-sm font-semibold mt-1">{block.label}</div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{block.purpose}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Achievements strip (when unlocked) */}
            {achievements.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display text-xl font-semibold">Unlocked Achievements</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {achievements.map((a) => (
                    <div
                      key={a.id}
                      className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20"
                    >
                      <div className="text-sm font-semibold text-amber-900 dark:text-amber-300">{a.title}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Chapters Roadmap by Subject */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-semibold">
                  {homeSubject === 'All'
                    ? chapters.length > 0
                      ? `${chapters.length} Chapters · ${collectSubjects(chapters).join(' & ')}`
                      : 'No Textbooks Added Yet'
                    : `${homeSubject} · ${getSubjectPreset(homeSubject).defaultTextbook}`}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('textbook')}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  {isAdmin ? 'Manage subjects & chapters' : 'Open full textbook index'}
                </button>
              </div>
              {collectSubjects(chapters).length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHomeSubject('All')}
                    className={`px-3 py-1 text-xs font-medium rounded-lg border transition-colors ${
                      homeSubject === 'All'
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    All Subjects
                  </button>
                  {collectSubjects(chapters).map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setHomeSubject(subj)}
                      className={`px-3 py-1 text-xs font-medium rounded-lg border transition-colors ${
                        homeSubject.toLowerCase() === subj.toLowerCase()
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {subj}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {chapters
                  .filter(
                    (ch) =>
                      homeSubject === 'All' ||
                      ch.subject.toLowerCase() === homeSubject.toLowerCase(),
                  )
                  .map((ch) => {
                  const p = progress.find((item) => item.chapterId === ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setActiveChapterId(ch.id);
                        navigate('classroom');
                      }}
                      className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] hover:border-teal-600 transition-colors flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          {ch.subject} · Chapter {ch.chapterNumber} · Pages {ch.startPage}–{ch.endPage}
                        </div>
                        <div className="font-display text-base font-semibold mt-1 text-slate-900 dark:text-slate-100">
                          {ch.title}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">
                          {ch.summary}
                        </p>
                      </div>
                      <div className="w-full pt-2">
                        <div className="flex justify-between text-[11px] font-mono-num text-slate-500 mb-1">
                          <span>{p?.status === 'completed' ? 'Completed' : p ? `Step ${p.currentStep}/10` : 'Ready to start'}</span>
                          <span>{p?.completionPct ?? 0}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-teal-700 transition-all"
                            style={{ width: `${p?.completionPct ?? 0}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {page === 'classroom' && authUser && (
          activeChapter ? (
            <ClassroomView
              chapters={chapters}
              activeChapter={activeChapter}
              onSelectChapter={(ch) => setActiveChapterId(ch.id)}
              aiConfig={aiConfig}
              progress={progress}
              onProgressUpdated={loadAccountData}
              studentName={studentName}
              reducedMotion={reducedMotion}
              onToggleReducedMotion={() => setReducedMotion((v) => !v)}
              onGoToPractice={(chId) => {
                setPracticeChapterId(chId);
                setPage('practice');
              }}
            />
          ) : (
            <div className="max-w-xl mx-auto my-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-8 text-center space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                No Textbooks or Chapters Added Yet
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isAdmin
                  ? 'Add a subject, chapter, or upload a textbook PDF in Textbook or Admin to start teaching.'
                  : 'Ask your school admin or parent to add subjects and textbooks for your class.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('textbook')}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800"
                >
                  Open Textbook Library
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('admin')}
                    className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Open Admin Console
                  </button>
                )}
              </div>
            </div>
          )
        )}

        {page === 'textbook' && (
          <TextbookView
            chapters={chapters}
            progress={progress}
            user={appUser}
            onOpenInClassroom={(ch) => {
              setActiveChapterId(ch.id);
              navigate('classroom');
            }}
            onChaptersChanged={(saved) => void reloadChapters(saved?.id)}
          />
        )}

        {page === 'practice' && authUser && (
          <PracticeView
            chapters={chapters}
            initialChapterId={practiceChapterId}
            onQuizCompleted={loadAccountData}
          />
        )}

        {page === 'reports' && authUser && <ReportsView />}

        {page === 'admin' && appUser && isAdmin && (
          <AdminConsoleView
            currentUser={appUser}
            chapters={chapters}
            onSettingsUpdated={loadAccountData}
            onChaptersChanged={() => void reloadChapters()}
          />
        )}
      </main>

      {/* Clean footer with theme switch and account control */}
      <footer
        className={`border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D131A] px-4 sm:px-8 py-5 no-print ${
          page === 'classroom' ? 'lg:hidden' : ''
        }`}
      >
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            {appName} · {settings?.schoolName ?? 'The Oxford School, Trivandrum, Kerala'}
            {unreadNotifs > 0 ? ` · ${unreadNotifs} unread report update${unreadNotifs === 1 ? '' : 's'}` : ''}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? 'Light mode' : 'Dark mode'}
            </button>
            {authUser && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out ({appUser?.displayName ?? authUser.email})
              </button>
            )}
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={syncSession}
        appName={appName}
        serverAppwriteConfigured={serverAppwriteConfigured && isAppwriteClientConfigured}
        recoveryParams={recoveryParams}
        onClearRecovery={() => setRecoveryParams(null)}
      />
    </div>
  );
}
