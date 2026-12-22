import type {
  DefinitionItem,
  FormulaItem,
  ScheduleBlock,
  WorkedExample,
} from './schema.ts';

export const TEXTBOOK_TITLE = 'Revised Mathematics Made Easy – Class 5';
export const TEXTBOOK_AUTHOR = 'Renu Punhani';
export const TEXTBOOK_PUBLISHER = 'Creative Kids Edu Solutions Pvt. Ltd.';
export const TEXTBOOK_PDF_URL = '/assets/aistudio/maths_5_620f0db8.pdf';
export const TEXTBOOK_TOTAL_CHAPTERS = 17;
export const TEXTBOOK_UPLOADED_THROUGH_CHAPTER = 9;
export const TEXTBOOK_UPLOADED_THROUGH_PAGE = 106;

export interface ChapterSeed {
  chapterNumber: number;
  title: string;
  startPage: number;
  endPage: number;
  visualMode: string;
  summary: string;
  malayalamSummary: string;
  learningObjectives: string[];
  keyDefinitions: DefinitionItem[];
  formulas: FormulaItem[];
  workedExamples: WorkedExample[];
}

export const DEFAULT_DAILY_SCHEDULE: ScheduleBlock[] = [
  { label: 'Previous Lesson Revision', minutes: 5, purpose: 'Warm up with key facts from the last chapter.' },
  { label: 'New Mathematical Concept', minutes: 10, purpose: 'Guided English-first explanation with blackboard notes.' },
  { label: 'Animated Visual Explanation', minutes: 5, purpose: 'Interactive 3D and animated step-by-step demonstration.' },
  { label: 'Interactive Practice', minutes: 7, purpose: 'Solve real-life Kerala & Indian daily-life word problems.' },
  { label: 'Quick Assessment', minutes: 3, purpose: 'Check understanding and adapt difficulty level.' },
];

