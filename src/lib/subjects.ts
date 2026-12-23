export interface SubjectPreset {
  name: string;
  shortLabel: string;
  defaultTextbook: string;
  defaultVisualMode: string;
  badgeClass: string;
  tagline: string;
}

export const DEFAULT_SUBJECT = 'Mathematics';

export const SUBJECT_PRESETS: SubjectPreset[] = [
  {
    name: 'Mathematics',
    shortLabel: 'Maths',
    defaultTextbook: 'Revised Mathematics Made Easy – Class 5',
    defaultVisualMode: 'numbers',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800',
    tagline: 'Numbers, shapes, fractions, measurements & problem solving',
  },
  {
    name: 'Science',
    shortLabel: 'Science',
    defaultTextbook: 'Grade 5 Science Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    tagline: 'Plants, animals, human body, matter, force & environment',
  },
  {
    name: 'English',
    shortLabel: 'English',
    defaultTextbook: 'Grade 5 English Reader & Grammar',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
    tagline: 'Reading comprehension, grammar, vocabulary & writing',
  },
  {
    name: 'Social Studies',
    shortLabel: 'Social',
    defaultTextbook: 'Grade 5 Social Studies Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    tagline: 'History, geography, maps, culture & civics of India & Kerala',
  },
  {
    name: 'Malayalam',
    shortLabel: 'മലയാളം',
    defaultTextbook: 'Grade 5 Malayalam Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    tagline: 'മലയാളം വായന, വ്യാകരണം, കവിത & എഴുത്ത്',
  },
  {
    name: 'Hindi',
    shortLabel: 'हिन्दी',
    defaultTextbook: 'Grade 5 Hindi Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
    tagline: 'हिन्दी वाचन, व्याकरण, कविता & लेखन',
  },
  {
    name: 'Tamil',
    shortLabel: 'தமிழ்',
    defaultTextbook: 'Grade 5 Tamil Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-300 dark:border-fuchsia-800',
    tagline: 'தமிழ் வாசிப்பு, இலக்கணம், கவிதை & எழுத்து',
  },
  {
    name: 'Computer Science',
    shortLabel: 'Computers',
    defaultTextbook: 'Grade 5 Computer Science Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
    tagline: 'Basics of computers, internet safety, coding & digital tools',
  },
];

export function normalizeSubjectName(raw?: string | null): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return DEFAULT_SUBJECT;
  const preset = SUBJECT_PRESETS.find((p) => p.name.toLowerCase() === cleaned.toLowerCase());
  if (preset) return preset.name;
  return cleaned.slice(0, 64);
}

export function isMathSubject(subject?: string | null): boolean {
  const norm = normalizeSubjectName(subject).toLowerCase();
  return norm.includes('math');
}

export function getSubjectPreset(subject?: string | null): SubjectPreset {
  const norm = normalizeSubjectName(subject);
  const found = SUBJECT_PRESETS.find((p) => p.name.toLowerCase() === norm.toLowerCase());
  if (found) return found;
  return {
    name: norm,
    shortLabel: norm,
    defaultTextbook: `Grade 5 ${norm} Textbook`,
    defaultVisualMode: 'concept',
    badgeClass:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    tagline: `Grade 5 ${norm} lessons, key concepts & practice`,
  };
}

