import type { PausedLessonSnapshot } from '../types.ts';

export interface DesktopShortcutConfig {
  toggleAssistant: string;
  raiseHand: string;
  toggleClassroom: string;
}

export interface DesktopPreferences {
  micDeviceId: string;
  speakerDeviceId: string;
  lowPerfGraphics: boolean;
  launchOnStartup: boolean;
  floatingAssistantVisible: boolean;
  floatingAlwaysOnTop: boolean;
  floatingSize: 'compact' | 'standard' | 'large';
  floatingPosition: { x: number; y: number };
  shortcuts: DesktopShortcutConfig;
}

export const DEFAULT_DESKTOP_PREFS: DesktopPreferences = {
  micDeviceId: '',
  speakerDeviceId: '',
  lowPerfGraphics: false,
  launchOnStartup: false,
  floatingAssistantVisible: false,
  floatingAlwaysOnTop: true,
  floatingSize: 'standard',
  floatingPosition: { x: 24, y: 84 },
  shortcuts: {
    toggleAssistant: 'Ctrl+Shift+M',
    raiseHand: 'Ctrl+Shift+H',
    toggleClassroom: 'Ctrl+Shift+L',
  },
};

const DESKTOP_PREFS_KEY = 'mathbuddy_desktop_prefs_v1';
const LESSON_RECOVERY_KEY = 'mathbuddy_lesson_recovery_v1';

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

export function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__);
}

export async function invokeTauri<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T | null> {
  if (typeof window === 'undefined') return null;
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals })
    .__TAURI_INTERNALS__;
  if (!internals?.invoke) return null;
  try {
    return await internals.invoke<T>(cmd, args);
  } catch {
    return null;
  }
}

export async function listenTauriEvent(
  eventName: string,
  handler: () => void,
): Promise<() => void> {
  if (typeof window === 'undefined') return () => {};
  const tauriGlobal = (
    window as unknown as {
      __TAURI__?: {
        event?: {
          listen: (event: string, cb: () => void) => Promise<() => void>;
        };
      };
    }
  ).__TAURI__;
  if (!tauriGlobal?.event?.listen) return () => {};
  try {
    return await tauriGlobal.event.listen(eventName, handler);
  } catch {
    return () => {};
  }
}

export function loadDesktopPreferences(): DesktopPreferences {
  try {
    const raw = localStorage.getItem(DESKTOP_PREFS_KEY);
    if (!raw) return DEFAULT_DESKTOP_PREFS;
    const parsed = JSON.parse(raw) as Partial<DesktopPreferences>;
    return {
      ...DEFAULT_DESKTOP_PREFS,
      ...parsed,
      floatingPosition: {
        ...DEFAULT_DESKTOP_PREFS.floatingPosition,
        ...(parsed.floatingPosition ?? {}),
      },
      shortcuts: {
        ...DEFAULT_DESKTOP_PREFS.shortcuts,
        ...(parsed.shortcuts ?? {}),
      },
    };
  } catch {
    return DEFAULT_DESKTOP_PREFS;
  }
}

export function saveDesktopPreferences(prefs: DesktopPreferences): void {
  try {
    localStorage.setItem(DESKTOP_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
  if (isTauriDesktop()) {
    void invokeTauri('sync_desktop_preferences', { prefs });
  }
}

export function saveLessonRecoverySnapshot(snapshot: PausedLessonSnapshot | null): void {
  try {
    if (!snapshot) {
      localStorage.removeItem(LESSON_RECOVERY_KEY);
    } else {
      localStorage.setItem(
        LESSON_RECOVERY_KEY,
        JSON.stringify({ savedAt: Date.now(), snapshot }),
      );
    }
  } catch {
    // ignore
  }
  if (isTauriDesktop() && snapshot) {
    void invokeTauri('save_local_lesson_state', { snapshot });
  }
}

export function loadLessonRecoverySnapshot(chapterId: string): PausedLessonSnapshot | null {
  try {
    const raw = localStorage.getItem(LESSON_RECOVERY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; snapshot?: PausedLessonSnapshot };
    if (!parsed.snapshot || parsed.snapshot.chapterId !== chapterId) return null;
    // Expire stale snapshots older than 24h
    if (parsed.savedAt && Date.now() - parsed.savedAt > 24 * 60 * 60 * 1000) return null;
    return parsed.snapshot;
  } catch {
    return null;
  }
}

export function matchesKeyboardShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const parts = shortcut
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  const needCtrl = parts.includes('ctrl') || parts.includes('control');
  const needShift = parts.includes('shift');
  const needAlt = parts.includes('alt');
  const mainKey = parts.find((p) => !['ctrl', 'control', 'shift', 'alt', 'meta'].includes(p));
  if (!mainKey) return false;
  return (
    event.ctrlKey === needCtrl &&
    event.shiftKey === needShift &&
    event.altKey === needAlt &&
    event.key.toLowerCase() === mainKey
  );
}
