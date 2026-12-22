import { useState } from 'react';
import { X } from 'lucide-react';
import {
  completePasswordRecovery,
  isAppwriteClientConfigured,
  sendPasswordRecovery,
  signInWithEmail,
  signInWithGoogleOAuth,
  signUpWithEmail,
} from '../lib/appwrite.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: () => Promise<void> | void;
  appName?: string;
  serverAppwriteConfigured?: boolean;
  recoveryParams?: { userId: string; secret: string } | null;
  onClearRecovery?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'recovery';

export function AuthModal({
  isOpen,
  onClose,
  onAuthenticated,
  appName = "Aaliya's Math Buddy",
  serverAppwriteConfigured = true,
  recoveryParams = null,
  onClearRecovery,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  if (!isOpen) return null;

  const isConfigured = isAppwriteClientConfigured && serverAppwriteConfigured;
  const isCompletingRecovery = Boolean(recoveryParams?.userId && recoveryParams?.secret);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg('');
    setInfoMsg('');
    onClearRecovery?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAppwriteClientConfigured) {
      setErrorMsg('Appwrite client settings are not configured yet.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      if (isCompletingRecovery && recoveryParams) {
        if (password.length < 8) {
          setErrorMsg('New password must be at least 8 characters long.');
          setSubmitting(false);
          return;
        }
        await completePasswordRecovery(recoveryParams.userId, recoveryParams.secret, password);
        onClearRecovery?.();
        setPassword('');
        setMode('signin');
        setInfoMsg('Password updated successfully. You can now sign in with your new password.');
      } else if (mode === 'signin') {
        await signInWithEmail(email, password);
        await onAuthenticated();
        onClose();
      } else if (mode === 'signup') {
        if (password.length < 8) {
          setErrorMsg('Password must be at least 8 characters long.');
          setSubmitting(false);
          return;
        }
        await signUpWithEmail(email, password, name);
        await onAuthenticated();
        onClose();
      } else {
        await sendPasswordRecovery(email);
        setInfoMsg('Password recovery link sent. Please check your email inbox.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please check your details and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = () => {
    setErrorMsg('');
    if (!isAppwriteClientConfigured) {
      setErrorMsg('Appwrite client settings are not configured yet.');
      return;
    }
    signInWithGoogleOAuth();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E29] p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {appName} · Appwrite Auth
            </p>
            <h2
              id="auth-modal-title"
              className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-50 mt-0.5"
            >
              {isCompletingRecovery
                ? 'Set new password'
                : mode === 'signin'
                  ? 'Welcome back'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Reset password'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isConfigured && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            Appwrite is not connected yet. Set <code>VITE_APPWRITE_ENDPOINT</code> and{' '}
            <code>VITE_APPWRITE_PROJECT_ID</code> (plus server keys) in your environment variables,
            then run <code>npm run setup:appwrite</code> to enable sign-in and saving progress.
          </div>
        )}

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['signin', 'Sign In'],
              ['signup', 'Create Account'],
              ['recovery', 'Forgot'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => switchMode(key)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === key
                  ? 'bg-white dark:bg-[#151E29] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200">
            {infoMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Student name"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          )}

          {!isCompletingRecovery && (
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          )}

          {(isCompletingRecovery || mode !== 'recovery') && (
            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                {isCompletingRecovery ? 'New Password' : 'Password'}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={
                  isCompletingRecovery || mode === 'signup' ? 'new-password' : 'current-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  isCompletingRecovery || mode === 'signup' ? 'At least 8 characters' : 'Your password'
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D131A] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isAppwriteClientConfigured}
            className="w-full py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : isCompletingRecovery
                ? 'Update Password'
                : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Recovery Email'}
          </button>
        </form>

        {!isCompletingRecovery && mode !== 'recovery' && (
          <>
            <div className="relative flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>
            <button
              type="button"
              disabled={!isAppwriteClientConfigured}
              onClick={handleGoogle}
              className="w-full py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              Continue with Google
            </button>
          </>
        )}
      </div>
    </div>
  );
}
