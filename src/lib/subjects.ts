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
    shortLabel: 'Hindi',
    defaultTextbook: 'Grade 5 Hindi Textbook',
    defaultVisualMode: 'concept',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
    tagline: 'Reading, vocabulary, grammar & conversation in Hindi',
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
  if (seen.size === 0) return [DEFAULT_SUBJECT];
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
