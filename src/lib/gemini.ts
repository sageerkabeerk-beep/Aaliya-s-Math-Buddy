import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;
let cachedAudioClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

// TTS and transcription models (gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts) require v1beta.
export function getGeminiAudioClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  if (!cachedAudioClient) {
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioClient;
}

export const TUTOR_MODEL = 'gemini-helium';

// gemini-helium defaults to thinking_level "high", which adds several seconds per turn.
// "minimal" delivers instant Gemini-like replies for classroom chat; "low" keeps quizzes accurate and fast.
export const FAST_THINKING_CONFIG = { thinking_level: 'minimal' as const };
export const LOW_THINKING_CONFIG = { thinking_level: 'low' as const };

export function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : 'Unable to reach the AI teacher service.';
  if (/API_KEY_INVALID|PERMISSION_DENIED|not configured/i.test(raw)) {
    return {
      status: 503,
      message: 'The AI teacher service key needs to be checked in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: 'The AI teacher is temporarily busy (rate limit reached). Please try again in a moment.',
    };
  }
  return { status: 502, message: raw };
}
