export type TtsEngine = 'gemini-live' | 'gemini-lite' | 'gemini-studio' | 'browser';

export interface VoiceModelOption {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  engine: TtsEngine;
  liveVoiceEn?: string;
  liveVoiceMl?: string;
  geminiModel?: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  geminiVoice?: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  accent: string;
  gender: 'female' | 'male';
  enStyle: string;
  mlStyle: string;
  pitchHint: number;
  rateHint: number;
}

export type VoiceSpeedId = 0.75 | 0.85 | 1.0 | 1.15;

export interface VoiceSpeedOption {
  value: VoiceSpeedId;
  shortLabel: string;
  label: string;
  livePaceInstruction: string;
  audioPlaybackRate: number;
}

export const DEFAULT_VOICE_SPEED: VoiceSpeedId = 0.85;

export const VOICE_SPEED_OPTIONS: VoiceSpeedOption[] = [
  {
    value: 0.75,
    shortLabel: '0.75×',
    label: 'Very Slow (0.75×)',
    livePaceInstruction:
      'very slowly, gently, and clearly word-by-word with calm pauses between phrases so a young student who needs extra time can follow easily',
    audioPlaybackRate: 0.86,
  },
  {
    value: 0.85,
    shortLabel: '0.85×',
    label: 'Calm & Clear (0.85×)',
    livePaceInstruction:
      'slowly, calmly, and patiently at a gentle Indian classroom pace with clear pronunciation and brief pauses between steps',
    audioPlaybackRate: 0.94,
  },
  {
    value: 1.0,
    shortLabel: '1.0×',
    label: 'Normal (1.0×)',
    livePaceInstruction: 'at a steady, clear, conversational Indian classroom pace',
    audioPlaybackRate: 1.0,
  },
  {
    value: 1.15,
    shortLabel: '1.15×',
    label: 'Brisk (1.15×)',
    livePaceInstruction: 'at a lively, clear classroom pace',
    audioPlaybackRate: 1.12,
  },
];

export function resolveVoiceSpeed(raw?: number | null): VoiceSpeedOption {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    let best = VOICE_SPEED_OPTIONS[1]!;
    let bestDist = Infinity;
    for (const opt of VOICE_SPEED_OPTIONS) {
      const dist = Math.abs(opt.value - raw);
      if (dist < bestDist) {
        best = opt;
        bestDist = dist;
      }
    }
    return best;
  }
  return VOICE_SPEED_OPTIONS[1]!;
}

export const DEFAULT_VOICE_MODEL_ID = 'studio:Kore';

