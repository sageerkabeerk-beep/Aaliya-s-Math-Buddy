import { useEffect, useState } from 'react';
import { Monitor, Sliders, X } from 'lucide-react';
import {
  DEFAULT_DESKTOP_PREFS,
  isTauriDesktop,
  type DesktopPreferences,
} from '../lib/desktop-bridge.ts';

interface DesktopClassroomControlsModalProps {
  isOpen: boolean;
  prefs: DesktopPreferences;
  handsFreeInterrupt: boolean;
  onToggleHandsFreeInterrupt: () => void;
  onUpdatePrefs: (next: DesktopPreferences) => void;
  onClose: () => void;
}

export function DesktopClassroomControlsModal({
  isOpen,
  prefs,
  handsFreeInterrupt,
  onToggleHandsFreeInterrupt,
  onUpdatePrefs,
  onClose,
}: DesktopClassroomControlsModalProps) {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [deviceNote, setDeviceNote] = useState('');

  useEffect(() => {
    if (!isOpen || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    let active = true;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (!active) return;
        setMics(devices.filter((d) => d.kind === 'audioinput'));
        setSpeakers(devices.filter((d) => d.kind === 'audiooutput'));
      })
      .catch(() => {
        if (active) setDeviceNote('Grant microphone permission once to see named audio devices.');
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-controls-title"
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2
              id="desktop-controls-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Desktop Audio, Shortcuts &amp; Companion Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close desktop settings"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <Monitor className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <span>
              Runtime:{' '}
              <strong>{isTauriDesktop() ? 'Windows Desktop App (Tauri 2)' : 'Desktop Web Workspace'}</strong>
            </span>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              Microphone &amp; Speaker Setup
            </div>
            <label className="block space-y-1">
              <span className="text-slate-500 dark:text-slate-400">Microphone input</span>
              <select
                value={prefs.micDeviceId}
                onChange={(e) => onUpdatePrefs({ ...prefs, micDeviceId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100"
              >
                <option value="">System Default Microphone</option>
                {mics.map((m, idx) => (
                  <option key={m.deviceId || idx} value={m.deviceId}>
                    {m.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-500 dark:text-slate-400">Speaker / Headset output</span>
              <select
                value={prefs.speakerDeviceId}
                onChange={(e) => onUpdatePrefs({ ...prefs, speakerDeviceId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100"
              >
                <option value="">System Default Speakers / Headset</option>
                {speakers.map((s, idx) => (
                  <option key={s.deviceId || idx} value={s.deviceId}>
                    {s.label || `Speaker ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
            {deviceNote && <p className="text-[11px] text-slate-500">{deviceNote}</p>}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              Voice &amp; Floating Teacher Assistant
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={handsFreeInterrupt}
                onChange={onToggleHandsFreeInterrupt}
                className="mt-0.5 rounded border-slate-300 accent-teal-700"
              />
              <span>
                <strong className="block text-slate-800 dark:text-slate-100">
                  Hands-free voice interruption
                </strong>
                <span className="text-slate-500 dark:text-slate-400">
                  Activates microphone only after your click, using hardware echo cancellation and noise reduction so Meera&apos;s own voice never triggers interruption.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.floatingAssistantVisible}
                onChange={(e) =>
                  onUpdatePrefs({ ...prefs, floatingAssistantVisible: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 accent-teal-700"
              />
              <span>
                <strong className="block text-slate-800 dark:text-slate-100">
                  Show floating Meera companion widget
                </strong>
                <span className="text-slate-500 dark:text-slate-400">
                  Draggable, resizable always-on-top corner assistant with quick Raise Hand button.
                </span>
              </span>
            </label>

            {prefs.floatingAssistantVisible && (
              <div className="pl-6 flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">Character size:</span>
                {(['compact', 'standard', 'large'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onUpdatePrefs({ ...prefs, floatingSize: sz })}
                    className={`px-2.5 py-1 rounded-md capitalize border ${
                      prefs.floatingSize === sz
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            )}

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.lowPerfGraphics}
                onChange={(e) => onUpdatePrefs({ ...prefs, lowPerfGraphics: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 accent-teal-700"
              />
              <span>
                <strong className="block text-slate-800 dark:text-slate-100">
                  Low-performance graphics mode
                </strong>
                <span className="text-slate-500 dark:text-slate-400">
                  Reduces 3D shadows and motion for older Windows laptops.
                </span>
              </span>
            </label>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                Keyboard Shortcuts
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdatePrefs({ ...prefs, shortcuts: DEFAULT_DESKTOP_PREFS.shortcuts })
                }
                className="text-[11px] text-teal-700 dark:text-teal-400 hover:underline"
              >
                Reset defaults
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Raise Hand</span>
                <input
                  type="text"
                  value={prefs.shortcuts.raiseHand}
                  onChange={(e) =>
                    onUpdatePrefs({
                      ...prefs,
                      shortcuts: { ...prefs.shortcuts, raiseHand: e.target.value },
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] font-mono text-[11px]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Show / Hide Meera</span>
                <input
                  type="text"
                  value={prefs.shortcuts.toggleAssistant}
                  onChange={(e) =>
                    onUpdatePrefs({
                      ...prefs,
                      shortcuts: { ...prefs.shortcuts, toggleAssistant: e.target.value },
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] font-mono text-[11px]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Fullscreen</span>
                <input
                  type="text"
                  value={prefs.shortcuts.toggleClassroom}
                  onChange={(e) =>
                    onUpdatePrefs({
                      ...prefs,
                      shortcuts: { ...prefs.shortcuts, toggleClassroom: e.target.value },
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] font-mono text-[11px]"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