export const TEXTBOOK_CHAPTERS_SEED: ChapterSeed[] = [
  {
    chapterNumber: 1,
    title: 'Numbers and Numeration',
    startPage: 5,
    endPage: 19,
    visualMode: 'numbers',
    summary:
      'Read, write, compare, order, and round off 7-digit and 8-digit numbers in both the Indian and International Place Value Systems (up to Crores and Hundred Millions). Covers periods and commas, place value vs. face value, expanded form, successor & predecessor, forming greatest and smallest numbers, and rounding to the nearest 10, 100, and 1,000. Includes Exercises 1–5, Mental Maths, Review Exercise, Case Based Study (2011 Census state populations), Cross Curricular (planets), and Place Value Slider Lab (p. 19).',
    malayalamSummary:
      'കോടികൾ (Crores), മില്യണുകൾ (Millions) വരെയുള്ള വലിയ സംഖ്യകൾ ഇന്ത്യൻ & ഇന്റർനാഷണൽ സ്ഥാനവില (Place Value) സമ്പ്രദായങ്ങളിൽ വായിക്കാനും എഴുതാനും, വികസിത രൂപം (Expanded Form), Successor/Predecessor, താരതമ്യം, ഏറ്റവും വലിയ/ചെറിയ സംഖ്യ രൂപീകരിക്കൽ, 10, 100, 1000-ലേക്ക് റൗണ്ട് ചെയ്യൽ എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Read and write numbers up to Crores (Indian system) and Hundred Millions (International system)',
      'Compare the Indian and International place value charts (1 million = 10 lakh, 10 million = 1 crore)',
      'Find place value and face value of digits and write numbers in expanded and standard form',
      'Determine the successor (+1) and predecessor (−1) of large numbers',
      'Compare and arrange large numbers in ascending and descending order',
      'Form the greatest and smallest numbers using given digits (with and without repetition)',
      'Round off numbers to the nearest 10s, 100s, and 1,000s',
    ],
    keyDefinitions: [
      {
        term: 'Indian & International Periods',
        definitionEn:
          'Indian system groups digits as Crores | Lakhs | Thousands | Ones (3-2-2-2 from right). International system groups digits as Millions | Thousands | Ones (3-3-3 from right).',
        definitionMl:
          'ഇന്ത്യൻ സമ്പ്രദായത്തിൽ വലത്തുനിന്ന് 3-2-2-2 (Crores | Lakhs | Thousands | Ones) എന്നിങ്ങനെയും ഇന്റർനാഷണൽ സമ്പ്രദായത്തിൽ 3-3-3 (Millions | Thousands | Ones) എന്നിങ്ങനെയും കോമ ഇടുന്നു.',
      },
      {
        term: 'Place Value & Face Value',
        definitionEn:
          'Face value is the digit itself regardless of position. Place value depends on the digit’s position in the number. The place value of 0 is always 0.',
        definitionMl:
          'Face value അക്കത്തിന്റെ തനതു മൂല്യമാണ്. Place value അതിന്റെ സ്ഥാനം അനുസരിച്ചുള്ള മൂല്യമാണ്. 0-ന്റെ സ്ഥാനവില എപ്പോഴും 0 ആയിരിക്കും.',
      },
      {
        term: 'Expanded Form',
        definitionEn: 'Writing a number as the sum of the place values of all its digits.',
        definitionMl: 'ഒരു സംഖ്യയിലെ എല്ലാ അക്കങ്ങളുടെയും സ്ഥാനവിലകളുടെ തുകയായി എഴുതുന്ന രൂപം.',
      },
      {
        term: 'Successor & Predecessor',
        definitionEn:
          'The number just after a given number is its successor (+1). The number just before is its predecessor (−1).',
        definitionMl:
          'ഒരു സംഖ്യയുടെ തൊട്ടടുത്ത വലിയ സംഖ്യ Successor (+1) ഉം തൊട്ടുമുമ്പുള്ള ചെറിയ സംഖ്യ Predecessor (−1) ഉം ആണ്.',
      },
    ],
    formulas: [
      { label: '7-Digit & 8-Digit Milestones', expression: '9,99,999 + 1 = 10,00,000 | 99,99,999 + 1 = 1,00,00,000', note: '10 lakh (smallest 7-digit) · 1 crore (smallest 8-digit) · 10 crore = 9,99,99,999 + 1' },
      { label: 'Indian ↔ International', expression: '1 million = 10 lakh | 10 million = 1 crore | 100 million = 10 crore', note: 'Reference chart, pp. 7–8' },
      { label: 'Place Value', expression: 'Place Value = Face Value × Value of the Place', note: 'Place value of 0 is always 0' },
      { label: 'Successor / Predecessor', expression: 'Successor = n + 1 | Predecessor = n − 1' },
      { label: 'Rounding Off Rules', expression: 'Rule 1: digit < 5 → round down | Rule 2: digit ≥ 5 → round up', note: 'Nearest 10 (check ones), 100 (check tens), 1000 (check hundreds)' },
    ],
    workedExamples: [
      {
        title: 'Indian & International Number Names',
        pageRef: 'Textbook pp. 6–8',
        problem: 'Insert commas and write the number names for (a) 2457175 and (b) 73123058 in Indian system, and (c) 503023045 in International system.',
        steps: [
          '(a) 24,57,175 → Twenty-four lakh fifty-seven thousand one hundred seventy-five.',
          '(b) 7,31,23,058 → Seven crore thirty-one lakh twenty-three thousand fifty-eight.',
          '(c) 503,023,045 → Five hundred three million twenty-three thousand forty-five.',
        ],
        answer: '24,57,175 | 7,31,23,058 | 503,023,045',
      },
      {
        title: 'Place Value Difference & Expanded Form',
        pageRef: 'Textbook pp. 10–11',
        problem: '(a) Find the difference between the place values of the two 5s in 32,15,150. (b) Write 1,56,98,742 in expanded form.',
        steps: [
          '(a) First 5 (Thousands) = 5,000; second 5 (Tens) = 50. Difference = 5,000 − 50 = 4,950.',
          '(b) 1,00,00,000 + 50,00,000 + 6,00,000 + 90,000 + 8,000 + 700 + 40 + 2.',
        ],
        answer: '(a) 4,950 · (b) 1,00,00,000 + 50,00,000 + 6,00,000 + 90,000 + 8,000 + 700 + 40 + 2',
      },
      {
        title: 'Comparing & Forming Numbers',
        pageRef: 'Textbook pp. 12, 14',
        problem: 'Compare 15,97,285 and 15,98,285. Form the greatest and smallest 7-digit numbers using 4, 7, 6, 1, 3, 5, 9 without repetition.',
        steps: [
          'Both have 7 digits. Compare from left: 1, 5, 9 match; in Thousands place 7 < 8 → 15,97,285 < 15,98,285.',
          'Greatest (descending order): 97,65,431.',
          'Smallest (ascending order): 13,45,679.',
        ],
        answer: '15,97,285 < 15,98,285 · Greatest: 97,65,431 · Smallest: 13,45,679',
      },
      {
        title: 'Rounding Off to Nearest 10, 100 & 1,000',
        pageRef: 'Textbook pp. 15–16',
        problem: 'Round off: (a) 57 and 234 to nearest 10; (b) 349 and 5,157 to nearest 100; (c) 8,747 and 23,553 to nearest 1,000.',
        steps: [
          'Nearest 10: 57 (7 ≥ 5) → 60; 234 (4 < 5) → 230; 725 (5 ≥ 5) → 730.',
          'Nearest 100: 349 (4 < 5) → 300; 5,157 (5 ≥ 5) → 5,200; 76,485 → 76,500.',
          'Nearest 1,000: 8,747 (7 ≥ 5) → 9,000; 17,874 → 18,000; 23,553 → 24,000.',
        ],
        answer: '60, 230 | 300, 5,200 | 9,000, 24,000',
      },
    ],
  },
  {
    chapterNumber: 2,
    title: 'Roman Numerals',
    startPage: 20,
    endPage: 24,
    visualMode: 'numbers',
    summary:
      'Read and write Roman numerals beyond 100 using the 7 basic symbols (I, V, X, L, C, D, M) and the four formation rules for repetition, addition, and subtraction. Highlights the historical fact that there is no place value and no symbol for zero. Includes the Case Based study on Aryabhata (born CDLXXVI = 476 CE, wrote Aryabhatiya in CDXCIX = 499 CE, died DL = 550 CE), Mental Maths, Review Exercise, and Fun Activities.',
    malayalamSummary:
      'I (1), V (5), X (10), L (50), C (100), D (500), M (1000) എന്നീ 7 ചിഹ്നങ്ങൾ ഉപയോഗിച്ച് 100-ന് മുകളിലുള്ള റോമൻ സംഖ്യകൾ വായിക്കാനും എഴുതാനും പഠിക്കുന്നു. പൂജ്യത്തിന് ചിഹ്നമില്ലാത്തതും ആവർത്തന-കൂട്ടൽ-കുറയ്ക്കൽ നിയമങ്ങളും ഇവിടെ ഉൾപ്പെടുന്നു.',
    learningObjectives: [
      'Recall the 7 basic Roman numeral symbols: I=1, V=5, X=10, L=50, C=100, D=500, M=1000',
      'Apply repetition rules (only I, X, C, M may be repeated, at most 3 times; V, L, D never repeat)',
      'Apply addition and subtraction rules (I before V/X; X before L/C; C before D/M)',
      'Convert Hindu-Arabic numbers beyond 100 to Roman numerals and vice versa',
      'Solve real-life and historical problems involving Roman numerals (e.g., Aryabhata, p. 23)',
    ],
    keyDefinitions: [
      {
        term: 'Seven Basic Symbols',
        definitionEn: 'I = 1, V = 5, X = 10, L = 50, C = 100, D = 500, M = 1,000. There is no place value and no symbol for 0.',
        definitionMl: 'I=1, V=5, X=10, L=50, C=100, D=500, M=1000. റോമൻ സംഖ്യകളിൽ സ്ഥാനവിലയോ പൂജ്യത്തിനുള്ള ചിഹ്നമോ ഇല്ല.',
      },
      {
        term: 'Rule of Subtraction',
        definitionEn:
          'When a smaller symbol sits to the left of a greater symbol, subtract it. I can only precede V or X; X only L or C; C only D or M. V, L, and D are never subtracted.',
        definitionMl:
          'ചെറിയ ചിഹ്നം വലിയ ചിഹ്നത്തിന്റെ ഇടതുവശത്ത് വന്നാൽ കുറയ്ക്കുക. V, L, D എന്നിവ ഒരിക്കലും കുറയ്ക്കില്ല.',
      },
    ],
    formulas: [
      { label: 'Basic Symbols', expression: 'I=1 · V=5 · X=10 · L=50 · C=100 · D=500 · M=1000' },
      { label: 'Repetition Rule', expression: 'I, X, C, M → max 3 times | V, L, D → never repeat', note: 'III = 3, XXX = 30, CCC = 300' },
      { label: 'Subtraction Pairs', expression: 'IV=4, IX=9, XL=40, XC=90, CD=400, CM=900', note: 'Between two greater symbols, subtract from the succeeding symbol (LIX = 59)' },
    ],
    workedExamples: [
      {
        title: 'Converting Hindu-Arabic ↔ Roman Numerals',
        pageRef: 'Textbook p. 22',
        problem: 'Write (a) 109 and (b) 864 in Roman numerals; convert (c) CXLVI and (d) DCCLXXXVI to Hindu-Arabic.',
        steps: [
          '(a) 109 = 100 + 9 = C + IX = CIX.',
          '(b) 864 = 500 + 300 + 60 + 4 = D + CCC + LX + IV = DCCCLXIV.',
          '(c) CXLVI = 100 + (50 − 10) + 5 + 1 = 146.',
          '(d) DCCLXXXVI = 500 + 200 + 50 + 30 + 6 = 786.',
        ],
        answer: 'CIX · DCCCLXIV · 146 · 786',
      },
      {
        title: 'Case Based: Aryabhata’s Timeline',
        pageRef: 'Textbook p. 23',
        problem: 'Aryabhata was born in CDLXXVI CE, wrote Aryabhatiya in CDXCIX CE, and died in DL CE. Find the years and how long he lived.',
        steps: [
          'Born: CDLXXVI = 400 + 50 + 20 + 6 = 476 CE.',
          'Wrote Aryabhatiya: CDXCIX = 400 + 90 + 9 = 499 CE (age 499 − 476 = 23/24, textbook states XXIV).',
          'Died: DL = 500 + 50 = 550 CE. Lifespan = 550 − 476 = 74 years.',
        ],
        answer: 'Born 476 CE · Aryabhatiya 499 CE · Died 550 CE (74 years)',
      },
    ],
  },
  {
    chapterNumber: 3,
    title: 'Addition and Subtraction',
    startPage: 25,
    endPage: 32,
    visualMode: 'addition',
    summary:
      'Add and subtract 7-digit and 8-digit numbers with and without regrouping (carrying and borrowing), verify subtraction by adding back, apply properties of addition and subtraction, and solve multi-step real-life word problems. Includes Indian Railways festive-week passenger data (p. 31), Case Based study, Mental Maths, and the Associative Property strips Lab Activity (p. 32).',
    malayalamSummary:
      '7, 8 അക്കങ്ങളുള്ള വലിയ സംഖ്യകളുടെ കൂട്ടലും (Addition) കടമെടുത്തുള്ള കുറയ്ക്കലും (Subtraction with regrouping), കൂട്ടൽ-കുറയ്ക്കൽ നിയമങ്ങളും (Properties), ദൈനംദിന വാക്കുപ്രശ്നങ്ങളും പഠിക്കുന്നു.',
    learningObjectives: [
      'Add 7-digit and 8-digit numbers with and without regrouping',
      'Subtract 7-digit and 8-digit numbers accurately across zeros and verify using addition',
      'Apply commutative, associative, and zero-identity properties of addition',
      'Understand subtraction as the inverse of addition and apply its zero/self properties',
      'Solve multi-step real-life word problems involving populations and railway passengers',
    ],
    keyDefinitions: [
      {
        term: 'Addends, Sum, Minuend, Subtrahend, Difference',
        definitionEn:
          'Numbers added are addends and the result is the sum. In subtraction, we subtract the subtrahend from the minuend to get the difference.',
        definitionMl:
          'കൂട്ടുന്ന സംഖ്യകൾ Addends ഉം ഉത്തരം Sum ഉം ആണ്. കുറയ്ക്കുമ്പോൾ വലിയ സംഖ്യ Minuend, കുറയ്ക്കുന്ന സംഖ്യ Subtrahend, ഉത്തരം Difference.',
      },
      {
        term: 'Commutative & Associative Properties',
        definitionEn:
          'Changing the order of addends or how three addends are grouped does not change their sum.',
        definitionMl:
          'സംഖ്യകളുടെ ക്രമം മാറ്റിയാലും കൂട്ടിച്ചേർക്കുന്ന രീതി മാറ്റിയാലും തുക (Sum) മാറില്ല.',
      },
    ],
    formulas: [
      { label: 'Checking Subtraction', expression: 'Difference + Subtrahend = Minuend', note: 'Always check big subtractions by adding back!' },
      { label: 'Commutative Property', expression: 'a + b = b + a', note: 'e.g., 55,623 + 23,694 = 23,694 + 55,623 (p. 28)' },
      { label: 'Zero Identity & Self Subtraction', expression: 'a + 0 = a | a − 0 = a | a − a = 0' },
    ],
    workedExamples: [
      {
        title: 'Adding 7-Digit & 8-Digit Numbers',
        pageRef: 'Textbook p. 26',
        problem: '(a) Find 25,31,071 + 34,67,825. (b) A country has 3,13,14,175 men, 2,75,21,850 women, and 85,80,200 children. Find the total population.',
        steps: [
          '(a) Align columns from Ones to Ten Lakhs: 25,31,071 + 34,67,825 = 59,98,896.',
          '(b) Add men + women + children column by column with regrouping: 3,13,14,175 + 2,75,21,850 + 85,80,200 = 6,74,16,225.',
        ],
        answer: '(a) 59,98,896 · (b) 6,74,16,225',
      },
      {
        title: 'Subtraction with Regrouping & Check',
        pageRef: 'Textbook pp. 27–28',
        problem: '(a) Subtract 23,17,288 from 46,83,578 and check. (b) Find 8,32,48,000 − 3,88,43,175.',
        steps: [
          '(a) 46,83,578 − 23,17,288 = 23,66,290. Check: 23,66,290 + 23,17,288 = 46,83,578 ✓.',
          '(b) Borrow carefully across zeros: 8,32,48,000 − 3,88,43,175 = 4,44,04,825.',
        ],
        answer: '(a) 23,66,290 · (b) 4,44,04,825',
      },
    ],
  },
  {
    chapterNumber: 4,
    title: 'Multiplication and Division',
    startPage: 33,
    endPage: 44,
    visualMode: 'multiplication',
    summary:
      'Master properties of multiplication and division, multiplying and dividing by 10, 100, 1000 and their multiples, multiplying large numbers by 2- and 3-digit multipliers, long division by 2- and 3-digit divisors, checking division using the division algorithm, simplifying expressions with the DMAS rule, and solving speed/distance/time word problems. Includes Lattice Multiplication Lab (356 × 215 = 76,540, p. 44).',
    malayalamSummary:
      'ഗുണനത്തിന്റെയും ഹരണത്തിന്റെയും നിയമങ്ങൾ, 10/100/1000 കൊണ്ട് ഗുണിക്കലും ഹരിക്കലും, വലിയ സംഖ്യകളുടെ ഗുണനവും ഹരണവും, DMAS നിയമം, Lattice Multiplication എന്നിവ ഇവിടെ പഠിക്കുന്നു.',
    learningObjectives: [
      'Apply properties of multiplication (identity, zero, commutative, associative, distributive)',
      'Multiply and divide quickly by 10, 100, 1,000, and their multiples',
      'Multiply large numbers by 2-digit and 3-digit multipliers accurately',
      'Divide large numbers by 2-, 3-, and 4-digit divisors and verify using the division formula',
      'Simplify mixed numerical expressions using the DMAS order of operations',
      'Solve real-life word problems including Speed = Distance ÷ Time',
    ],
    keyDefinitions: [
      {
        term: 'Distributive Property',
        definitionEn:
          'Break one number into convenient parts and multiply each part separately, e.g. 24 × 125 = 24 × (100 + 20 + 5) or 18 × 98 = 18 × (100 − 2).',
        definitionMl:
          'ഒരു സംഖ്യയെ ചെറിയ ഭാഗങ്ങളായി പിരിച്ച് ഓരോന്നിനോടും ഗുണിച്ച് കൂട്ടുകയോ കുറയ്ക്കുകയോ ചെയ്യുന്ന രീതി.',
      },
      {
        term: 'DMAS Rule',
        definitionEn:
          'Order of operations: Division first, then Multiplication, then Addition, and finally Subtraction.',
        definitionMl:
          'കണക്കുകൾ ലഘൂകരിക്കുന്ന ക്രമം: ആദ്യം ഹരണം (D), പിന്നെ ഗുണനം (M), പിന്നെ കൂട്ടൽ (A), അവസാനം കുറയ്ക്കൽ (S).',
      },
      {
        term: 'Division by Zero',
        definitionEn: 'Dividing any number by 0 is impossible (not defined). However, 0 ÷ n = 0 for any non-zero n.',
        definitionMl: 'ഏത് സംഖ്യയെയും 0 കൊണ്ട് ഹരിക്കാൻ കഴിയില്ല. എന്നാൽ 0-നെ ഏത് സംഖ്യ കൊണ്ടും ഹരിച്ചാൽ ഉത്തരം 0 ആണ്.',
      },
    ],
    formulas: [
      { label: 'Division Check Formula', expression: 'Dividend = (Divisor × Quotient) + Remainder', note: 'Remainder < Divisor (p. 37)' },
      { label: 'Order of Operations', expression: 'D → M → A → S', note: 'Divide, Multiply, Add, Subtract' },
      { label: 'Speed Formula', expression: 'Speed = Distance ÷ Time', note: 'Textbook p. 43' },
      { label: 'Distributive Shortcut', expression: '24 × 125 = 24 × (100 + 20 + 5) = 3,000', note: '18 × 98 = 18 × (100 − 2) = 1,764 (p. 34)' },
    ],
    workedExamples: [
      {
        title: 'Large Multiplication & Word Problem',
        pageRef: 'Textbook pp. 35–36',
        problem: '(a) 13,587 × 93; (b) 1,45,832 × 627; (c) A factory makes 23,450 toys per day. How many toys in 104 days?',
        steps: [
          '(a) (13,587 × 3) + (13,587 × 90) = 40,761 + 12,22,830 = 12,63,591.',
          '(b) 1,45,832 × (7 + 20 + 600) = 9,14,36,664.',
          '(c) 23,450 × 104 = 23,450 × (100 + 4) = 23,45,000 + 93,800 = 24,38,800 toys.',
        ],
        answer: '12,63,591 · 9,14,36,664 · 24,38,800 toys',
      },
      {
        title: 'Long Division & Verification',
        pageRef: 'Textbook p. 39',
        problem: '(a) Divide 8,25,476 by 172. (b) Divide 4,12,720 by 1,072.',
        steps: [
          '(a) 8,25,476 ÷ 172 gives Quotient = 4,799, Remainder = 48. Check: 172 × 4,799 + 48 = 8,25,476.',
          '(b) 4,12,720 ÷ 1,072 gives Quotient = 385, Remainder = 0.',
        ],
        answer: '(a) Q = 4,799, R = 48 · (b) 385',
      },
      {
        title: 'Simplifying Using DMAS Rule',
        pageRef: 'Textbook pp. 40–41',
        problem: 'Simplify: (a) 8 + 12 ÷ 4 × 2 − 1  (b) 90 − 7 × 8 + 8 ÷ 2  (c) 15 + 24 ÷ 3 − 1 × 3',
        steps: [
          '(a) 8 + 3 × 2 − 1 = 8 + 6 − 1 = 14 − 1 = 13.',
          '(b) 90 − 7 × 8 + 4 = 90 − 56 + 4 = 94 − 56 = 38.',
          '(c) 15 + 8 − 1 × 3 = 15 + 8 − 3 = 23 − 3 = 20.',
        ],
        answer: '(a) 13 · (b) 38 · (c) 20',
      },
    ],
  },
  {
    chapterNumber: 5,
    title: 'Factors and Multiples',
    startPage: 45,
    endPage: 58,
    visualMode: 'numbers',
    summary:
      'Explore factors, multiples, tests of divisibility (2, 3, 4, 5, 6, 7, 8, 9, 10, 11), odd/even numbers, prime, composite, twin prime, and co-prime numbers (including Sieve of Eratosthenes, p. 49), prime factorisation (factor tree & short division), HCF (prime factorisation & long division), LCM (prime factorisation & common division), and the relationship HCF × LCM = Product of two numbers. Includes LCM 10×10 Grid Lab (p. 58).',
    malayalamSummary:
      'ഘടകങ്ങൾ (Factors), ഗുണിതങ്ങൾ (Multiples), വിഭാജ്യതാ പരിശോധനകൾ (2–11), അഭാജ്യ സംഖ്യകൾ (Prime), HCF, LCM, കൂടാതെ HCF × LCM = സംഖ്യകളുടെ ഗുണനഫലം എന്ന ബന്ധവും ഇവിടെ പഠിക്കുന്നു.',
    learningObjectives: [
      'Distinguish between factors and multiples of any number',
      'Apply tests of divisibility for 2, 3, 4, 5, 6, 7, 8, 9, 10, and 11',
      'Identify prime, composite, twin prime, and co-prime numbers using the Sieve of Eratosthenes',
      'Find prime factorisation using both factor trees and short division',
      'Calculate HCF by prime factorisation and long division, including remainder word problems',
      'Calculate LCM by prime factorisation and common division',
      'Use the property HCF × LCM = Product of the two numbers',
    ],
    keyDefinitions: [
      {
        term: 'Prime, Composite & Unique Number 1',
        definitionEn:
          'Prime numbers have exactly two factors (1 and itself). Composite numbers have more than two factors. 1 is unique (neither prime nor composite); 2 is the smallest and only even prime; 4 is the smallest composite.',
        definitionMl:
          '2 ഘടകങ്ങൾ മാത്രമുള്ളവ Prime, 2-ൽ കൂടുതൽ ഉള്ളവ Composite. 1 ഇതിൽ രണ്ടിലും പെടുന്നില്ല. 2 ആണ് ഏറ്റവും ചെറിയതും ഒരേയൊരു ഇരട്ടയുമായ അഭാജ്യ സംഖ്യ.',
      },
      {
        term: 'Co-prime & Twin Prime Numbers',
        definitionEn:
          'Two numbers whose only common factor is 1 (HCF = 1) are co-prime (e.g., 4 & 5, 64 & 81 — need not be prime). Twin primes are pairs of primes differing by 2 (e.g., 3 & 5, 11 & 13).',
        definitionMl:
          'പൊതുഘടകം 1 മാത്രമുള്ള സംഖ്യകളാണ് Co-prime. വ്യത്യാസം 2 ഉള്ള അഭാജ്യ സംഖ്യാ ജോടികളാണ് Twin primes.',
      },
      {
        term: 'HCF & LCM',
        definitionEn:
          'HCF (Highest Common Factor) is the greatest number dividing two or more numbers exactly. LCM (Least Common Multiple) is the smallest common non-zero multiple.',
        definitionMl:
          'രണ്ടോ അതിലധികമോ സംഖ്യകളെ കൃത്യമായി ഹരിക്കാവുന്ന ഏറ്റവും വലിയ സംഖ്യയാണ് HCF. ഏറ്റവും ചെറിയ പൊതു ഗുണിതമാണ് LCM.',
      },
    ],
    formulas: [
      { label: 'HCF & LCM Relation', expression: 'HCF × LCM = Product of Two Numbers', note: 'For any two numbers a and b (pp. 55–56)' },
      { label: 'Divisibility by 7 (e.g. 455)', expression: 'Remove last digit × 2 & subtract from rest', note: '45 − (5×2) = 35, divisible by 7 (p. 47)' },
      { label: 'Divisibility by 11 (e.g. 2838)', expression: '(Odd-place sum) − (Even-place sum) = 0 or multiple of 11', note: '(8+8) − (2+3) = 11 → divisible (p. 47)' },
      { label: 'Prime Check', expression: '2, 3, 5, 7, 11, 13, 17, 19, 23, 29...' },
    ],
    workedExamples: [
      {
        title: 'Prime Factorisation & HCF',
        pageRef: 'Textbook pp. 50–52',
        problem: '(a) Prime factorise 84. (b) Find HCF of 48, 72, 120. (c) Find HCF of 144 & 216 by long division.',
        steps: [
          '(a) 84 = 2 × 42 = 2 × 2 × 21 = 2 × 2 × 3 × 7.',
          '(b) 48 = 2⁴×3, 72 = 2³×3², 120 = 2³×3×5. Common = 2³ × 3 = 24.',
          '(c) 216 ÷ 144 → R = 72; 144 ÷ 72 → R = 0. Last divisor = 72.',
        ],
        answer: '(a) 2 × 2 × 3 × 7 · (b) HCF = 24 · (c) HCF = 72',
      },
      {
        title: 'HCF Remainder Problem & LCM',
        pageRef: 'Textbook pp. 52, 54',
        problem: '(a) Find the greatest number dividing 119 and 317 leaving remainders 2 and 5. (b) Find LCM of 36, 40, and 15.',
        steps: [
          '(a) Subtract remainders: 119 − 2 = 117; 317 − 5 = 312. HCF(117, 312) = 39.',
          '(b) Common division of 36, 40, 15 gives 2 × 2 × 2 × 3 × 3 × 5 = 360.',
        ],
        answer: '(a) 39 · (b) LCM = 360',
      },
      {
        title: 'Using HCF × LCM = Product',
        pageRef: 'Textbook pp. 55–56',
        problem: 'The product of two numbers is 324 and their LCM is 36. Find their HCF.',
        steps: [
          'HCF × LCM = Product of the two numbers.',
          'HCF = 324 ÷ 36 = 9.',
        ],
        answer: 'HCF = 9',
      },
    ],
  },
  {
    chapterNumber: 6,
    title: 'Fractions',
    startPage: 59,
    endPage: 76,
    visualMode: 'fractions',
    summary:
      'Classify like, unlike, proper, improper, mixed, and unit fractions; generate equivalent fractions and verify by cross-multiplication; reduce to lowest terms via HCF; compare and order using LCM; and perform addition, subtraction, multiplication, reciprocal, and division of fractions. Includes grid multiplication (½ × 3/7 = 3/14) and Art Integration Fraction Bird Lab (p. 76).',
    malayalamSummary:
      'ഭിന്നസംഖ്യകളുടെ തരങ്ങൾ (Like, Unlike, Proper, Improper, Mixed, Unit), തുല്യഭിന്നങ്ങൾ, ഏറ്റവും ചെറിയ രൂപം (Lowest Terms), താരതമ്യം, കൂട്ടൽ, കുറയ്ക്കൽ, ഗുണനം, Reciprocal, ഹരണം എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Classify proper, improper, mixed, unit, like, and unlike fractions',
      'Find equivalent fractions and verify them by cross-multiplication',
      'Reduce fractions to their lowest terms by dividing by the HCF',
      'Compare and order unlike fractions by converting to like fractions via LCM',
      'Add, subtract, multiply, and divide fractions (including mixed numbers) in daily-life problems',
      'Find the reciprocal (multiplicative inverse) of any non-zero fraction',
    ],
    keyDefinitions: [
      {
        term: 'Equivalent Fractions',
        definitionEn:
          'Fractions representing the same value. Multiply or divide both numerator and denominator by the same non-zero number, or verify with cross-multiplication (e.g., 125/300 = 5/12 because 125 × 12 = 300 × 5 = 1500).',
        definitionMl:
          'ഒരേ മൂല്യം കാണിക്കുന്ന വ്യത്യസ്ത ഭിന്നസംഖ്യകൾ. ക്രോസ് ഗുണനത്തിലൂടെ ഇത് പരിശോധിക്കാം.',
      },
      {
        term: 'Reciprocal (Multiplicative Inverse)',
        definitionEn: 'Swapping numerator and denominator gives a fraction’s reciprocal. Product of a fraction and its reciprocal is always 1.',
        definitionMl: 'അംശവും ഛേദവും പരസ്പരം മാറ്റുന്നതാണ് Reciprocal. ഇവയുടെ ഗുണനഫലം എപ്പോഴും 1 ആയിരിക്കും.',
      },
    ],
    formulas: [
      { label: 'Comparing Fractions', expression: 'Same denom → larger num wins | Same num → smaller denom wins', note: 'For unlike fractions, take LCM of denominators' },
      { label: 'Lowest Terms', expression: 'Divide Numerator & Denominator by HCF', note: 'e.g., 24/36 ÷ 12 = 2/3 (p. 64)' },
      { label: 'Multiplying Fractions', expression: '(a/b) × (c/d) = (a × c) / (b × d)', note: '"of" means multiply (2/5 of ₹450 = ₹180)' },
      { label: 'Dividing Fractions', expression: '(a/b) ÷ (c/d) = (a/b) × (d/c)', note: 'Multiply by the reciprocal of the divisor (pp. 72–73)' },
    ],
    workedExamples: [
      {
        title: 'Ordering Unlike Fractions',
        pageRef: 'Textbook p. 66',
        problem: 'Arrange 3/8, 2/3, 7/12, and 11/16 in ascending order.',
        steps: [
          'LCM of denominators 8, 3, 12, 16 is 48.',
          'Convert: 3/8 = 18/48, 2/3 = 32/48, 7/12 = 28/48, 11/16 = 33/48.',
          'Order numerators: 18 < 28 < 32 < 33.',
        ],
        answer: '3/8 < 7/12 < 2/3 < 11/16',
      },
      {
        title: 'Adding & Subtracting Mixed Numbers',
        pageRef: 'Textbook pp. 67–68',
        problem: '(a) Add 1⅜ + 1⅔ + 2 7/12.  (b) Subtract 1¾ from 3 1/7.  (c) Rohit walks 5⅔ km and 4⅕ km. Total?',
        steps: [
          '(a) 11/8 + 5/3 + 31/12 = (33 + 40 + 62)/24 = 135/24 = 45/8 = 5⅝.',
          '(b) 22/7 − 7/4 = (88 − 49)/28 = 39/28 = 1 11/28.',
          '(c) 17/3 + 21/5 = (85 + 63)/15 = 148/15 = 9 13/15 km.',
        ],
        answer: '(a) 5⅝ · (b) 1 11/28 · (c) 9 13/15 km',
      },
      {
        title: 'Multiplication & Division of Fractions',
        pageRef: 'Textbook pp. 70, 72–73',
        problem: '(a) Find 2/5 of ₹450.  (b) Divide a 4⅘ m ribbon into 8 equal pieces.  (c) Find 7⅓ ÷ 11/15.',
        steps: [
          '(a) (2/5) × 450 = 2 × 90 = ₹180.',
          '(b) 24/5 ÷ 8 = (24/5) × (1/8) = 3/5 m.',
          '(c) 22/3 ÷ 11/15 = (22/3) × (15/11) = 2 × 5 = 10.',
        ],
        answer: '(a) ₹180 · (b) 3/5 m · (c) 10',
      },
    ],
  },
  {
    chapterNumber: 7,
    title: 'Decimal Numbers',
    startPage: 77,
    endPage: 95,
    visualMode: 'decimals',
    summary:
      'Understand decimal fractions (tenths, hundredths, thousandths), decimal place value chart and expanded form (fraction & decimal forms), equivalent/like/unlike decimals, comparing & ordering, converting between fractions and decimals, and all four operations (+, −, ×, ÷) with decimals including powers of 10. Notes Bhaskaracharya’s contribution to the decimal system (p. 79), Statue of Unity coordinates (21.8380° N, 73.7191° E, p. 94), and Arrow Cards Lab (p. 95).',
    malayalamSummary:
      'ദശാംശ സംഖ്യകൾ (Tenths, Hundredths, Thousandths), സ്ഥാനവില, വികസിത രൂപം, ഭിന്നസംഖ്യ ↔ ദശാംശ മാറ്റം, കൂട്ടൽ, കുറയ്ക്കൽ, ഗുണനം, ഹരണം എന്നിവ 10/100/1000 നിയമങ്ങളോടൊപ്പം പഠിക്കുന്നു.',
    learningObjectives: [
      'Read and write decimals up to thousandths with place value and expanded form',
      'Identify like, unlike, and equivalent decimals (trailing zeros do not change value)',
      'Compare and order decimal numbers accurately',
      'Convert fractions to decimals and decimals to lowest-term fractions',
      'Add, subtract, multiply, and divide decimals including × and ÷ by 10, 100, and 1,000',
    ],
    keyDefinitions: [
      {
        term: 'Decimal Place Value',
        definitionEn:
          'Digits right of the decimal point represent tenths (1/10 = 0.1), hundredths (1/100 = 0.01), and thousandths (1/1000 = 0.001). Bhaskara II (Bhaskaracharya) explained the complete decimal system (p. 79).',
        definitionMl:
          'ദശാംശ ബിന്ദുവിന് വലതുവശത്തുള്ള സ്ഥാനങ്ങൾ പത്തിലൊന്ന് (0.1), നൂറിലൊന്ന് (0.01), ആയിരത്തിലൊന്ന് (0.001) എന്നിവയാണ്.',
      },
      {
        term: 'Like, Unlike & Equivalent Decimals',
        definitionEn:
          'Decimals with the same number of decimal places are like decimals. Adding zeros to the extreme right does not change the value (0.4 = 0.40 = 0.400).',
        definitionMl:
          'ദശാംശ ബിന്ദുവിന് ശേഷം ഒരേ എണ്ണം അക്കങ്ങളുള്ളവ Like decimals. അവസാനം പൂജ്യം ചേർത്താൽ മൂല്യം മാറില്ല.',
      },
    ],
    formulas: [
      { label: 'Multiply by 10, 100, 1000', expression: 'Shift decimal point RIGHT by 1, 2, or 3 places', note: 'p. 89' },
      { label: 'Divide by 10, 100, 1000', expression: 'Shift decimal point LEFT by 1, 2, or 3 places', note: 'p. 90' },
      { label: 'Decimal Places in Product', expression: 'Total dp = (dp in Factor 1) + (dp in Factor 2)', note: '0.067 (3 dp) × 0.89 (2 dp) = 0.05963 (5 dp)' },
    ],
    workedExamples: [
      {
        title: 'Expanded Form & Ordering Decimals',
        pageRef: 'Textbook pp. 80, 83',
        problem: '(a) Expand 294.615.  (b) Arrange 8.5, 10.525, 0.623, 0.067 in ascending order.',
        steps: [
          '(a) 200 + 90 + 4 + 6/10 + 1/100 + 5/1000 (= 200 + 90 + 4 + 0.6 + 0.01 + 0.005).',
          '(b) Convert to like decimals: 8.500, 10.525, 0.623, 0.067.',
          'Order whole & fractional parts: 0.067 < 0.623 < 8.5 < 10.525.',
        ],
        answer: '0.067 < 0.623 < 8.5 < 10.525',
      },
      {
        title: 'Fraction ↔ Decimal Conversions',
        pageRef: 'Textbook pp. 85–86',
        problem: 'Convert: (a) 0.125 and 25.8 to fractions.  (b) 6/25, 19/250, 19/4, and 4⅛ to decimals.',
        steps: [
          '(a) 0.125 = 125/1000 = 1/8; 25.8 = 25 8/10 = 25⅘.',
          '(b) 6/25 = 24/100 = 0.24; 19/250 = 76/1000 = 0.076.',
          '19/4 = 4.75; 4⅛ = 4 + 0.125 = 4.125.',
        ],
        answer: '1/8, 25⅘ | 0.24, 0.076, 4.75, 4.125',
      },
      {
        title: 'Four Operations on Decimals',
        pageRef: 'Textbook pp. 87, 89–92',
        problem: '(a) 3.2 + 51.75 + 12.458  (b) 72.375 − 42.45  (c) 0.067 × 0.89  (d) 5.8 kg ÷ 8',
        steps: [
          '(a) Align decimal points: 3.200 + 51.750 + 12.458 = 67.408.',
          '(b) 72.375 − 42.450 = 29.925.',
          '(c) 67 × 89 = 5963; place 3 + 2 = 5 decimal places → 0.05963.',
          '(d) 5.8 ÷ 8 = 0.725 kg (also: 92.36 ÷ 20 = 4.618, 0.392 ÷ 8 = 0.049).',
        ],
        answer: '(a) 67.408 · (b) 29.925 · (c) 0.05963 · (d) 0.725 kg',
      },
    ],
  },
  {
    chapterNumber: 8,
    title: 'Unitary Method',
    startPage: 96,
    endPage: 98,
    visualMode: 'money',
    summary:
      'Learn the two-step Unitary Method: first find the value of a single unit (by dividing), then find the value of any required number of units (by multiplying) or the number of units for a given total (by dividing). Covers salary, shopping, factory production, and recipe problems including the Warm Up (laddoos at ₹280/kg & samosas at ₹12 each) and Fruit Custard Case Study (p. 98).',
    malayalamSummary:
      'ആദ്യം ഒരു യൂണിറ്റിന്റെ വില/അളവ് കണ്ടുപിടിച്ച ശേഷം ആവശ്യമായ എണ്ണം യൂണിറ്റുകളുടെ മൂല്യം കണ്ടെത്തുന്ന Unitary Method രീതി ദൈനംദിന ഉദാഹരണങ്ങളോടെ പഠിക്കുന്നു.',
    learningObjectives: [
      'Define and explain the Unitary Method step by step',
      'Find the value of 1 unit from the value of many units using division',
      'Find the value of many units from 1 unit using multiplication',
      'Solve real-life word problems on earnings, shopping rates, and work output',
    ],
    keyDefinitions: [
      {
        term: 'Unitary Method',
        definitionEn:
          'A problem-solving method where we first find the value of one (unit) item and then use it to find the value of the required number of items.',
        definitionMl:
          'ആദ്യം ഒരു വസ്തുവിന്റെ വില കണ്ടുപിടിച്ച് പിന്നീട് ആവശ്യമുള്ള എണ്ണം വസ്തുക്കളുടെ വില കണ്ടെത്തുന്ന രീതി.',
      },
    ],
    formulas: [
      { label: 'Step 1 (Many → One)', expression: 'Value of 1 unit = Total value ÷ Number of units', note: 'Always divide first to get the unit rate' },
      { label: 'Step 2 (One → Many)', expression: 'Value of n units = Value of 1 unit × n', note: 'To find how many units for amount T: T ÷ Unit value' },
    ],
    workedExamples: [
      {
        title: 'Mr Bhasin’s Salary (Earnings Problem)',
        pageRef: 'Textbook p. 97',
        problem: 'Mr Bhasin earns ₹84,000 in 3 months. (a) How much will he earn in 7 months? (b) In how many months will he earn ₹3,08,000?',
        steps: [
          'Earning in 1 month = ₹84,000 ÷ 3 = ₹28,000.',
          '(a) Earning in 7 months = ₹28,000 × 7 = ₹1,96,000.',
          '(b) Months for ₹3,08,000 = ₹3,08,000 ÷ ₹28,000 = 11 months.',
        ],
        answer: '(a) ₹1,96,000 · (b) 11 months',
      },
      {
        title: 'Warm Up: Laddoos & Samosas',
        pageRef: 'Textbook p. 96',
        problem: 'If laddoos cost ₹280 per kg and samosas cost ₹12 each, find the cost of 2.5 kg of laddoos and 1½ dozen samosas.',
        steps: [
          '2.5 kg laddoos = 2.5 × ₹280 = ₹700.',
          '1½ dozen samosas = 18 samosas → 18 × ₹12 = ₹216.',
        ],
        answer: 'Laddoos: ₹700 · Samosas: ₹216 (Total ₹916)',
      },
    ],
  },
  {
    chapterNumber: 9,
    title: 'Money and Bills',
    startPage: 99,
    endPage: 106,
    visualMode: 'money',
    summary:
      'Perform addition, subtraction, multiplication, and division on rupees and paise (1 rupee = 100 paise), read and verify every component of a real shop bill (all 11 bill parts, p. 102), detect billing mistakes (My Choice Garments bill, pp. 103–104), and prepare clean cash memos like the Aftab Hardware Store bill (GHS/May/023, total ₹3,405.00, pp. 102–103).',
    malayalamSummary:
      'രൂപയും പൈസയും (₹1 = 100 paise) ഉപയോഗിച്ചുള്ള കൂട്ടൽ, കുറയ്ക്കൽ, ഗുണനം, ഹരണം, ഷോപ്പ് ബില്ലിന്റെ 11 ഭാഗങ്ങൾ, ബില്ലിലെ തെറ്റുകൾ കണ്ടെത്തൽ, സ്വന്തമായി ബില്ല് തയ്യാറാക്കൽ എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Convert between rupees and paise accurately (paise always takes 2 decimal places)',
      'Perform all four arithmetic operations (+, −, ×, ÷) on money amounts',
      'Identify the 11 essential parts of a shop bill / cash memo',
      'Check a given bill for multiplication or totalling errors and correct them',
      'Prepare accurate itemized bills from a list of purchases',
    ],
    keyDefinitions: [
      {
        term: 'Rupees & Paise Notation',
        definitionEn:
          '1 rupee = 100 paise; 1 paisa = ₹1/100 = ₹0.01. Always write paise using two digits after the decimal point (e.g., ₹5.05, not ₹5.5).',
        definitionMl: '1 രൂപ = 100 പൈസ. ദശാംശ ബിന്ദുവിന് ശേഷം പൈസ എപ്പോഴും രണ്ട് അക്കങ്ങളായി എഴുതണം.',
      },
      {
        term: '11 Parts of a Bill (p. 102)',
        definitionEn:
          'Shopkeeper name/location, customer name/address, bill number, date, S.No., particulars (items), quantity, unit price/rate, individual cost (amount), total amount, and shopkeeper signature.',
        definitionMl:
          'കടയുടെ പേര്, ഉപഭോക്താവിന്റെ പേര്, ബില്ല് നമ്പർ, തീയതി, ക്രമ നമ്പർ, സാധനങ്ങൾ, അളവ്, നിരക്ക്, തുക, ആകെ തുക, ഒപ്പ് എന്നിവയാണ് ഒരു ബില്ലിന്റെ 11 ഭാഗങ്ങൾ.',
      },
    ],
    formulas: [
      { label: 'Currency Conversion', expression: '₹1 = 100 paise | 1 paisa = ₹0.01', note: 'Multiply by 100 for paise; divide by 100 for rupees' },
      { label: 'Line Item Amount', expression: 'Amount = Quantity × Rate per Unit' },
      { label: 'Change Back', expression: 'Change = Money Paid − Total Bill Amount' },
    ],
    workedExamples: [
      {
        title: 'Four Operations on Money',
        pageRef: 'Textbook pp. 100–101',
        problem: '(a) Vanilla ice cream ₹225.75 + Strawberry ₹175.50. (b) Kritika gives ₹500 for items costing ₹250 and ₹115.70. Change? (c) 7 watches at ₹457.80. (d) 8 dozen bananas cost ₹260.80. Cost per dozen?',
        steps: [
          '(a) ₹225.75 + ₹175.50 = ₹401.25.',
          '(b) Total = ₹250.00 + ₹115.70 = ₹365.70. Change = ₹500.00 − ₹365.70 = ₹134.30.',
          '(c) 7 × ₹457.80 = ₹3,204.60.',
          '(d) ₹260.80 ÷ 8 = ₹32.60 per dozen.',
        ],
        answer: '(a) ₹401.25 · (b) ₹134.30 · (c) ₹3,204.60 · (d) ₹32.60',
      },
      {
        title: 'Checking Errors in a Bill (My Choice Garments)',
        pageRef: 'Textbook pp. 103–104',
        problem: 'Spot and fix the wrong entries in a bill where T-Shirt was billed ₹600 instead of ₹550 and Jeans ₹3,000 instead of ₹2,700, giving a printed total of ₹5,080.',
        steps: [
          'T-Shirt overcharged by ₹600 − ₹550 = ₹50.',
          'Jeans overcharged by ₹3,000 − ₹2,700 = ₹300.',
          'Corrected Total = ₹5,080 − (₹50 + ₹300) = ₹4,730.',
        ],
        answer: 'Corrected Total = ₹4,730 (₹350 saved)',
      },
      {
        title: 'Reading a Cash Memo (Aftab Hardware Store)',
        pageRef: 'Textbook pp. 102–103',
        problem: 'Verify Bill No. GHS/May/023 showing itemized hardware purchases totalling ₹3,405.00.',
        steps: [
          'Check every line item: Quantity × Rate = Amount.',
          'Sum all amounts accurately to match the grand total ₹3,405.00.',
          'Confirm bill number, date, customer details, and signature are present.',
        ],
        answer: 'Verified Grand Total: ₹3,405.00',
      },
    ],
  },
  {
    chapterNumber: 10,
    title: 'Percentage',
    startPage: 107,
    endPage: 115,
    visualMode: 'percentage',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 107–115; PDF pages pending upload). Learn the meaning of per cent (out of 100), convert seamlessly between fractions, decimals, and percentages, and find percentages of everyday quantities and scores.',
    malayalamSummary:
      'ശതമാനം (Percentage — നൂറിൽ എത്ര), ഭിന്നസംഖ്യ/ദശാംശം ↔ ശതമാനം മാറ്റം, ദൈനംദിന അളവുകളുടെ ശതമാനം എന്നിവ പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 107–115 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Understand percent (%) as a fraction with denominator 100',
      'Convert fractions and decimals to percentages and vice versa',
      'Calculate percentage of a given quantity (e.g., 25% of 80, 10% of ₹500)',
    ],
    keyDefinitions: [
      {
        term: 'Per Cent (%)',
        definitionEn: 'Means "out of 100" — for example, 35% = 35/100 = 0.35.',
        definitionMl: 'നൂറിൽ എത്ര എന്നതാണ് ശതമാനം (Per Cent). ഉദാ: 35% = 35/100.',
      },
    ],
    formulas: [
      { label: 'Fraction → %', expression: '(a / b) × 100%', note: 'e.g., 1/4 × 100% = 25%' },
      { label: '% of Quantity', expression: '(p / 100) × Total' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Finding Percentage of a Score',
        pageRef: 'Index-aligned · Ch. 10 (pp. 107–115 pending PDF)',
        problem: 'Aaliya scores 18 out of 25 in a maths quiz. What is her percentage?',
        steps: ['Write as fraction: 18/25', 'Multiply by 100%: (18/25) × 100% = 18 × 4%', '= 72%'],
        answer: '72%',
      },
    ],
  },
  {
    chapterNumber: 11,
    title: 'Measurement',
    startPage: 116,
    endPage: 127,
    visualMode: 'measurement',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 116–127; PDF pages pending upload). Convert and calculate using metric units of length (mm, cm, m, km), mass (g, kg), and capacity (mL, L) with everyday Indian contexts.',
    malayalamSummary:
      'നീളം (Length), ഭാരം (Mass), ശേഷി (Capacity) എന്നിവയുടെ മെട്രിക് യൂണിറ്റുകളും മാറ്റങ്ങളും ഇവിടെ പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 116–127 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Convert length, weight, and capacity across metric units',
      'Add and subtract mixed measurement units accurately',
      'Solve real-life travel distance and cooking ingredient problems',
    ],
    keyDefinitions: [
      {
        term: 'Metric Ladder',
        definitionEn: 'Units grow and shrink by powers of 10: kilo, hecto, deca, base, deci, centi, milli.',
        definitionMl: '10-ന്റെ ഗുണിതങ്ങളായി മാറുന്ന അളവ് യൂണിറ്റുകൾ.',
      },
    ],
    formulas: [
      { label: 'Length', expression: '1 km = 1,000 m · 1 m = 100 cm · 1 cm = 10 mm' },
      { label: 'Mass & Capacity', expression: '1 kg = 1,000 g | 1 L = 1,000 mL' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Measuring Juice',
        pageRef: 'Index-aligned · Ch. 11 (pp. 116–127 pending PDF)',
        problem: 'A jug holds 2 L 250 mL of lime juice. If 750 mL is served, how much remains?',
        steps: ['Convert: 2 L 250 mL = 2,250 mL', '2,250 − 750 = 1,500 mL', 'Convert back: 1 L 500 mL'],
        answer: '1 L 500 mL (1.5 L)',
      },
    ],
  },
  {
    chapterNumber: 12,
    title: 'Time',
    startPage: 128,
    endPage: 137,
    visualMode: 'time',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 128–137; PDF pages pending upload). Read 12-hour and 24-hour clocks, convert time units, calculate elapsed time, and solve calendar and timetable word problems.',
    malayalamSummary:
      'സമയം (12 & 24 മണിക്കൂർ ക്ലോക്ക്), സമയ മാറ്റങ്ങൾ, Elapsed Time, കലണ്ടർ കണക്കുകൾ എന്നിവ പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 128–137 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Convert between 12-hour (AM/PM) and 24-hour clock times',
      'Convert hours, minutes, and seconds and add/subtract time',
      'Calculate elapsed duration between start and end times',
    ],
    keyDefinitions: [
      {
        term: 'Elapsed Time',
        definitionEn: 'The total time that passes between the start and end of an event.',
        definitionMl: 'ഒരു പ്രവൃത്തി തുടങ്ങുന്നതും അവസാനിക്കുന്നതും തമ്മിലുള്ള സമയ വ്യത്യാസം.',
      },
    ],
    formulas: [
      { label: 'Time Units', expression: '1 hour = 60 min | 1 min = 60 sec | 1 day = 24 hours' },
      { label: '24-Hour Conversion', expression: 'PM (1:00–11:59) → add 12 to hours' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Study Duration',
        pageRef: 'Index-aligned · Ch. 12 (pp. 128–137 pending PDF)',
        problem: 'Aaliya starts maths at 4:45 PM and finishes at 5:30 PM. How long did she study?',
        steps: ['4:45 PM to 5:00 PM = 15 minutes', '5:00 PM to 5:30 PM = 30 minutes', 'Total = 15 + 30 = 45 minutes'],
        answer: '45 minutes',
      },
    ],
  },
  {
    chapterNumber: 13,
    title: 'Temperature',
    startPage: 138,
    endPage: 142,
    visualMode: 'time',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 138–142; PDF pages pending upload). Read Celsius (°C) and Fahrenheit (°F) scales on clinical and weather thermometers, compare temperatures, and convert between °C and °F.',
    malayalamSummary:
      'താപനില അളക്കൽ, സെൽഷ്യസ് (°C), ഫാരൻഹീറ്റ് (°F) തെർമോമീറ്ററുകൾ വായിക്കാനും മാറ്റാനും പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 138–142 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Read temperatures accurately on Celsius (°C) and Fahrenheit (°F) scales',
      'Recall freezing, boiling, and normal human body temperatures',
      'Convert simple temperatures between °C and °F',
    ],
    keyDefinitions: [
      {
        term: 'Temperature Scales',
        definitionEn:
          'Celsius (°C) and Fahrenheit (°F) measure how hot or cold something is. Water freezes at 0°C (32°F) and boils at 100°C (212°F).',
        definitionMl:
          'ചൂടും തണുപ്പും അളക്കുന്ന യൂണിറ്റുകളാണ് °C ഉം °F ഉം. വെള്ളം 0°C (32°F)-ൽ തണുത്തുറയുകയും 100°C (212°F)-ൽ തിളയ്ക്കുകയും ചെയ്യുന്നു.',
      },
    ],
    formulas: [
      { label: '°C → °F', expression: '°F = (°C × 9/5) + 32' },
      { label: '°F → °C', expression: '°C = (°F − 32) × 5/9', note: 'Normal body temp: 37°C = 98.6°F' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Celsius to Fahrenheit',
        pageRef: 'Index-aligned · Ch. 13 (pp. 138–142 pending PDF)',
        problem: 'Convert a warm Trivandrum afternoon temperature of 30°C to Fahrenheit.',
        steps: ['(30 × 9/5) + 32 = (6 × 9) + 32', '= 54 + 32 = 86°F'],
        answer: '86°F',
      },
    ],
  },
  {
    chapterNumber: 14,
    title: 'Geometry',
    startPage: 143,
    endPage: 162,
    visualMode: 'geometry',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 143–162; PDF pages pending upload). Explore points, lines, rays, angles (acute, right, obtuse, straight, reflex), triangles, quadrilaterals, circles, and 3D solids.',
    malayalamSummary:
      'ബിന്ദു, രേഖ, കോണുകൾ (Angles), ത്രികോണങ്ങൾ, ചതുർഭുജങ്ങൾ, വൃത്തം, ത്രിമാന രൂപങ്ങൾ (3D Shapes) എന്നിവ ഇവിടെ പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 143–162 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Identify and classify acute, right, obtuse, and straight angles',
      'Understand parts of a circle: centre, radius, diameter, chord',
      'Classify triangles by sides and angles',
      'Recognise faces, edges, and vertices of 3D solids',
    ],
    keyDefinitions: [
      {
        term: 'Acute / Right / Obtuse Angle',
        definitionEn: 'Acute is less than 90°, Right is exactly 90°, and Obtuse is between 90° and 180°.',
        definitionMl: '90°-യിൽ കുറവ് Acute, 90° Right, 90°-യ്ക്കും 180°-യ്ക്കും ഇടയിൽ Obtuse കോൺ.',
      },
    ],
    formulas: [
      { label: 'Circle Diameter', expression: 'Diameter = 2 × Radius' },
      { label: 'Triangle Angle Sum', expression: '∠A + ∠B + ∠C = 180°' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Circle Radius & Diameter',
        pageRef: 'Index-aligned · Ch. 14 (pp. 143–162 pending PDF)',
        problem: 'If a bangle has radius 3.5 cm, what is its diameter?',
        steps: ['Diameter = 2 × Radius', '2 × 3.5 cm = 7 cm'],
        answer: '7 cm',
      },
    ],
  },
  {
    chapterNumber: 15,
    title: 'Perimeter, Area and Volume',
    startPage: 163,
    endPage: 176,
    visualMode: 'area_volume',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 163–176; PDF pages pending upload). Calculate boundary length (perimeter), surface covering (area), and 3D space inside (volume) using gardens, floor tiles, and boxes.',
    malayalamSummary:
      'ചുറ്റളവ് (Perimeter), വിസ്തീർണ്ണം (Area), വ്യാപ്തം (Volume) എന്നിവ പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 163–176 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Calculate perimeter of squares, rectangles, and polygons',
      'Find area of squares and rectangles in square units',
      'Find volume of cubes and cuboids in cubic units',
    ],
    keyDefinitions: [
      {
        term: 'Perimeter vs Area vs Volume',
        definitionEn:
          'Perimeter is the boundary around a shape, Area is the flat space inside, and Volume is the 3D space inside a solid.',
        definitionMl:
          'Perimeter എന്നാൽ ചുറ്റളവ്, Area എന്നാൽ ഉള്ളിലെ പരപ്പളവ്, Volume എന്നാൽ ഉള്ളിലെ 3D സ്ഥലം.',
      },
    ],
    formulas: [
      { label: 'Rectangle Perimeter', expression: 'P = 2 × (length + breadth)' },
      { label: 'Rectangle Area', expression: 'A = length × breadth' },
      { label: 'Cuboid Volume', expression: 'V = l × b × h' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Fencing a Garden',
        pageRef: 'Index-aligned · Ch. 15 (pp. 163–176 pending PDF)',
        problem: 'A rectangular garden is 8 m long and 5 m wide. Find its perimeter and area.',
        steps: ['Perimeter = 2 × (8 + 5) = 2 × 13 = 26 m', 'Area = 8 × 5 = 40 sq m'],
        answer: 'Perimeter = 26 m, Area = 40 sq m',
      },
    ],
  },
  {
    chapterNumber: 16,
    title: 'Symmetry and Patterns',
    startPage: 177,
    endPage: 188,
    visualMode: 'symmetry',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 177–188; PDF pages pending upload). Discover lines of symmetry, mirror reflections, tiling patterns, rotational turns, and growing number sequences.',
    malayalamSummary:
      'സമമിതി (Symmetry), കണ്ണാടി പ്രതിഫലനം (Reflection), പാറ്റേണുകൾ, സംഖ്യാ ക്രമങ്ങൾ എന്നിവ പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 177–188 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Identify lines of symmetry in everyday shapes and letters',
      'Complete mirror reflections cleanly across an axis',
      'Spot and extend number and geometric patterns',
    ],
    keyDefinitions: [
      {
        term: 'Line of Symmetry',
        definitionEn: 'An imaginary fold line that divides a shape into two identical matching halves.',
        definitionMl: 'ഒരു രൂപത്തെ തുല്യവും ഒരുപോലെയുമായ രണ്ട് ഭാഗങ്ങളായി മടക്കാവുന്ന രേഖ.',
      },
    ],
    formulas: [
      { label: 'Turn Angles', expression: 'Quarter turn = 90° | Half turn = 180° | Full turn = 360°' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Number Pattern',
        pageRef: 'Index-aligned · Ch. 16 (pp. 177–188 pending PDF)',
        problem: 'Find the next two terms in: 3, 6, 12, 24, __, __',
        steps: ['Rule: multiply each term by 2', '24 × 2 = 48', '48 × 2 = 96'],
        answer: '48, 96',
      },
    ],
  },
  {
    chapterNumber: 17,
    title: 'Data Handling',
    startPage: 189,
    endPage: 200,
    visualMode: 'data',
    summary:
      'Syllabus-aligned study aid matching the textbook index (pp. 189–200; PDF pages pending upload; Answers pp. 201–208). Collect, organise, and read tally marks, pictographs, bar graphs, and circle (pie) charts.',
    malayalamSummary:
      'ടാലി മാർക്ക്, ചിത്രഗ്രാഫ് (Pictograph), ബാർ ഗ്രാഫ്, വൃത്തഗ്രാഫ് എന്നിവ വായിക്കാനും ഉണ്ടാക്കാനും പഠിക്കുന്നു. (പാഠപുസ്തക പേജുകൾ 189–200 അപ്‌ലോഡ് ചെയ്യാനുണ്ട്.)',
    learningObjectives: [
      'Interpret pictographs using a key/scale',
      'Read and compare values in bar graphs accurately',
      'Organise raw survey counts using tally marks',
    ],
    keyDefinitions: [
      {
        term: 'Pictograph Key',
        definitionEn: 'Shows how many real objects each picture symbol stands for.',
        definitionMl: 'ഒരു ചിത്രം എത്ര യഥാർത്ഥ വസ്തുക്കളെ സൂചിപ്പിക്കുന്നു എന്ന് കാണിക്കുന്ന വിവരം.',
      },
    ],
    formulas: [
      { label: 'Total from Pictograph', expression: 'Number of symbols × Value of 1 symbol' },
    ],
    workedExamples: [
      {
        title: 'Syllabus Study Aid: Fruit Survey Bar Graph',
        pageRef: 'Index-aligned · Ch. 17 (pp. 189–200 pending PDF)',
        problem: 'If 1 star = 4 students and Mango has 5 stars, how many students chose Mango?',
        steps: ['5 stars × 4 students per star = 20 students'],
        answer: '20 students',
      },
    ],
  },
];