export const VOICE_MODEL_OPTIONS: VoiceModelOption[] = [
  {
    id: 'studio:Kore',
    label: 'Meera · Indian Female Teacher (Natural HD)',
    shortLabel: 'Meera (Indian)',
    description: 'Warm, friendly Indian English female school teacher from Kerala.',
    engine: 'gemini-live',
    liveVoiceEn: 'en-in-csagent-5',
    liveVoiceMl: 'ml-in-podcaster-1',
    geminiModel: 'gemini-3.8-flash-tts',
    geminiVoice: 'Kore',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Speak as an authentic, warm, smiling Indian English female Grade 5 school teacher from Kerala, India. Natural South Indian English accent, calm unhurried classroom rhythm, clear pronunciation, and caring warmth — never rushed or robotic.',
    mlStyle:
      'Speak as a warm, caring Kerala Malayalam female school teacher talking gently to a 10-year-old girl with a calm, slow, clear conversational pace.',
    pitchHint: 1.0,
    rateHint: 0.9,
  },
  {
    id: 'studio:Zephyr',
    label: 'Ananya · Indian Female Teacher (Bright HD)',
    shortLabel: 'Ananya (Indian)',
    description: 'Cheerful, upbeat Indian English female teacher voice.',
    engine: 'gemini-live',
    liveVoiceEn: 'en-in-podcaster-11',
    liveVoiceMl: 'ml-in-podcaster-1',
    geminiModel: 'gemini-3.8-flash-tts',
    geminiVoice: 'Zephyr',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Speak as a cheerful, approachable Indian English female teacher from India. Natural Indian English accent, bright warm smile in the voice, lively human phrasing when explaining examples, never robotic or flat.',
    mlStyle:
      'Speak as a bright, friendly Kerala Malayalam female teacher speaking naturally and warmly to a Grade 5 student.',
    pitchHint: 1.02,
    rateHint: 0.99,
  },
  {
    id: 'lite:Kore',
    label: 'Meera Warm · Indian Female (Gentle)',
    shortLabel: 'Meera Warm',
    description: 'Warm, comforting Indian English female teacher voice.',
    engine: 'gemini-live',
    liveVoiceEn: 'en-in-assistant-3',
    liveVoiceMl: 'ml-in-podcaster-1',
    geminiModel: 'gemini-3.8-flash-lite-tts',
    geminiVoice: 'Kore',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Warm, calm, genuinely human Indian English female Grade 5 mathematics teacher from Kerala. Clear Indian English accent, soft smile in the voice, gentle natural pauses between math steps.',
    mlStyle:
      'Warm, natural Kerala Malayalam female school teacher speaking gently and clearly to a Grade 5 student.',
    pitchHint: 1.0,
    rateHint: 0.97,
  },
  {
    id: 'lite:Zephyr',
    label: 'Kavya · Young Indian Female Teacher',
    shortLabel: 'Kavya (Indian)',
    description: 'Natural, clear young Indian English female teacher voice.',
    engine: 'gemini-live',
    liveVoiceEn: 'en-in-storyteller-1',
    liveVoiceMl: 'ml-in-podcaster-1',
    geminiModel: 'gemini-3.8-flash-lite-tts',
    geminiVoice: 'Zephyr',
    accent: 'Indian English (en-IN)',
    gender: 'female',
    enStyle:
      'Cheerful, bright, approachable young Indian English female teacher. Clear Indian English cadence, warm and supportive.',
    mlStyle:
      'Bright, friendly Kerala Malayalam female teacher speaking clearly and warmly to a Grade 5 student.',
    pitchHint: 1.02,
    rateHint: 0.98,
  },
  {
    id: 'lite:Puck',
    label: 'Arjun · Indian English Male Teacher',
    shortLabel: 'Arjun (Male)',
    description: 'Friendly, encouraging Indian English male teacher voice.',
    engine: 'gemini-live',
    liveVoiceEn: 'en-in-advisor-5',
    liveVoiceMl: 'ml-in-concierge-1',
    geminiModel: 'gemini-3.8-flash-lite-tts',
    geminiVoice: 'Puck',
    accent: 'Indian English (en-IN)',
    gender: 'male',
    enStyle:
      'Friendly, patient Indian English male Grade 5 mathematics teacher. Clear Indian diction, warm encouraging tone, steady classroom pacing.',
    mlStyle:
      'Friendly, calm Kerala Malayalam male teacher speaking clearly and gently to a Grade 5 student.',
    pitchHint: 0.98,
    rateHint: 0.97,
  },
  {
    id: 'browser:en-IN',
    label: 'Device Voice (Offline Fallback)',
    shortLabel: 'Device Voice',
    description: 'Uses your device built-in Indian English / Malayalam speech voice.',
    engine: 'browser',
    accent: 'Device built-in',
    gender: 'female',
    enStyle: '',
    mlStyle: '',
    pitchHint: 1.0,
    rateHint: 0.98,
  },
];

export function resolveVoiceModel(rawId?: string | null): VoiceModelOption {
  const cleaned = (rawId ?? '').trim();
  const exact = VOICE_MODEL_OPTIONS.find((v) => v.id === cleaned);
  if (exact) return exact;
  // Backward compatibility with legacy default 'en-IN' stored in Appwrite
  return VOICE_MODEL_OPTIONS[0]!;
}

export function getVoiceStyleForLanguage(
  voice: VoiceModelOption,
  lang: string,
  languageLabel?: string,
  speed?: number | null,
): string {
  const speedOpt = resolveVoiceSpeed(speed);
  const paceTail = `Speak ${speedOpt.livePaceInstruction}.`;
  const lower = lang.toLowerCase();
  if (lower.startsWith('en')) return `${voice.enStyle} ${paceTail}`;
  if (lower.startsWith('ml')) return `${voice.mlStyle} ${paceTail}`;
  const label = languageLabel || lang;
  const genderWord = voice.gender === 'female' ? 'female' : 'male';
  return `Speak as a warm, caring, smiling ${genderWord} Grade 5 ${label} school teacher talking gently to a 10-year-old student in clear, simple ${label}. ${paceTail}`;
}