export function collectSubjects(
  chapters: Array<{ subject?: string | null }>,
  includeEmpty = false,
): string[] {
  const seen = new Map<string, string>();
  for (const ch of chapters) {
    const norm = normalizeSubjectName(ch.subject);
    const key = norm.toLowerCase();
    if (!seen.has(key)) seen.set(key, norm);
  }
  if (includeEmpty) {
    for (const preset of SUBJECT_PRESETS) {
      const key = preset.name.toLowerCase();
      if (!seen.has(key)) seen.set(key, preset.name);
    }
  }
  if (seen.size === 0) return includeEmpty ? [DEFAULT_SUBJECT] : [];
  const values = Array.from(seen.values());
  values.sort((a, b) => {
    const ia = SUBJECT_PRESETS.findIndex((p) => p.name.toLowerCase() === a.toLowerCase());
    const ib = SUBJECT_PRESETS.findIndex((p) => p.name.toLowerCase() === b.toLowerCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
  return values;
}

export interface QuickCommandItem {
  label: string;
  text: string;
  ml: boolean;
}

export interface SubjectLanguageInfo {
  id: string;
  englishName: string;
  nativeName: string;
  scriptName: string;
  /** BCP-47 language code sent to TTS (Gemini / Browser). */
  ttsCode: string;
  /** BCP-47 language code sent to Web SpeechRecognition. */
  speechRecCode: string;
  /** Match keywords (lowercased) so custom titles like "Second Language Hindi" or "தமிழ்" still match. */
  keywords: string[];
  greeting: string;
  fallbackReply: (studentName: string) => string;
  welcomeBack: (studentName: string, chNum: number, chTitle: string, step: number, stepLabel: string) => string;
  fallbackIntro: (
    studentName: string,
    chNum: number,
    chTitle: string,
    startPage: number,
    endPage: number,
    summary: string,
  ) => string;
  sampleVoice: (studentName: string, teacherName: string) => string;
  raiseHandAck: (studentName: string) => string;
  readyToResume: string;
  resumeLine: (studentName: string, step: number, topic: string, remaining: string) => string;
  listeningNote: string;
  speakAloudLabel: string;
  quickCommands: QuickCommandItem[];
}

export const LANGUAGE_SUBJECTS: SubjectLanguageInfo[] = [
  {
    id: 'ml',
    englishName: 'Malayalam',
    nativeName: 'മലയാളം',
    scriptName: 'Malayalam',
    ttsCode: 'ml-IN',
    speechRecCode: 'ml-IN',
    keywords: ['malayalam', 'മലയാളം'],
    greeting: 'നമസ്കാരം',
    fallbackReply: (studentName) => `വളരെ നല്ല ചോദ്യം, ${studentName}! നമുക്ക് ഇത് ഘട്ടം ഘട്ടമായി പഠിക്കാം.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `നമസ്കാരം ${studentName}! അധ്യായം ${chNum}: ${chTitle} ക്ലാസിലേക്ക് വീണ്ടും സ്വാഗതം. ഇന്ന് നമുക്ക് ഘട്ടം ${step} തുടരാം.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `നമസ്കാരം ${studentName}! മലയാളം അധ്യായം ${chNum}: ${chTitle} (പേജ് ${startPage}–${endPage}) ക്ലാസിലേക്ക് സ്വാഗതം. ${summary} നമുക്ക് തുടങ്ങാം?`,
    sampleVoice: (studentName, teacherName) =>
      `നമസ്കാരം ${studentName}! ഞാൻ ${teacherName}. നമുക്ക് മലയാളം വളരെ എളുപ്പത്തിൽ ഒരുമിച്ച് പഠിക്കാം.`,
    raiseHandAck: (studentName) => `ശരി ${studentName}, ഞാൻ ശ്രദ്ധിക്കുകയാണ്. എന്താണ് സംശയം? ചോദിക്കൂ.`,
    readyToResume: 'ഇനി നമുക്ക് പാഠം തുടരാൻ തയ്യാറാണോ?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining
        ? `വളരെ നല്ലത്! നിർത്തിയ ഇടത്തുനിന്ന് നമുക്ക് തുടരാം. ${remaining}`
        : `തിരികെ സ്വാഗതം ${studentName}! ഘട്ടം ${step}: ${topic} തുടരാം.`,
    listeningNote: 'മലയാളത്തിൽ കേൾക്കുന്നു (ശബ്ദം സേവ് ചെയ്യുന്നില്ല)...',
    speakAloudLabel: 'കേൾക്കുക',
    quickCommands: [
      {
        label: 'പാഠം തുടങ്ങുക',
        text: 'എന്നെ സ്നേഹപൂർവ്വം മലയാളത്തിൽ അഭിവാദ്യം ചെയ്യുക, ഈ അധ്യായം എന്തിനെക്കുറിച്ചാണ് എന്ന് ചുരുക്കമായി മലയാളത്തിൽ പറയുക, ഇന്ന് പഠിക്കുന്ന പാഠം വിശദീകരിച്ച് ഘട്ടം 1 ആരംഭിക്കുക.',
        ml: false,
      },
      { label: 'വീണ്ടും വിശദീകരിക്കൂ', text: 'ടീച്ചർ, ഇത് കുറച്ചുകൂടി ലളിതമായി മലയാളത്തിൽ വീണ്ടും വിശദീകരിക്കാമോ?', ml: false },
      { label: 'എളുപ്പമുള്ള ഉദാഹരണം', text: 'കേരളത്തിലെ നിത്യജീവിതത്തിൽ നിന്നുള്ള ഒരു എളുപ്പമുള്ള ഉദാഹരണം മലയാളത്തിൽ പറയൂ.', ml: false },
      { label: 'ബോർഡിൽ എഴുതൂ', text: 'ഈ ആശയം ഘട്ടം ഘട്ടമായി ബ്ലാക്ക്ബോർഡിൽ മലയാളത്തിൽ എഴുതിക്കാണിക്കൂ.', ml: false },
      { label: 'ഒരു ചോദ്യം ചോദിക്കൂ', text: 'ഉത്തരം പറയാതെ എനിക്ക് ഒരു ചെറിയ പരിശീലന ചോദ്യം മലയാളത്തിൽ ചോദിക്കൂ.', ml: false },
    ],
  },
  {
    id: 'hi',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    scriptName: 'Devanagari',
    ttsCode: 'hi-IN',
    speechRecCode: 'hi-IN',
    keywords: ['hindi', 'हिन्दी', 'हिंदी'],
    greeting: 'नमस्ते',
    fallbackReply: (studentName) => `बहुत अच्छा सवाल है, ${studentName}! आइए इसे कदम-दर-कदम समझते हैं।`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `नमस्ते ${studentName}! अध्याय ${chNum}: ${chTitle} की कक्षा में फिर से स्वागत है। आज हम चरण ${step} आगे बढ़ाएँगे।`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `नमस्ते ${studentName}! हिन्दी अध्याय ${chNum}: ${chTitle} (पृष्ठ ${startPage}–${endPage}) में आपका स्वागत है। ${summary} क्या आप शुरू करने के लिए तैयार हैं?`,
    sampleVoice: (studentName, teacherName) =>
      `नमस्ते ${studentName}! मैं ${teacherName} हूँ। आइए हिन्दी को सरल और मज़ेदार तरीके से एक साथ सीखते हैं।`,
    raiseHandAck: (studentName) => `हाँ ${studentName}, मैं सुन रही हूँ। आपका क्या सवाल है? बेझिझक पूछिए।`,
    readyToResume: 'क्या अब हम अपना पाठ आगे बढ़ाने के लिए तैयार हैं?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining
        ? `बहुत अच्छे! आइए जहाँ हमने रोका था, वहीं से आगे बढ़ते हैं। ${remaining}`
        : `फिर से स्वागत है ${studentName}! आइए चरण ${step}: ${topic} जारी रखें।`,
    listeningNote: 'हिन्दी में सुन रही हूँ (ऑडियो सेव नहीं होता)...',
    speakAloudLabel: 'सुनें',
    quickCommands: [
      {
        label: 'पाठ शुरू करें',
        text: 'मेरा स्नेहपूर्वक हिन्दी में अभिवादन करें, संक्षेप में बताएं कि यह अध्याय किस बारे में है, आज हम क्या सीखने वाले हैं, और चरण 1 शुरू करें।',
        ml: false,
      },
      { label: 'फिर से समझाएँ', text: 'टीचर, कृपया इसे सरल हिन्दी में फिर से समझाइए।', ml: false },
      { label: 'आसान उदाहरण', text: 'कृपया हिन्दी में रोज़मर्रा के जीवन का एक आसान उदाहरण दीजिए।', ml: false },
      { label: 'बोर्ड पर लिखें', text: 'इसे चरण-दर-चरण ब्लैकबोर्ड पर हिन्दी में लिखकर दिखाइए।', ml: false },
      { label: 'एक प्रश्न पूछें', text: 'बिना उत्तर बताए मुझे हिन्दी में एक छोटा अभ्यास प्रश्न दीजिए।', ml: false },
    ],
  },
  {
    id: 'ta',
    englishName: 'Tamil',
    nativeName: 'தமிழ்',
    scriptName: 'Tamil',
    ttsCode: 'ta-IN',
    speechRecCode: 'ta-IN',
    keywords: ['tamil', 'தமிழ்'],
    greeting: 'வணக்கம்',
    fallbackReply: (studentName) => `மிகவும் நல்ல கேள்வி, ${studentName}! இதை படிப்படியாக கற்றுக்கொள்வோம்.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `வணக்கம் ${studentName}! பாடம் ${chNum}: ${chTitle} வகுப்பிற்கு மீண்டும் வரவேற்கிறேன். இன்று படி ${step} தொடர்வோம்.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `வணக்கம் ${studentName}! தமிழ் பாடம் ${chNum}: ${chTitle} (பக்கங்கள் ${startPage}–${endPage}) வகுப்பிற்கு வரவேற்கிறேன். ${summary} தொடங்கலாமா?`,
    sampleVoice: (studentName, teacherName) =>
      `வணக்கம் ${studentName}! நான் ${teacherName}. தமிழை எளிமையாகவும் மகிழ்ச்சியாகவும் ஒன்றாகக் கற்றுக்கொள்வோம்.`,
    raiseHandAck: (studentName) => `சொல்லுங்கள் ${studentName}, நான் கேட்கிறேன். என்ன சந்தேகம்?`,
    readyToResume: 'இப்போது நாம் பாடத்தைத் தொடரலாமா?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining
        ? `மிகவும் நல்லது! நிறுத்திய இடத்திலிருந்து தொடர்வோம். ${remaining}`
        : `மீண்டும் வரவேற்கிறேன் ${studentName}! படி ${step}: ${topic} தொடர்வோம்.`,
    listeningNote: 'தமிழில் கேட்கிறேன் (ஆடியோ சேமிக்கப்படுவதில்லை)...',
    speakAloudLabel: 'கேட்கவும்',
    quickCommands: [
      {
        label: 'பாடத்தைத் தொடங்கு',
        text: 'என்னை அன்பாகத் தமிழில் வரவேற்று, இந்தப் பாடம் எதைப் பற்றியது என்பதைச் சுருக்கமாகத் தமிழில் கூறி, படி 1ஐத் தொடங்குங்கள்.',
        ml: false,
      },
      { label: 'மீண்டும் விளக்குங்கள்', text: 'ஆசிரியரே, இதை எளிமையான தமிழில் மீண்டும் விளக்க முடியுமா?', ml: false },
      { label: 'எளிய எடுத்துக்காட்டு', text: 'தமிழில் அன்றாட வாழ்க்கையிலிருந்து ஒரு எளிய எடுத்துக்காட்டு கூறுங்கள்.', ml: false },
      { label: 'பலகையில் எழுதுங்கள்', text: 'இதை படிப்படியாக கரும்பலகையில் தமிழில் எழுதிக் காட்டுங்கள்.', ml: false },
      { label: 'ஒரு கேள்வி கேளுங்கள்', text: 'பதில் சொல்லாமல் எனக்குத் தமிழில் ஒரு சிறிய பயிற்சிக் கேள்வி கேளுங்கள்.', ml: false },
    ],
  },
  {
    id: 'kn',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    scriptName: 'Kannada',
    ttsCode: 'kn-IN',
    speechRecCode: 'kn-IN',
    keywords: ['kannada', 'ಕನ್ನಡ'],
    greeting: 'ನಮಸ್ಕಾರ',
    fallbackReply: (studentName) => `ತುಂಬಾ ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ, ${studentName}! ಇದನ್ನು ಹಂತ ಹಂತವಾಗಿ ಕಲಿಯೋಣ.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `ನಮಸ್ಕಾರ ${studentName}! ಅಧ್ಯಾಯ ${chNum}: ${chTitle} ತರಗತಿಗೆ ಮತ್ತೆ ಸ್ವಾಗತ. ಇಂದು ಹಂತ ${step} ಮುಂದುವರಿಸೋಣ.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `ನಮಸ್ಕಾರ ${studentName}! ಕನ್ನಡ ಅಧ್ಯಾಯ ${chNum}: ${chTitle} (ಪುಟಗಳು ${startPage}–${endPage}) ಗೆ ಸ್ವಾಗತ. ${summary} ಪ್ರಾರಂಭಿಸೋಣವೇ?`,
    sampleVoice: (studentName, teacherName) =>
      `ನಮಸ್ಕಾರ ${studentName}! ನಾನು ${teacherName}. ಕನ್ನಡವನ್ನು ಸುಲಭವಾಗಿ ಒಟ್ಟಿಗೆ ಕಲಿಯೋಣ.`,
    raiseHandAck: (studentName) => `ಹೌದು ${studentName}, ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ನಿಮ್ಮ ಸಂದೇಹವೇನು?`,
    readyToResume: 'ಈಗ ಪಾಠವನ್ನು ಮುಂದುವರಿಸೋಣವೇ?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining
        ? `ತುಂಬಾ ಒಳ್ಳೆಯದು! ನಿಲ್ಲಿಸಿದಲ್ಲಿಂದ ಮುಂದುವರಿಸೋಣ. ${remaining}`
        : `ಮತ್ತೆ ಸ್ವಾಗತ ${studentName}! ಹಂತ ${step}: ${topic} ಮುಂದುವರಿಸೋಣ.`,
    listeningNote: 'ಕನ್ನಡದಲ್ಲಿ ಕೇಳುತ್ತಿದೆ...',
    speakAloudLabel: 'ಕೇಳಿ',
    quickCommands: [
      { label: 'ಪಾಠ ಪ್ರಾರಂಭಿಸಿ', text: 'ನನ್ನನ್ನು ಕನ್ನಡದಲ್ಲಿ ಸ್ವಾಗತಿಸಿ, ಈ ಅಧ್ಯಾಯದ ಪರಿಚಯ ನೀಡಿ ಹಂತ 1 ಪ್ರಾರಂಭಿಸಿ.', ml: false },
      { label: 'ಮತ್ತೆ ವಿವರಿಸಿ', text: 'ದಯವಿಟ್ಟು ಇದನ್ನು ಸರಳ ಕನ್ನಡದಲ್ಲಿ ಮತ್ತೆ ವಿವರಿಸಿ.', ml: false },
      { label: 'ಸುಲಭ ಉದಾಹರಣೆ', text: 'ಕನ್ನಡದಲ್ಲಿ ಒಂದು ಸುಲಭ ಉದಾಹರಣೆ ಕೊಡಿ.', ml: false },
      { label: 'ಒಂದು ಪ್ರಶ್ನೆ ಕೇಳಿ', text: 'ಉತ್ತರ ಹೇಳದೆ ಕನ್ನಡದಲ್ಲಿ ಒಂದು ಅಭ್ಯಾಸ ಪ್ರಶ್ನೆ ಕೇಳಿ.', ml: false },
    ],
  },
  {
    id: 'te',
    englishName: 'Telugu',
    nativeName: 'తెలుగు',
    scriptName: 'Telugu',
    ttsCode: 'te-IN',
    speechRecCode: 'te-IN',
    keywords: ['telugu', 'తెలుగు'],
    greeting: 'నమస్కారం',
    fallbackReply: (studentName) => `చాలా మంచి ప్రశ్న, ${studentName}! దీన్ని దశలవారీగా నేర్చుకుందాం.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `నమస్కారం ${studentName}! అధ్యాయం ${chNum}: ${chTitle} తరగతికి మళ్ళీ స్వాగతం. ఈరోజు దశ ${step} కొనసాగిద్దాం.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `నమస్కారం ${studentName}! తెలుగు అధ్యాయం ${chNum}: ${chTitle} (పేజీలు ${startPage}–${endPage}) కి స్వాగతం. ${summary} ప్రారంభిద్దామా?`,
    sampleVoice: (studentName, teacherName) =>
      `నమస్కారం ${studentName}! నేను ${teacherName}. తెలుగును సులభంగా కలిసి నేర్చుకుందాం.`,
    raiseHandAck: (studentName) => `చెప్పండి ${studentName}, నేను వింటున్నాను. మీ సందేహం ఏమిటి?`,
    readyToResume: 'ఇప్పుడు మనం పాఠాన్ని కొనసాగిద్దామా?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining
        ? `చాలా బాగుంది! ఆపిన చోట నుండి కొనసాగిద్దాం. ${remaining}`
        : `మళ్ళీ స్వాగతం ${studentName}! దశ ${step}: ${topic} కొనసాగిద్దాం.`,
    listeningNote: 'తెలుగులో వింటున్నాను...',
    speakAloudLabel: 'వినండి',
    quickCommands: [
      { label: 'పాఠం ప్రారంభించండి', text: 'నన్ను తెలుగులో ఆహ్వానించి, ఈ అధ్యాయం గురించి సంక్షిప్తంగా చెప్పి దశ 1 ప్రారంభించండి.', ml: false },
      { label: 'మళ్ళీ వివరించండి', text: 'దయచేసి దీన్ని సులభమైన తెలుగులో మళ్ళీ వివరించండి.', ml: false },
      { label: 'సులభ ఉదాహరణ', text: 'తెలుగులో ఒక సులభమైన ఉదాహరణ ఇవ్వండి.', ml: false },
      { label: 'ఒక ప్రశ్న అడగండి', text: 'సమాధానం చెప్పకుండా తెలుగులో ఒక చిన్న ప్రశ్న అడగండి.', ml: false },
    ],
  },
  {
    id: 'sa',
    englishName: 'Sanskrit',
    nativeName: 'संस्कृतम्',
    scriptName: 'Devanagari',
    ttsCode: 'hi-IN',
    speechRecCode: 'hi-IN',
    keywords: ['sanskrit', 'संस्कृत', 'samskrit'],
    greeting: 'नमो नमः',
    fallbackReply: (studentName) => `शोभनः प्रश्नः, ${studentName}! सरलसंस्कृतेन क्रमेण पठामः।`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `नमो नमः ${studentName}! पाठः ${chNum}: ${chTitle} कक्षायां पुनः स्वागतम्। अद्य सोपानं ${step} पठामः।`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `नमो नमः ${studentName}! संस्कृतपाठः ${chNum}: ${chTitle} (पृष्ठम् ${startPage}–${endPage})। ${summary} आरभामहे वा?`,
    sampleVoice: (studentName, teacherName) =>
      `नमो नमः ${studentName}! अहं ${teacherName}। सरलसंस्कृतेन मिलित्वा पठामः।`,
    raiseHandAck: (studentName) => `आम् ${studentName}, अहं शृणोमि। कः प्रश्नः?`,
    readyToResume: 'किं वयं पाठं पुनः आरभामहे?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining
        ? `उत्तमम्! यत्र स्थगितं ततः अग्रे पठामः। ${remaining}`
        : `पुनः स्वागतम् ${studentName}! सोपानं ${step}: ${topic}।`,
    listeningNote: 'संस्कृतं शृणोमि...',
    speakAloudLabel: 'शृणुत',
    quickCommands: [
      { label: 'पाठम् आरभत', text: 'सरलसंस्कृतेन अभिवादनं कृत्वा पाठपरिचयं दत्त्वा सोपानं 1 आरभत।', ml: false },
      { label: 'पुनः बोधयत', text: 'कृपया सरलसंस्कृतेन पुनः स्पष्टयतु।', ml: false },
      { label: 'उदाहरणं ददातु', text: 'सरलसंस्कृतेन एकम् उदाहरणं ददातु।', ml: false },
      { label: 'प्रश्नं पृच्छतु', text: 'उत्तरम् अदत्त्वा एकम् अभ्यासप्रश्नं पृच्छतु।', ml: false },
    ],
  },
  {
    id: 'bn',
    englishName: 'Bengali',
    nativeName: 'বাংলা',
    scriptName: 'Bengali',
    ttsCode: 'bn-IN',
    speechRecCode: 'bn-IN',
    keywords: ['bengali', 'bangla', 'বাংলা'],
    greeting: 'নমস্কার',
    fallbackReply: (studentName) => `খুব ভালো প্রশ্ন, ${studentName}! চলো ধাপে ধাপে শিখি।`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `নমস্কার ${studentName}! অধ্যায় ${chNum}: ${chTitle} ক্লাসে আবার স্বাগতম। আজ ধাপ ${step} শুরু করি।`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `নমস্কার ${studentName}! বাংলা অধ্যায় ${chNum}: ${chTitle} (পৃষ্ঠা ${startPage}–${endPage}) ক্লাসে স্বাগতম। ${summary} শুরু করি?`,
    sampleVoice: (studentName, teacherName) =>
      `নমস্কার ${studentName}! আমি ${teacherName}। চলো বাংলা আনন্দের সাথে একসাথে শিখি।`,
    raiseHandAck: (studentName) => `হ্যাঁ ${studentName}, আমি শুনছি। তোমার কী প্রশ্ন?`,
    readyToResume: 'আমরা কি এখন পাঠ চালিয়ে যেতে পারি?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `খুব ভালো! যেখানে থেমেছিলাম সেখান থেকে শুরু করি। ${remaining}` : `আবার স্বাগতম ${studentName}! ধাপ ${step}: ${topic}।`,
    listeningNote: 'বাংলায় শুনছি...',
    speakAloudLabel: 'শুনুন',
    quickCommands: [
      { label: 'পাঠ শুরু করুন', text: 'আমাকে বাংলায় স্বাগত জানিয়ে এই অধ্যায়টি সংক্ষেপে বুঝিয়ে ধাপ ১ শুরু করুন।', ml: false },
      { label: 'আবার বুঝিয়ে দিন', text: 'দয়া করে সহজ বাংলায় আবার বুঝিয়ে বলুন।', ml: false },
      { label: 'সহজ উদাহরণ', text: 'বাংলায় একটি সহজ উদাহরণ দিন।', ml: false },
      { label: 'একটি প্রশ্ন করুন', text: 'উত্তর না বলে বাংলায় একটি অনুশীলন প্রশ্ন দিন।', ml: false },
    ],
  },
  {
    id: 'mr',
    englishName: 'Marathi',
    nativeName: 'मराठी',
    scriptName: 'Devanagari',
    ttsCode: 'mr-IN',
    speechRecCode: 'mr-IN',
    keywords: ['marathi', 'मराठी'],
    greeting: 'नमस्कार',
    fallbackReply: (studentName) => `खूप छान प्रश्न आहे, ${studentName}! चला टप्प्याटप्प्याने शिकूया.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `नमस्कार ${studentName}! धडा ${chNum}: ${chTitle} वर्गात पुन्हा स्वागत आहे. आज आपण टप्पा ${step} पुढे नेऊया.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `नमस्कार ${studentName}! मराठी धडा ${chNum}: ${chTitle} (पृष्ठ ${startPage}–${endPage}) मध्ये स्वागत आहे. ${summary} सुरू करूया का?`,
    sampleVoice: (studentName, teacherName) =>
      `नमस्कार ${studentName}! मी ${teacherName}. चला मराठी सोप्या पद्धतीने एकत्र शिकूया.`,
    raiseHandAck: (studentName) => `हो ${studentName}, मी ऐकते आहे. तुझी काय शंका आहे?`,
    readyToResume: 'आता आपण धडा पुढे सुरू करूया का?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `खूप छान! जिथे थांबलो होतो तिथूनच पुढे जाऊया. ${remaining}` : `पुन्हा स्वागत ${studentName}! टप्पा ${step}: ${topic}.`,
    listeningNote: 'मराठीत ऐकत आहे...',
    speakAloudLabel: 'ऐका',
    quickCommands: [
      { label: 'धडा सुरू करा', text: 'मला मराठीत शुभेच्छा देऊन या धड्याची थोडक्यात ओळख करून द्या आणि टप्पा 1 सुरू करा.', ml: false },
      { label: 'पुन्हा समजावून सांगा', text: 'कृपया हे सोप्या मराठीत पुन्हा समजावून सांगा.', ml: false },
      { label: 'सोपे उदाहरण', text: 'मराठीत एक सोपे उदाहरण द्या.', ml: false },
      { label: 'एक प्रश्न विचारा', text: 'उत्तर न सांगता मराठीत एक छोटा प्रश्न विचारा.', ml: false },
    ],
  },
  {
    id: 'gu',
    englishName: 'Gujarati',
    nativeName: 'ગુજરાતી',
    scriptName: 'Gujarati',
    ttsCode: 'gu-IN',
    speechRecCode: 'gu-IN',
    keywords: ['gujarati', 'ગુજરાતી'],
    greeting: 'નમસ્તે',
    fallbackReply: (studentName) => `ખૂબ સરસ પ્રશ્ન છે, ${studentName}! ચાલો તબક્કાવાર સમજીએ.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `નમસ્તે ${studentName}! પ્રકરણ ${chNum}: ${chTitle} ના વર્ગમાં ફરી સ્વાગત છે. આજે આપણે પગથિયું ${step} આગળ વધારીએ.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `નમસ્તે ${studentName}! ગુજરાતી પ્રકરણ ${chNum}: ${chTitle} (પાનું ${startPage}–${endPage}). ${summary} શરૂ કરીએ?`,
    sampleVoice: (studentName, teacherName) =>
      `નમસ્તે ${studentName}! હું ${teacherName} છું. ચાલો ગુજરાતી સરળતાથી સાથે શીખીએ.`,
    raiseHandAck: (studentName) => `હા ${studentName}, હું સાંભળું છું. તમારો શું પ્રશ્ન છે?`,
    readyToResume: 'શું હવે આપણે પાઠ આગળ વધારીએ?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `સરસ! જ્યાંથી રોક્યા હતા ત્યાંથી આગળ વધીએ. ${remaining}` : `ફરી સ્વાગત ${studentName}! પગથિયું ${step}: ${topic}.`,
    listeningNote: 'ગુજરાતીમાં સાંભળી રહી છું...',
    speakAloudLabel: 'સાંભળો',
    quickCommands: [
      { label: 'પાઠ શરૂ કરો', text: 'મને ગુજરાતીમાં આવકારીને આ પ્રકરણનો પરિચય આપી પગથિયું 1 શરૂ કરો.', ml: false },
      { label: 'ફરી સમજાવો', text: 'કૃપા કરીને આ સરળ ગુજરાતીમાં ફરી સમજાવો.', ml: false },
      { label: 'સરળ ઉદાહરણ', text: 'ગુજરાતીમાં એક સરળ ઉદાહરણ આપો.', ml: false },
      { label: 'એક પ્રશ્ન પૂછો', text: 'જવાબ આપ્યા વિના ગુજરાતીમાં એક પ્રશ્ન પૂછો.', ml: false },
    ],
  },
  {
    id: 'pa',
    englishName: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    scriptName: 'Gurmukhi',
    ttsCode: 'pa-IN',
    speechRecCode: 'pa-IN',
    keywords: ['punjabi', 'ਪੰਜਾਬੀ'],
    greeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ',
    fallbackReply: (studentName) => `ਬਹੁਤ ਵਧੀਆ ਸਵਾਲ ਹੈ, ${studentName}! ਆਓ ਕਦਮ-ਦਰ-ਕਦਮ ਸਿੱਖੀਏ।`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${studentName}! ਪਾਠ ${chNum}: ${chTitle} ਵਿੱਚ ਦੁਬਾਰਾ ਸਵਾਗਤ ਹੈ। ਅੱਜ ਕਦਮ ${step} ਅੱਗੇ ਵਧਾਈਏ।`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${studentName}! ਪੰਜਾਬੀ ਪਾਠ ${chNum}: ${chTitle} (ਪੰਨਾ ${startPage}–${endPage})। ${summary} ਸ਼ੁਰੂ ਕਰੀਏ?`,
    sampleVoice: (studentName, teacherName) =>
      `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${studentName}! ਮੈਂ ${teacherName} ਹਾਂ। ਆਓ ਪੰਜਾਬੀ ਆਸਾਨੀ ਨਾਲ ਇਕੱਠੇ ਸਿੱਖੀਏ।`,
    raiseHandAck: (studentName) => `ਹਾਂ ${studentName}, ਮੈਂ ਸੁਣ ਰਹੀ ਹਾਂ। ਕੀ ਸਵਾਲ ਹੈ?`,
    readyToResume: 'ਕੀ ਹੁਣ ਅਸੀਂ ਪਾਠ ਅੱਗੇ ਤੋਰੀਏ?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `ਬਹੁਤ ਵਧੀਆ! ਜਿੱਥੋਂ ਰੁਕੇ ਸੀ ਉੱਥੋਂ ਸ਼ੁਰੂ ਕਰਦੇ ਹਾਂ। ${remaining}` : `ਦੁਬਾਰਾ ਸਵਾਗਤ ${studentName}! ਕਦਮ ${step}: ${topic}।`,
    listeningNote: 'ਪੰਜਾਬੀ ਵਿੱਚ ਸੁਣ ਰਹੀ ਹਾਂ...',
    speakAloudLabel: 'ਸੁਣੋ',
    quickCommands: [
      { label: 'ਪਾਠ ਸ਼ੁਰੂ ਕਰੋ', text: 'ਮੈਨੂੰ ਪੰਜਾਬੀ ਵਿੱਚ ਸਵਾਗਤ ਕਰਕੇ ਇਸ ਪਾਠ ਬਾਰੇ ਦੱਸੋ ਅਤੇ ਕਦਮ 1 ਸ਼ੁਰੂ ਕਰੋ।', ml: false },
      { label: 'ਦੁਬਾਰਾ ਸਮਝਾਓ', text: 'ਕਿਰਪਾ ਕਰਕੇ ਇਹ ਸੌਖੀ ਪੰਜਾਬੀ ਵਿੱਚ ਦੁਬਾਰਾ ਸਮਝਾਓ।', ml: false },
      { label: 'ਸੌਖੀ ਉਦਾਹਰਨ', text: 'ਪੰਜਾਬੀ ਵਿੱਚ ਇੱਕ ਸੌਖੀ ਉਦਾਹਰਨ ਦਿਓ।', ml: false },
      { label: 'ਇੱਕ ਸਵਾਲ ਪੁੱਛੋ', text: 'ਜਵਾਬ ਦੱਸੇ ਬਿਨਾਂ ਪੰਜਾਬੀ ਵਿੱਚ ਇੱਕ ਸਵਾਲ ਪੁੱਛੋ।', ml: false },
    ],
  },
  {
    id: 'ur',
    englishName: 'Urdu',
    nativeName: 'اردو',
    scriptName: 'Perso-Arabic',
    ttsCode: 'ur-IN',
    speechRecCode: 'ur-IN',
    keywords: ['urdu', 'اردو'],
    greeting: 'السلام علیکم',
    fallbackReply: (studentName) => `بہت اچھا سوال ہے، ${studentName}! آئیے اسے قدم بہ قدم سمجھتے ہیں۔`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `السلام علیکم ${studentName}! باب ${chNum}: ${chTitle} کی کلاس میں خوش آمدید۔ آج ہم مرحلہ ${step} جاری رکھیں گے۔`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `السلام علیکم ${studentName}! اردو باب ${chNum}: ${chTitle} (صفحہ ${startPage}–${endPage})۔ ${summary} کیا ہم شروع کریں؟`,
    sampleVoice: (studentName, teacherName) =>
      `السلام علیکم ${studentName}! میں ${teacherName} ہوں۔ آئیے اردو آسانی سے مل کر سیکھتے ہیں۔`,
    raiseHandAck: (studentName) => `جی ${studentName}، میں سن رہی ہوں۔ آپ کا کیا سوال ہے؟`,
    readyToResume: 'کیا اب ہم سبق آگے بڑھائیں؟',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `بہت خوب! جہاں ہم نے روکا تھا وہیں سے آگے بڑھتے ہیں۔ ${remaining}` : `دوبارہ خوش آمدید ${studentName}! مرحلہ ${step}: ${topic}۔`,
    listeningNote: 'اردو میں سن رہی ہوں...',
    speakAloudLabel: 'سنیں',
    quickCommands: [
      { label: 'سبق شروع کریں', text: 'مجھے اردو میں خوش آمدید کہیں، اس باب کا تعارف دیں اور مرحلہ 1 شروع کریں۔', ml: false },
      { label: 'دوبارہ سمجھائیں', text: 'براہِ کرم اسے آسان اردو میں دوبارہ سمجھائیں۔', ml: false },
      { label: 'آسان مثال', text: 'اردو میں ایک آسان مثال دیں۔', ml: false },
      { label: 'ایک سوال پوچھیں', text: 'جواب بتائے بغیر اردو میں ایک مشقی سوال پوچھیں۔', ml: false },
    ],
  },
  {
    id: 'ar',
    englishName: 'Arabic',
    nativeName: 'العربية',
    scriptName: 'Arabic',
    ttsCode: 'ar-XA',
    speechRecCode: 'ar-SA',
    keywords: ['arabic', 'العربية', 'عربي'],
    greeting: 'مرحباً',
    fallbackReply: (studentName) => `سؤال رائع يا ${studentName}! هيا نفهمه خطوة بخطوة.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `مرحباً بعودتك يا ${studentName}! سنكمل اليوم درس ${chNum}: ${chTitle} من الخطوة ${step}.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `مرحباً يا ${studentName}! أهلاً بك في درس اللغة العربية ${chNum}: ${chTitle} (صفحة ${startPage}–${endPage}). ${summary} هل أنت مستعدة لنبدأ؟`,
    sampleVoice: (studentName, teacherName) =>
      `مرحباً يا ${studentName}! أنا ${teacherName}. هيا نتعلم اللغة العربية بسهولة ومتعة معاً.`,
    raiseHandAck: (studentName) => `نعم يا ${studentName}، أنا أستمع إليكِ. ما سؤالكِ؟`,
    readyToResume: 'هل أنتِ مستعدة لمتابعة الدرس الآن؟',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `ممتاز! لنكمل من حيث توقفنا. ${remaining}` : `مرحباً بعودتك يا ${studentName}! الخطوة ${step}: ${topic}.`,
    listeningNote: 'أستمع باللغة العربية...',
    speakAloudLabel: 'استمع',
    quickCommands: [
      { label: 'ابدأ الدرس', text: 'رحبي بي باللغة العربية، واشرحي فكرة هذا الفصل باختصار، ثم ابدئي الخطوة 1.', ml: false },
      { label: 'اشرح مرة أخرى', text: 'من فضلك اشرحي هذا مرة أخرى بلغة عربية بسيطة.', ml: false },
      { label: 'مثال سهل', text: 'أعطني مثالاً سهلاً باللغة العربية.', ml: false },
      { label: 'اطرح سؤالاً', text: 'اطرحي عليّ سؤال تدريب قصيراً باللغة العربية دون ذكر الإجابة.', ml: false },
    ],
  },
  {
    id: 'fr',
    englishName: 'French',
    nativeName: 'Français',
    scriptName: 'Latin',
    ttsCode: 'fr-FR',
    speechRecCode: 'fr-FR',
    keywords: ['french', 'français', 'francais'],
    greeting: 'Bonjour',
    fallbackReply: (studentName) => `Excellente question, ${studentName} ! Regardons cela étape par étape.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `Bon retour, ${studentName} ! Continuons le chapitre ${chNum} : ${chTitle} à l'étape ${step}.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `Bonjour ${studentName} ! Bienvenue au cours de français, chapitre ${chNum} : ${chTitle} (pages ${startPage}–${endPage}). ${summary} Prête à commencer ?`,
    sampleVoice: (studentName, teacherName) =>
      `Bonjour ${studentName} ! Je suis ${teacherName}. Apprenons le français ensemble avec plaisir !`,
    raiseHandAck: (studentName) => `Oui ${studentName}, je t'écoute. Quelle est ta question ?`,
    readyToResume: 'Es-tu prête à continuer la leçon ?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `Super ! Reprenons là où nous nous sommes arrêtés. ${remaining}` : `Bon retour ${studentName} ! Étape ${step} : ${topic}.`,
    listeningNote: 'Écoute en français...',
    speakAloudLabel: 'Écouter',
    quickCommands: [
      { label: 'Commencer', text: 'Salue-moi en français, présente brièvement ce chapitre et commence l’étape 1 en français.', ml: false },
      { label: 'Réexpliquer', text: 'Peux-tu réexpliquer cela en français simple ?', ml: false },
      { label: 'Exemple simple', text: 'Donne-moi un exemple facile en français.', ml: false },
      { label: 'Une question', text: 'Pose-moi une petite question d’exercice en français sans donner la réponse.', ml: false },
    ],
  },
  {
    id: 'es',
    englishName: 'Spanish',
    nativeName: 'Español',
    scriptName: 'Latin',
    ttsCode: 'es-ES',
    speechRecCode: 'es-ES',
    keywords: ['spanish', 'español', 'espanol'],
    greeting: '¡Hola!',
    fallbackReply: (studentName) => `¡Muy buena pregunta, ${studentName}! Vamos a verlo paso a paso.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `¡Hola de nuevo, ${studentName}! Continuemos el capítulo ${chNum}: ${chTitle}, paso ${step}.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `¡Hola ${studentName}! Bienvenida a la clase de español, capítulo ${chNum}: ${chTitle} (páginas ${startPage}–${endPage}). ${summary} ¿Lista para empezar?`,
    sampleVoice: (studentName, teacherName) =>
      `¡Hola ${studentName}! Soy ${teacherName}. ¡Aprendamos español juntos de forma fácil y divertida!`,
    raiseHandAck: (studentName) => `Sí, ${studentName}, te escucho. ¿Cuál es tu pregunta?`,
    readyToResume: '¿Estás lista para continuar la lección?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `¡Genial! Continuemos donde nos quedamos. ${remaining}` : `¡Bienvenida de nuevo, ${studentName}! Paso ${step}: ${topic}.`,
    listeningNote: 'Escuchando en español...',
    speakAloudLabel: 'Escuchar',
    quickCommands: [
      { label: 'Empezar', text: 'Salúdame en español, explica brevemente este capítulo y comienza el paso 1 en español.', ml: false },
      { label: 'Explicar otra vez', text: '¿Puedes explicar esto otra vez en español sencillo?', ml: false },
      { label: 'Ejemplo fácil', text: 'Dame un ejemplo fácil en español.', ml: false },
      { label: 'Una pregunta', text: 'Hazme una pregunta corta de práctica en español sin dar la respuesta.', ml: false },
    ],
  },
  {
    id: 'de',
    englishName: 'German',
    nativeName: 'Deutsch',
    scriptName: 'Latin',
    ttsCode: 'de-DE',
    speechRecCode: 'de-DE',
    keywords: ['german', 'deutsch'],
    greeting: 'Hallo',
    fallbackReply: (studentName) => `Eine tolle Frage, ${studentName}! Schauen wir es uns Schritt für Schritt an.`,
    welcomeBack: (studentName, chNum, chTitle, step) =>
      `Willkommen zurück, ${studentName}! Machen wir bei Kapitel ${chNum}: ${chTitle}, Schritt ${step} weiter.`,
    fallbackIntro: (studentName, chNum, chTitle, startPage, endPage, summary) =>
      `Hallo ${studentName}! Willkommen im Deutschunterricht, Kapitel ${chNum}: ${chTitle} (Seiten ${startPage}–${endPage}). ${summary} Sollen wir anfangen?`,
    sampleVoice: (studentName, teacherName) =>
      `Hallo ${studentName}! Ich bin ${teacherName}. Lass uns zusammen leicht und fröhlich Deutsch lernen!`,
    raiseHandAck: (studentName) => `Ja ${studentName}, ich höre dir zu. Was ist deine Frage?`,
    readyToResume: 'Bist du bereit, mit dem Unterricht weiterzumachen?',
    resumeLine: (studentName, step, topic, remaining) =>
      remaining ? `Super! Machen wir genau dort weiter, wo wir aufgehört haben. ${remaining}` : `Willkommen zurück, ${studentName}! Schritt ${step}: ${topic}.`,
    listeningNote: 'Ich höre auf Deutsch zu...',
    speakAloudLabel: 'Anhören',
    quickCommands: [
      { label: 'Lektion starten', text: 'Begrüße mich auf Deutsch, stelle dieses Kapitel kurz vor und beginne Schritt 1 auf Deutsch.', ml: false },
      { label: 'Nochmal erklären', text: 'Kannst du das bitte nochmal auf einfachem Deutsch erklären?', ml: false },
      { label: 'Einfaches Beispiel', text: 'Gib mir ein einfaches Beispiel auf Deutsch.', ml: false },
      { label: 'Eine Frage', text: 'Stelle mir eine kurze Übungsfrage auf Deutsch ohne die Antwort zu verraten.', ml: false },
    ],
  },
];

/**
 * Returns immersion language metadata for non-English language classes
 * (e.g. Malayalam, Hindi, Tamil, Kannada, Telugu, Sanskrit, Arabic, French, etc.).
 * Returns null for English, Mathematics, Science, Social Studies, etc.
 */
export function getSubjectLanguage(subject?: string | null): SubjectLanguageInfo | null {
  const norm = normalizeSubjectName(subject).toLowerCase();
  if (!norm || norm === 'english') return null;
  for (const lang of LANGUAGE_SUBJECTS) {
    if (lang.keywords.some((kw) => norm === kw || norm.includes(kw))) {
      return lang;
    }
  }
  return null;
}

export function getLanguageNameByTtsCode(code?: string | null): string {
  const norm = (code ?? '').toLowerCase();
  if (!norm || norm.startsWith('en')) return 'Indian English';
  const match = LANGUAGE_SUBJECTS.find(
    (l) => l.ttsCode.toLowerCase() === norm || norm.startsWith(`${l.id}-`),
  );
  return match ? `${match.englishName} (${match.nativeName})` : code || 'Indian English';
}