export interface QuestionSeed {
  chapterNumber: number;
  difficulty: 1 | 2 | 3;
  questionType: 'mcq' | 'fill_blank' | 'word_problem' | 'mental_math';
  prompt: string;
  options: string[];
  correctAnswer: string;
  hint: string;
  explanationEn: string;
  explanationMl: string;
  pageRef: string;
  sourceType?: 'textbook_aligned' | 'ai_supplementary';
}

export const SUPPLEMENTARY_QUESTIONS_SEED: QuestionSeed[] = [
  {
    chapterNumber: 1,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 9,99,999 + 1 in the Indian Place Value System?',
    options: ['1,00,000 (1 lakh)', '10,00,000 (10 lakh)', '1,00,00,000 (1 crore)', '9,99,990'],
    correctAnswer: '10,00,000 (10 lakh)',
    hint: 'Adding 1 to the greatest 6-digit number gives the smallest 7-digit number.',
    explanationEn: '9,99,999 + 1 = 10,00,000 (Ten lakh), which is also 1 million in the International system.',
    explanationMl: '9,99,999 + 1 = 10,00,000 (പത്ത് ലക്ഷം / 1 മില്യൺ).',
    pageRef: 'Textbook Ch. 1 (p. 6)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 1,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Find the difference between the place values of the two 5s in 32,15,150.',
    options: ['4,900', '4,950', '5,050', '495'],
    correctAnswer: '4,950',
    hint: 'One 5 is in the Thousands place and the other 5 is in the Tens place.',
    explanationEn: 'Place values are 5,000 and 50. Their difference is 5,000 − 50 = 4,950.',
    explanationMl: 'സ്ഥാനവിലകൾ 5,000 ഉം 50 ഉം ആണ്. വ്യത്യാസം 5,000 − 50 = 4,950.',
    pageRef: 'Textbook Ch. 1 (p. 10)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 1,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'What is 17,874 rounded off to the nearest 1,000?',
    options: ['17,000', '17,800', '17,900', '18,000'],
    correctAnswer: '18,000',
    hint: 'Look at the hundreds digit (8). Since 8 ≥ 5, round up!',
    explanationEn: 'In 17,874, the hundreds digit is 8 (≥ 5), so it rounds up to 18,000.',
    explanationMl: 'നൂറിന്റെ സ്ഥാനത്തുള്ള അക്കം 8 (≥ 5) ആയതിനാൽ 18,000 എന്ന് റൗണ്ട് ചെയ്യുന്നു.',
    pageRef: 'Textbook Ch. 1 (p. 16)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 2,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'Which Roman numeral represents 109?',
    options: ['ICX', 'CIX', 'CXIX', 'XCI'],
    correctAnswer: 'CIX',
    hint: 'Break 109 into 100 + 9.',
    explanationEn: '100 = C and 9 = IX, so 109 = CIX.',
    explanationMl: '100 = C, 9 = IX. അതിനാൽ 109 = CIX.',
    pageRef: 'Textbook Ch. 2 (p. 22)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 2,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Convert the Roman numeral CXLVI into a Hindu-Arabic number.',
    options: ['144', '146', '156', '166'],
    correctAnswer: '146',
    hint: 'C = 100, XL = 50 − 10, VI = 6.',
    explanationEn: 'CXLVI = 100 + 40 + 6 = 146.',
    explanationMl: 'C(100) + XL(40) + VI(6) = 146.',
    pageRef: 'Textbook Ch. 2 (p. 22)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 2,
    difficulty: 3,
    questionType: 'word_problem',
    prompt: 'Aryabhata was born in CDLXXVI CE and died in DL CE. How many years did he live?',
    options: ['70 years', '72 years', '74 years', '76 years'],
    correctAnswer: '74 years',
    hint: 'CDLXXVI = 476 and DL = 550.',
    explanationEn: '550 − 476 = 74 years.',
    explanationMl: '550 − 476 = 74 വർഷം.',
    pageRef: 'Textbook Ch. 2 Case Study (p. 23)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 3,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 25,31,071 + 34,67,825?',
    options: ['59,98,896', '59,88,896', '60,08,896', '58,98,896'],
    correctAnswer: '59,98,896',
    hint: 'Add place by place from Ones: 1+5=6, 7+2=9, 0+8=8.',
    explanationEn: 'Column-wise addition gives 59,98,896.',
    explanationMl: 'ഓരോ സ്ഥാനത്തും ക്രമമായി കൂട്ടിയാൽ 59,98,896 ലഭിക്കും.',
    pageRef: 'Textbook Ch. 3 (p. 26)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 3,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Which addition property is shown by 55,623 + 23,694 = 23,694 + 55,623?',
    options: ['Identity Property', 'Commutative Property', 'Associative Property', 'Inverse Property'],
    correctAnswer: 'Commutative Property',
    hint: 'Changing the order of two addends leaves the sum unchanged.',
    explanationEn: 'a + b = b + a is the Commutative Property of addition.',
    explanationMl: 'സംഖ്യകളുടെ ക്രമം മാറ്റിയാലും തുക മാറാത്തത് Commutative Property ആണ്.',
    pageRef: 'Textbook Ch. 3 (p. 28)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 4,
    difficulty: 1,
    questionType: 'mental_math',
    prompt: 'Using the DMAS rule, solve: 8 + 12 ÷ 4 × 2 − 1',
    options: ['9', '11', '13', '15'],
    correctAnswer: '13',
    hint: 'Do Division first (12 ÷ 4 = 3), then Multiplication (3 × 2 = 6).',
    explanationEn: '8 + 3 × 2 − 1 = 8 + 6 − 1 = 13.',
    explanationMl: '12÷4=3, 3×2=6, 8+6−1 = 13.',
    pageRef: 'Textbook Ch. 4 (p. 40)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 4,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Simplify using DMAS: 90 − 7 × 8 + 8 ÷ 2',
    options: ['30', '34', '38', '42'],
    correctAnswer: '38',
    hint: 'Evaluate 8 ÷ 2 = 4 and 7 × 8 = 56 first, then 90 − 56 + 4.',
    explanationEn: '90 − 56 + 4 = 34 + 4 = 38.',
    explanationMl: '90 − 56 + 4 = 38.',
    pageRef: 'Textbook Ch. 4 (p. 41)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 4,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'A toy factory produces 23,450 toys each day. How many toys does it make in 104 days?',
    options: ['23,45,000', '24,38,800', '24,28,800', '23,93,800'],
    correctAnswer: '24,38,800',
    hint: 'Split 104 = 100 + 4: 23,45,000 + 93,800.',
    explanationEn: '23,450 × 104 = 24,38,800 toys.',
    explanationMl: '23,450 × 100 = 23,45,000; 23,450 × 4 = 93,800. ആകെ 24,38,800.',
    pageRef: 'Textbook Ch. 4 (p. 36)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 5,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is the prime factorisation of 84?',
    options: ['2 × 2 × 21', '2 × 2 × 3 × 7', '4 × 3 × 7', '2 × 3 × 14'],
    correctAnswer: '2 × 2 × 3 × 7',
    hint: 'Keep splitting until every factor is a prime number.',
    explanationEn: '84 = 2 × 2 × 3 × 7 (all four factors are prime).',
    explanationMl: '84-ന്റെ അഭാജ്യ ഘടകങ്ങൾ 2 × 2 × 3 × 7 ആണ്.',
    pageRef: 'Textbook Ch. 5 (p. 50)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 5,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'The product of two numbers is 324 and their LCM is 36. What is their HCF?',
    options: ['6', '8', '9', '12'],
    correctAnswer: '9',
    hint: 'Use HCF × LCM = Product of the two numbers.',
    explanationEn: 'HCF = 324 ÷ 36 = 9.',
    explanationMl: 'HCF = 324 ÷ 36 = 9.',
    pageRef: 'Textbook Ch. 5 (p. 56)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 5,
    difficulty: 3,
    questionType: 'word_problem',
    prompt: 'Find the greatest number that divides 119 and 317 leaving remainders 2 and 5 respectively.',
    options: ['13', '26', '39', '52'],
    correctAnswer: '39',
    hint: 'Subtract the remainders first (119 − 2 and 317 − 5), then find their HCF.',
    explanationEn: '117 = 39 × 3 and 312 = 39 × 8, so HCF(117, 312) = 39.',
    explanationMl: '119−2=117, 317−5=312. ഇവയുടെ HCF = 39.',
    pageRef: 'Textbook Ch. 5 (p. 52)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 6,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 24/36 reduced to its lowest terms?',
    options: ['4/6', '6/9', '2/3', '3/4'],
    correctAnswer: '2/3',
    hint: 'Divide both numerator and denominator by their HCF (12).',
    explanationEn: '24 ÷ 12 = 2 and 36 ÷ 12 = 3, giving 2/3.',
    explanationMl: '24-ഉം 36-ഉം 12 കൊണ്ട് ഹരിച്ചാൽ 2/3 ലഭിക്കും.',
    pageRef: 'Textbook Ch. 6 (p. 64)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 6,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'Find 2/5 of ₹450.',
    options: ['₹90', '₹150', '₹180', '₹225'],
    correctAnswer: '₹180',
    hint: 'First find 1/5 of ₹450 (divide by 5), then multiply by 2.',
    explanationEn: '450 ÷ 5 = 90; 90 × 2 = ₹180.',
    explanationMl: '450 ÷ 5 = 90; 90 × 2 = ₹180.',
    pageRef: 'Textbook Ch. 6 (p. 70)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 6,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Calculate: 7⅓ ÷ 11/15',
    options: ['5', '8', '10', '11'],
    correctAnswer: '10',
    hint: 'Convert 7⅓ = 22/3 and multiply by the reciprocal 15/11.',
    explanationEn: '(22/3) × (15/11) = 2 × 5 = 10.',
    explanationMl: '(22/3) × (15/11) = 10.',
    pageRef: 'Textbook Ch. 6 (p. 73)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 7,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'Write 6/25 as a decimal number.',
    options: ['0.024', '0.24', '0.25', '0.625'],
    correctAnswer: '0.24',
    hint: 'Multiply numerator and denominator by 4 to get hundredths.',
    explanationEn: '6/25 = 24/100 = 0.24.',
    explanationMl: '6/25 = 24/100 = 0.24.',
    pageRef: 'Textbook Ch. 7 (p. 86)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 7,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'What is 0.067 × 0.89?',
    options: ['0.5963', '0.05963', '0.005963', '5.963'],
    correctAnswer: '0.05963',
    hint: '67 × 89 = 5963. Count total decimal places: 3 + 2 = 5.',
    explanationEn: 'With 5 decimal places, 5963 becomes 0.05963.',
    explanationMl: '67 × 89 = 5963. ആകെ 5 ദശാംശ സ്ഥാനങ്ങൾ നൽകിയാൽ 0.05963.',
    pageRef: 'Textbook Ch. 7 (p. 89)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 7,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: '5.8 kg of sweets are packed equally into 8 boxes. How much is in each box?',
    options: ['0.625 kg', '0.725 kg', '0.75 kg', '0.825 kg'],
    correctAnswer: '0.725 kg',
    hint: 'Divide 5.800 by 8 step by step.',
    explanationEn: '5.8 ÷ 8 = 0.725 kg.',
    explanationMl: '5.8 ÷ 8 = 0.725 kg.',
    pageRef: 'Textbook Ch. 7 (p. 92)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 8,
    difficulty: 1,
    questionType: 'word_problem',
    prompt: 'Mr Bhasin earns ₹84,000 in 3 months. How much will he earn in 7 months?',
    options: ['₹1,68,000', '₹1,84,000', '₹1,96,000', '₹2,10,000'],
    correctAnswer: '₹1,96,000',
    hint: 'First find 1 month’s income: ₹84,000 ÷ 3.',
    explanationEn: '1 month = ₹28,000. 7 months = 7 × ₹28,000 = ₹1,96,000.',
    explanationMl: '1 മാസം = ₹28,000. 7 മാസം = ₹1,96,000.',
    pageRef: 'Textbook Ch. 8 (p. 97)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 9,
    difficulty: 1,
    questionType: 'word_problem',
    prompt: 'Kritika buys items for ₹250 and ₹115.70 and pays ₹500. What change does she get back?',
    options: ['₹134.30', '₹135.30', '₹144.30', '₹124.70'],
    correctAnswer: '₹134.30',
    hint: 'Add ₹250.00 + ₹115.70 first, then subtract from ₹500.00.',
    explanationEn: 'Total = ₹365.70. Change = ₹500.00 − ₹365.70 = ₹134.30.',
    explanationMl: 'ആകെ ₹365.70. ബാക്കി ₹500.00 − ₹365.70 = ₹134.30.',
    pageRef: 'Textbook Ch. 9 (p. 100)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 9,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: '8 dozen bananas cost ₹260.80. What is the cost of 1 dozen bananas?',
    options: ['₹30.60', '₹31.80', '₹32.60', '₹34.20'],
    correctAnswer: '₹32.60',
    hint: 'Divide ₹260.80 by 8.',
    explanationEn: '₹260.80 ÷ 8 = ₹32.60 per dozen.',
    explanationMl: '₹260.80 ÷ 8 = ₹32.60.',
    pageRef: 'Textbook Ch. 9 (p. 101)',
    sourceType: 'textbook_aligned',
  },
  {
    chapterNumber: 10,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 50% of 80?',
    options: ['20', '30', '40', '50'],
    correctAnswer: '40',
    hint: '50% means exactly half.',
    explanationEn: '50% = 50/100 = 1/2. Half of 80 is 40.',
    explanationMl: '50% എന്നാൽ പകുതിയാണ്. 80-ന്റെ പകുതി 40.',
    pageRef: 'AI Supplementary · Ch. 10 (pp. 107–115 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 11,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'How many metres are in 3.5 km?',
    options: ['350 m', '3,050 m', '3,500 m', '35,000 m'],
    correctAnswer: '3,500 m',
    hint: 'Remember: 1 km = 1,000 m.',
    explanationEn: '3.5 × 1,000 = 3,500 m.',
    explanationMl: '1 km = 1,000 m. അതിനാൽ 3.5 km = 3,500 m.',
    pageRef: 'AI Supplementary · Ch. 11 (pp. 116–127 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 12,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 3:15 PM on a 24-hour clock?',
    options: ['03:15', '13:15', '15:15', '17:15'],
    correctAnswer: '15:15',
    hint: 'For PM hours after 12:59, add 12 to the hour.',
    explanationEn: '3 + 12 = 15, so 3:15 PM is 15:15.',
    explanationMl: 'PM സമയത്ത് 12 കൂട്ടുക: 3 + 12 = 15:15.',
    pageRef: 'AI Supplementary · Ch. 12 (pp. 128–137 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 13,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Normal human body temperature is:',
    options: ['32°C (90°F)', '37°C (98.6°F)', '40°C (104°F)', '0°C (32°F)'],
    correctAnswer: '37°C (98.6°F)',
    hint: 'Check on a clinical thermometer!',
    explanationEn: 'Normal human body temperature is 37°C, which equals 98.6°F.',
    explanationMl: 'സാധാരണ ശരീര താപനില 37°C (98.6°F) ആണ്.',
    pageRef: 'AI Supplementary · Ch. 13 (pp. 138–142 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 14,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'An angle measuring 125° is called an:',
    options: ['Acute angle', 'Right angle', 'Obtuse angle', 'Straight angle'],
    correctAnswer: 'Obtuse angle',
    hint: 'Compare 125° with 90° and 180°.',
    explanationEn: 'Because 125° is greater than 90° and less than 180°, it is an obtuse angle.',
    explanationMl: '90°-യിൽ കൂടുതലും 180°-യിൽ കുറവും ഉള്ള കോൺ Obtuse Angle ആണ്.',
    pageRef: 'AI Supplementary · Ch. 14 (pp. 143–162 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 15,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'A square tile has side 9 cm. What is its area?',
    options: ['18 sq cm', '36 sq cm', '81 sq cm', '72 sq cm'],
    correctAnswer: '81 sq cm',
    hint: 'Area of a square = side × side (not 4 × side!).',
    explanationEn: 'Area = 9 cm × 9 cm = 81 sq cm. (36 cm is the perimeter.)',
    explanationMl: 'സമചതുരത്തിന്റെ വിസ്തീർണ്ണം = വശം × വശം = 9 × 9 = 81 sq cm.',
    pageRef: 'AI Supplementary · Ch. 15 (pp. 163–176 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 16,
    difficulty: 1,
    questionType: 'mental_math',
    prompt: 'Complete the pattern: 5, 11, 17, 23, __',
    options: ['27', '28', '29', '30'],
    correctAnswer: '29',
    hint: 'Find how much is added to jump from 5 to 11, and 11 to 17.',
    explanationEn: 'Each term increases by +6, so 23 + 6 = 29.',
    explanationMl: 'ഓരോ സംഖ്യയിലും 6 കൂട്ടുന്നു. 23 + 6 = 29.',
    pageRef: 'AI Supplementary · Ch. 16 (pp. 177–188 pending PDF)',
    sourceType: 'ai_supplementary',
  },
  {
    chapterNumber: 17,
    difficulty: 1,
    questionType: 'word_problem',
    prompt: 'In a pictograph, 1 book icon = 5 books. If Aaliya read 4 book icons, how many books did she read?',
    options: ['9', '16', '20', '25'],
    correctAnswer: '20',
    hint: 'Multiply the number of icons by the key value.',
    explanationEn: '4 × 5 = 20 books.',
    explanationMl: '4 × 5 = 20 പുസ്തകങ്ങൾ.',
    pageRef: 'AI Supplementary · Ch. 17 (pp. 189–200 pending PDF)',
    sourceType: 'ai_supplementary',
  },
];