export function cleanTextForSpeech(input: string, lang: string, maxChars = 3600): string {
  let out = input
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`+/g, '')
    .replace(/#+\s*/g, '')
    .replace(/[•·]/g, ', ')
    // Avoid doubling punctuation like "!." or "?." or "।." when collapsing newlines
    .replace(/([.!?।॥؟])\s*\n+/g, '$1 ')
    .replace(/\n+/g, '. ')
    .replace(/:\s+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (lang.toLowerCase().startsWith('en')) {
    out = out
      .replace(/\bCh\.\s*(\d+)/gi, 'Chapter $1')
      .replace(/\bpp\.\s*(\d+)\s*[–-]\s*(\d+)/gi, 'pages $1 to $2')
      .replace(/\bp\.\s*(\d+)/gi, 'page $1')
      .replace(/\be\.g\.,?/gi, 'for example')
      .replace(/\bi\.e\.,?/gi, 'that is')
      .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 to $2')
      .replace(/₹\s*(\d)/g, 'rupees $1')
      .replace(/Rs\.?\s*(\d)/gi, 'rupees $1')
      .replace(/(\d)\s*cm\b/g, '$1 centimetres')
      .replace(/(\d)\s*mm\b/g, '$1 millimetres')
      .replace(/(\d)\s*km\b/g, '$1 kilometres')
      .replace(/(\d)\s*kg\b/g, '$1 kilograms')
      .replace(/(\d)\s*ml\b/g, '$1 millilitres')
      .replace(/(\d)\s*g\b/g, '$1 grams')
      .replace(/(\d)\s*m\b/g, '$1 metres')
      .replace(/×/g, ' times ')
      .replace(/÷/g, ' divided by ')
      .replace(/=/g, ' equals ')
      .replace(/\+/g, ' plus ')
      .replace(/−/g, ' minus ')
      .replace(/%/g, ' percent ')
      .replace(/°C\b/g, ' degrees Celsius')
      .replace(/°F\b/g, ' degrees Fahrenheit')
      .replace(/°/g, ' degrees ')
      .replace(/π/g, ' pi ')
      .replace(/²/g, ' squared ')
      .replace(/³/g, ' cubed ')
      .replace(/–|—/g, ', ');
  } else if (lang.toLowerCase().startsWith('ml')) {
    out = out
      .replace(/₹\s*(\d)/g, '$1 രൂപ')
      .replace(/×/g, ' ഗുണനം ')
      .replace(/÷/g, ' ഹരണം ')
      .replace(/=/g, ' സമം ');
  } else if (lang.toLowerCase().startsWith('hi') || lang.toLowerCase().startsWith('mr')) {
    out = out.replace(/₹\s*(\d)/g, '$1 रुपये');
  } else if (lang.toLowerCase().startsWith('ta')) {
    out = out.replace(/₹\s*(\d)/g, '$1 ரூபாய்');
  }

  const normalized = out.replace(/\s{2,}/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;
  const slice = normalized.slice(0, maxChars);
  const lastStop = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('। '),
    slice.lastIndexOf('॥ '),
  );
  return (lastStop > Math.floor(maxChars * 0.4) ? slice.slice(0, lastStop + 1) : slice).trim();
}

/**
 * Split cleaned speech text into natural 1-3 sentence segments so the first audio starts quickly
 * while longer explanations pipeline smoothly without socket timeouts or truncation.
 */
export function splitSpeechSegments(
  cleanedText: string,
  firstSegmentMax = 240,
  nextSegmentMax = 380,
): string[] {
  const text = cleanedText.trim();
  if (!text) return [];
  if (text.length <= firstSegmentMax) return [text];

  const rawSentences = text.match(/[^.!?।॥؟]+[.!?।॥؟]+|[^.!?।॥؟]+$/g) ?? [text];
  const segments: string[] = [];
  let current = '';

  const flush = () => {
    const t = current.trim();
    if (t) segments.push(t);
    current = '';
  };

  for (const sRaw of rawSentences) {
    const s = sRaw.trim();
    if (!s) continue;
    const limit = segments.length === 0 ? firstSegmentMax : nextSegmentMax;
    if (current && `${current} ${s}`.length > limit) {
      flush();
    }
    if (!current && s.length > limit) {
      // Split overly long single sentence on commas/semicolons
      const subParts = s.split(/(?<=[,;:])\s+/);
      let subBuf = '';
      for (const part of subParts) {
        const subLimit = segments.length === 0 ? firstSegmentMax : nextSegmentMax;
        if (subBuf && `${subBuf} ${part}`.length > subLimit) {
          segments.push(subBuf.trim());
          subBuf = part;
        } else {
          subBuf = subBuf ? `${subBuf} ${part}` : part;
        }
      }
      if (subBuf.trim()) current = subBuf.trim();
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  flush();

  return segments.length > 0 ? segments : [text];
}

const FEMALE_VOICE_HINT =
  /\b(female|woman|neerja|heera|veena|lekha|priya|aditi|raveena|kalpana|swara|aarti|kavya|meera|ananya|shruti|sobhana|isha|tara|divya|nisha|asha|geeta|pooja|anita|samantha|aria|jenny|karen|moira|tessa|fiona|victoria|ava|allison|susan|sonia|libby|natasha|google uk english female|google us english)\b/i;

const MALE_VOICE_HINT =
  /\b(male|man|ravi|prabhat|rishi|mohan|hemant|madhur|arjun|midhun|david|mark|george|daniel|alex|fred|tom|oliver|james|ryan|guy|christopher|eric|roger|steffan|brian|william|connor|sam)\b/i;

const ROBOTIC_VOICE_HINT = /\b(espeak|festival|mbrola|microsoft zira|microsoft david|kal_diphone)\b/i;

export function pickPreferredBrowserVoice(
  voices: SpeechSynthesisVoice[],
  lang: string,
  preferredGender: 'female' | 'male' = 'female',
): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;
  const targetLang = lang.toLowerCase();
  const langPrefix = targetLang.split('-')[0] ?? 'en';

  const isExactLang = (v: SpeechSynthesisVoice) =>
    v.lang.toLowerCase() === targetLang || v.lang.toLowerCase().replace('_', '-') === targetLang;
  const isSamePrefix = (v: SpeechSynthesisVoice) =>
    v.lang.toLowerCase().startsWith(`${langPrefix}-`) || v.lang.toLowerCase() === langPrefix;
  const isNaturalQuality = (v: SpeechSynthesisVoice) =>
    /\b(natural|neural|online|enhanced|premium|google)\b/i.test(v.name) && !ROBOTIC_VOICE_HINT.test(v.name);
  const isIndianNamed = (v: SpeechSynthesisVoice) =>
    /\b(india|indian|neerja|heera|veena|lekha|priya|aditi|raveena|kalpana|swara|aarti|kavya|meera|sobhana|shruti|pallavi|valluvar|madhur|sapna|rehaan|mohan|en-in|ml-in|hi-in|ta-in|kn-in|te-in|bn-in|mr-in|gu-in|pa-in|ur-in)\b/i.test(
      `${v.name} ${v.lang}`,
    );

  const rankSort = (list: SpeechSynthesisVoice[]) =>
    [...list].sort((a, b) => {
      const aScore =
        (isIndianNamed(a) ? 4 : 0) + (isNaturalQuality(a) ? 2 : 0) - (ROBOTIC_VOICE_HINT.test(a.name) ? 5 : 0);
      const bScore =
        (isIndianNamed(b) ? 4 : 0) + (isNaturalQuality(b) ? 2 : 0) - (ROBOTIC_VOICE_HINT.test(b.name) ? 5 : 0);
      return bScore - aScore;
    });

  if (preferredGender === 'female') {
    const isFemale = (v: SpeechSynthesisVoice) =>
      FEMALE_VOICE_HINT.test(v.name) && !MALE_VOICE_HINT.test(v.name);
    const isNotMale = (v: SpeechSynthesisVoice) => !MALE_VOICE_HINT.test(v.name);

    return (
      rankSort(voices.filter((v) => isExactLang(v) && isFemale(v)))[0] ||
      rankSort(voices.filter((v) => isIndianNamed(v) && isFemale(v)))[0] ||
      rankSort(voices.filter((v) => isExactLang(v) && isNotMale(v)))[0] ||
      rankSort(voices.filter((v) => isSamePrefix(v) && isFemale(v)))[0] ||
      rankSort(voices.filter((v) => isSamePrefix(v) && isNotMale(v)))[0] ||
      rankSort(voices.filter(isExactLang))[0] ||
      rankSort(voices.filter(isSamePrefix))[0]
    );
  }

  const isMale = (v: SpeechSynthesisVoice) =>
    MALE_VOICE_HINT.test(v.name) && !FEMALE_VOICE_HINT.test(v.name);
  return (
    rankSort(voices.filter((v) => isExactLang(v) && isMale(v)))[0] ||
    rankSort(voices.filter((v) => isExactLang(v)))[0] ||
    rankSort(voices.filter((v) => isSamePrefix(v) && isMale(v)))[0] ||
    rankSort(voices.filter(isSamePrefix))[0]
  );
}

