export type TtsEngine = 'gemini-lite' | 'gemini-studio' | 'browser';

export interface VoiceModelOption {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  engine: TtsEngine;
  geminiModel?: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  geminiVoice?: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  accent: string;
  gender: 'female' | 'male';
  enStyle: string;
  mlStyle: string;
  pitchHint: number;
  rateHint: number;
}

export const DEFAULT_VOICE_MODEL_ID = 'lite:Kore';

export const VOICE_MODEL_OPTIONS: VoiceModelOption[] = [
  {
    id: 'lite:Kore',
    label: 'Meera · Indian English Female (Warm)',
    shortLabel: 'Meera (Warm)',
    description: 'Natural, human-like Indian English female teacher with gentle pacing.',
    engine: 'gemini-lite',
    geminiModel: 'gemini-3.8-flash-lite-tts',
    geminiVoice: 'Kore',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Warm, calm, genuinely human-like Indian English female Grade 5 mathematics teacher from Kerala. Clear Indian English accent, soft smile in the voice, gentle natural pauses between math steps, encouraging and patient.',
    mlStyle:
      'Warm, natural Kerala Malayalam female school teacher speaking gently, clearly, and slightly slowly so a Grade 5 student can easily understand every word.',
    pitchHint: 1.04,
    rateHint: 0.93,
  },
  {
    id: 'studio:Kore',
    label: 'Meera HD · Studio Expressive Female',
    shortLabel: 'Meera HD',
    description: 'Flagship expressive studio voice for extra-lifelike warmth and intonation.',
    engine: 'gemini-studio',
    geminiModel: 'gemini-3.8-flash-tts',
    geminiVoice: 'Kore',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Expressive, lifelike, caring Indian English female primary-school teacher from South India. Natural conversational breath, clear pronunciation of numbers and terms, reassuring and joyful classroom tone.',
    mlStyle:
      'Expressive, caring Kerala Malayalam female teacher speaking naturally with warm tone and clear, slow pronunciation suitable for a 10-year-old student.',
    pitchHint: 1.04,
    rateHint: 0.92,
  },
  {
    id: 'lite:Zephyr',
    label: 'Ananya · Indian English Female (Bright)',
    shortLabel: 'Ananya (Bright)',
    description: 'Cheerful, upbeat Indian English female teacher voice.',
    engine: 'gemini-lite',
    geminiModel: 'gemini-3.8-flash-lite-tts',
    geminiVoice: 'Zephyr',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Cheerful, bright, approachable young Indian English female teacher. Clear Indian English cadence, enthusiastic when explaining math examples, warm and supportive.',
    mlStyle:
      'Bright, friendly Kerala Malayalam female teacher speaking clearly and warmly to a Grade 5 student.',
    pitchHint: 1.08,
    rateHint: 0.96,
  },
  {
    id: 'studio:Zephyr',
    label: 'Ananya HD · Studio Bright Female',
    shortLabel: 'Ananya HD',
    description: 'Studio-grade bright, lively Indian English female voice.',
    engine: 'gemini-studio',
    geminiModel: 'gemini-3.8-flash-tts',
    geminiVoice: 'Zephyr',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Lively, warm, studio-quality Indian English female math mentor. Natural human phrasing, slight pauses before key math formulas, encouraging and bright.',
    mlStyle:
      'Lively, warm Kerala Malayalam female teacher speaking clearly with gentle pacing for a young learner.',
    pitchHint: 1.08,
    rateHint: 0.95,
  },
  {
    id: 'lite:Puck',
    label: 'Arjun · Indian English Male (Friendly)',
    shortLabel: 'Arjun (Male)',
    description: 'Friendly, encouraging Indian English male teacher voice.',
    engine: 'gemini-lite',
    geminiModel: 'gemini-3.8-flash-lite-tts',
    geminiVoice: 'Puck',
    accent: 'Indian English (en-IN)',
    gender: 'male',
    enStyle:
      'Friendly, patient Indian English male Grade 5 mathematics teacher. Clear diction, warm encouraging tone, steady classroom pacing.',
    mlStyle:
      'Friendly, calm Kerala Malayalam male teacher speaking clearly and gently to a Grade 5 student.',
    pitchHint: 0.96,
    rateHint: 0.94,
  },
  {
    id: 'browser:en-IN',
    label: 'Browser Voice (Offline / Instant)',
    shortLabel: 'Browser Voice',
    description: 'Uses your device built-in Indian English / Malayalam speech voice.',
    engine: 'browser',
    accent: 'Device built-in',
    gender: 'female',
    enStyle: '',
    mlStyle: '',
    pitchHint: 1.05,
    rateHint: 0.94,
  },
];

export function resolveVoiceModel(rawId?: string | null): VoiceModelOption {
  const cleaned = (rawId ?? '').trim();
  const exact = VOICE_MODEL_OPTIONS.find((v) => v.id === cleaned);
  if (exact) return exact;
  // Backward compatibility with legacy default 'en-IN' stored in Appwrite
  return VOICE_MODEL_OPTIONS[0]!;
}

export function cleanTextForSpeech(input: string, lang: 'en-IN' | 'ml-IN'): string {
  let out = input
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`+/g, '')
    .replace(/#+\s*/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (lang === 'en-IN') {
    out = out
      .replace(/₹\s*(\d)/g, 'rupees $1')
      .replace(/×/g, ' times ')
      .replace(/÷/g, ' divided by ')
      .replace(/=/g, ' equals ')
      .replace(/\+/g, ' plus ')
      .replace(/−/g, ' minus ')
      .replace(/%/g, ' percent ')
      .replace(/°/g, ' degrees ')
      .replace(/π/g, ' pi ')
      .replace(/²/g, ' squared ')
      .replace(/³/g, ' cubed ')
      .replace(/–|—/g, ', ');
  } else {
    out = out
      .replace(/₹\s*(\d)/g, '$1 രൂപ')
      .replace(/×/g, ' ഗുണനം ')
      .replace(/÷/g, ' ഹരണം ')
      .replace(/=/g, ' സമം ');
  }

  return out.replace(/\s{2,}/g, ' ').slice(0, 1200).trim();
}