export interface ExtraSubjectChapterSeed extends ChapterSeed {
  id: string;
  subject: string;
  textbookTitle: string;
  author: string;
  publisher: string;
}

export const EXTRA_SUBJECT_CHAPTERS_SEED: ExtraSubjectChapterSeed[] = [
  {
    id: 'sci-1',
    subject: 'Science',
    chapterNumber: 1,
    title: 'Parts of a Plant and Photosynthesis',
    startPage: 1,
    endPage: 12,
    textbookTitle: 'Grade 5 Science Textbook',
    author: 'School Curriculum',
    publisher: 'The Oxford School, Trivandrum',
    visualMode: 'concept',
    summary:
      'Explore roots, stems, leaves, flowers, and fruits, and discover how green leaves use sunlight, water, and carbon dioxide to prepare food for the plant.',
    malayalamSummary:
      'ചെടികളുടെ വേര്, തണ്ട്, ഇല, പൂവ്, കായ് എന്നിവയുടെ ധർമ്മങ്ങളും പ്രകാശസംശ്ലേഷണത്തിലൂടെ ഇലകൾ എങ്ങനെ ഭക്ഷണം ഉണ്ടാക്കുന്നു എന്നും പഠിക്കാം.',
    learningObjectives: [
      'Identify the main parts of a flowering plant and their functions.',
      'Explain how leaves make food using sunlight, water, and air.',
      'Compare taproots and fibrous roots using Kerala plants like mango and coconut.',
      'Recognize why green plants are called producers.',
    ],
    keyDefinitions: [
      {
        term: 'Photosynthesis',
        definitionEn: 'The process by which green leaves use sunlight, water, and carbon dioxide to make food and release oxygen.',
        definitionMl: 'സൂര്യപ്രകാശവും വെള്ളവും കാർബൺ ഡയോക്സൈഡും ഉപയോഗിച്ച് പച്ച ഇലകൾ ഭക്ഷണം നിർമ്മിക്കുന്ന പ്രക്രിയ.',
      },
      {
        term: 'Chlorophyll',
        definitionEn: 'The green pigment in leaves that absorbs sunlight for making food.',
        definitionMl: 'ഇലകൾക്ക് പച്ചനിറം നൽകുകയും സൂര്യപ്രകാശം ആഗിരണം ചെയ്യുകയും ചെയ്യുന്ന വർണ്ണവസ്തു.',
      },
      {
        term: 'Stomata',
        definitionEn: 'Tiny openings on the underside of leaves through which plants breathe.',
        definitionMl: 'ഇലകളുടെ അടിഭാഗത്തുള്ള വാതകക്കൈമാറ്റത്തിനായുള്ള സൂക്ഷ്മ സുഷിരങ്ങൾ.',
      },
    ],
    formulas: [
      {
        label: 'Photosynthesis Equation',
        expression: 'Water + Carbon Dioxide + Sunlight → Food + Oxygen',
        note: 'Happens inside green leaves containing chlorophyll.',
      },
    ],
    workedExamples: [
      {
        title: 'Observe a Kerala Garden Plant',
        pageRef: 'Activity 1.1',
        problem: 'Compare the root of a coconut tree and a balsam (kashithumba) plant.',
        steps: [
          'Pull out a small grass or notice coconut roots spreading outward like fibres.',
          'Observe how a mango or balsam plant has one thick main root growing deep down.',
          'Connect root shape to how firmly each plant anchors in Kerala monsoon soil.',
        ],
        answer: 'Coconut and grass have fibrous roots; mango and balsam have taproots.',
      },
    ],
  },
  {
    id: 'sci-2',
    subject: 'Science',
    chapterNumber: 2,
    title: 'Force, Work and Simple Machines',
    startPage: 13,
    endPage: 24,
    textbookTitle: 'Grade 5 Science Textbook',
    author: 'School Curriculum',
    publisher: 'The Oxford School, Trivandrum',
    visualMode: 'concept',
    summary:
      'Learn how pushes and pulls move objects, what scientists mean by work, and how everyday simple machines like levers, pulleys, and ramps make tasks easier.',
    malayalamSummary:
      'തള്ളലും വലിക്കലും വഴി വസ്തുക്കളെ ചലിപ്പിക്കുന്ന ബലം, പ്രവൃത്തി, ലഘുയന്ത്രങ്ങൾ എന്നിവയെക്കുറിച്ച് ലളിതമായ ഉദാഹരണങ്ങളിലൂടെ പഠിക്കാം.',
    learningObjectives: [
      'Define force as a push or pull that changes motion or shape.',
      'Understand when work is done in everyday situations.',
      'Name common simple machines used at home and school.',
      'Match real objects like a well pulley, knife, and ramp to their machine type.',
    ],
    keyDefinitions: [
      {
        term: 'Force',
        definitionEn: 'A push or pull applied to an object that can start, stop, or change its direction.',
        definitionMl: 'ഒരു വസ്തുവിന്റെ ചലനമോ ആകൃതിയോ മാറ്റാൻ കഴിയുന്ന തള്ളൽ അല്ലെങ്കിൽ വലി.',
      },
      {
        term: 'Pulley',
        definitionEn: 'A grooved wheel with a rope used to lift heavy objects easily, such as water from a Kerala well.',
        definitionMl: 'കിണറ്റിൽ നിന്ന് വെള്ളം കോരാനും ഭാരം ഉയർത്താനും ഉപയോഗിക്കുന്ന ചക്രവും കയറും ചേർന്ന ലഘുയന്ത്രം.',
      },
    ],
    formulas: [
      {
        label: 'When Is Work Done?',
        expression: 'Work = Force applied × Object moves in that direction',
        note: 'If a wall does not move when pushed, no scientific work is done.',
      },
    ],
    workedExamples: [
      {
        title: 'Machines in a Trivandrum Home',
        pageRef: 'Activity 2.1',
        problem: 'Identify the simple machine used in a pair of scissors and a staircase ramp.',
        steps: [
          'Check how scissors pivot at the middle screw while squeezing handles.',
          'Check how a sloping ramp helps roll a bicycle upward with less effort.',
        ],
        answer: 'Scissors are a lever (with wedge blades); a ramp is an inclined plane.',
      },
    ],
  },
  {
    id: 'mal-1',
    subject: 'Malayalam',
    chapterNumber: 1,
    title: 'മലയാള ഭാഷയും അക്ഷരമാലയും (Reading & Letters)',
    startPage: 1,
    endPage: 14,
    textbookTitle: 'Grade 5 Malayalam Textbook',
    author: 'School Curriculum',
    publisher: 'The Oxford School, Trivandrum',
    visualMode: 'concept',
    summary:
      'Build confident Malayalam reading and pronunciation with vowels (സ്വരങ്ങൾ), consonants (വ്യഞ്ജനങ്ങൾ), chillu letters (ചില്ലക്ഷരങ്ങൾ), and short everyday sentences.',
    malayalamSummary:
      'സ്വരങ്ങൾ, വ്യഞ്ജനങ്ങൾ, ചില്ലക്ഷരങ്ങൾ എന്നിവ ശരിയായ ഉച്ചാരണത്തോടെ പഠിക്കുകയും ചെറിയ മലയാള വാക്യങ്ങൾ വായിക്കാൻ ശീലിക്കുകയും ചെയ്യാം.',
    learningObjectives: [
      'Read and pronounce Malayalam vowels and consonants clearly.',
      'Identify the five common chillu letters (ൺ, ൻ, ർ, ൽ, ൾ).',
      'Form simple, meaningful Malayalam sentences from familiar words.',
      'Build confidence speaking polite Malayalam greetings.',
    ],
    keyDefinitions: [
      {
        term: 'സ്വരങ്ങൾ (Vowels)',
        definitionEn: 'Independent vowel sounds in Malayalam that can be pronounced on their own (അ, ആ, ഇ, ഈ...).',
        definitionMl: 'മറ്റക്ഷരങ്ങളുടെ സഹായമില്ലാതെ സ്വതന്ത്രമായി ഉച്ചരിക്കാൻ കഴിയുന്ന അക്ഷരങ്ങൾ.',
      },
      {
        term: 'ചില്ലക്ഷരങ്ങൾ (Chillu Letters)',
        definitionEn: 'Special consonant endings pronounced without a following vowel sound: ൺ, ൻ, ർ, ൽ, ൾ.',
        definitionMl: 'സ്വരസഹായമില്ലാതെ അവസാനിക്കുന്ന പ്രത്യേക അക്ഷരങ്ങൾ: ൺ, ൻ, ർ, ൽ, ൾ.',
      },
    ],
    formulas: [
      {
        label: 'Common Everyday Greeting',
        expression: 'നമസ്കാരം! എങ്ങനെയുണ്ട്? (Namaskaram! How are you?)',
        note: 'Practice saying this warmly to teachers and elders.',
      },
    ],
    workedExamples: [
      {
        title: 'Spot the Chillu Letter',
        pageRef: 'പാഠം 1.1',
        problem: 'Find the chillu letter in each word: അവൻ, കപ്പൽ, പാൽ.',
        steps: [
          'Say അവൻ slowly — it ends with the sound ൻ.',
          'Say കപ്പൽ slowly — it ends with the sound ൽ.',
          'Say പാൽ slowly — it ends with the sound ൽ.',
        ],
        answer: 'ൻ (അവൻ), ൽ (കപ്പൽ), ൽ (പാൽ).',
      },
    ],
  },
  {
    id: 'mal-2',
    subject: 'Malayalam',
    chapterNumber: 2,
    title: 'കേരളത്തിന്റെ പ്രകൃതിയും കഥകളും (Nature & Stories)',
    startPage: 15,
    endPage: 26,
    textbookTitle: 'Grade 5 Malayalam Textbook',
    author: 'School Curriculum',
    publisher: 'The Oxford School, Trivandrum',
    visualMode: 'concept',
    summary:
      'Enjoy simple Grade 5 Malayalam vocabulary and short story reading about Kerala backwaters, monsoon rain, coconut trees, and kindness toward nature.',
    malayalamSummary:
      'കേരളത്തിലെ കായലുകളും മഴയും തെങ്ങുകളും പ്രകൃതിസ്നേഹവും ഉൾക്കൊള്ളുന്ന ചെറിയ കഥകളിലൂടെ പുതിയ മലയാള പദങ്ങൾ പഠിക്കാം.',
    learningObjectives: [
      'Read a short paragraph about Kerala nature and answer simple questions.',
      'Learn useful Malayalam nouns for trees, rivers, rain, and birds.',
      'Write two short sentences describing a rainy day in Trivandrum.',
    ],
    keyDefinitions: [
      {
        term: 'കായൽ (Backwater)',
        definitionEn: 'Calm inland water bodies connected to the sea, famous across Kerala.',
        definitionMl: 'കടലുമായി ചേർന്നുനിൽക്കുന്ന കേരളത്തിലെ ശാന്തമായ ജലാശയങ്ങൾ.',
      },
      {
        term: 'മഴവില്ല് (Rainbow)',
        definitionEn: 'The seven-coloured arc seen in the sky when sunlight shines through rain.',
        definitionMl: 'മഴയും വെയിലും ഒന്നിക്കുമ്പോൾ ആകാശത്ത് കാണുന്ന ഏഴ് നിറങ്ങളുള്ള വില്ല്.',
      },
    ],
    formulas: [
      {
        label: 'Simple Sentence Pattern',
        expression: 'ആര്/എന്ത് + എന്ത് ചെയ്യുന്നു (Subject + Action)',
        note: 'Example: മയിൽ നൃത്തം ചെയ്യുന്നു (The peacock dances).',
      },
    ],
    workedExamples: [
      {
        title: 'Build a Short Sentence',
        pageRef: 'പാഠം 2.1',
        problem: 'Join the words മഴ, പെയ്യുന്നു to make a simple Malayalam sentence.',
        steps: [
          'Pick the noun: മഴ (rain).',
          'Add the action word: പെയ്യുന്നു (is falling).',
          'Read aloud smoothly: ഇന്ന് നല്ല മഴ പെയ്യുന്നു.',
        ],
        answer: 'ഇന്ന് നല്ല മഴ പെയ്യുന്നു. (It is raining nicely today.)',
      },
    ],
  },
];

