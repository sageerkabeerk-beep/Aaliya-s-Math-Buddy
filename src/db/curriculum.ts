import type {
  DefinitionItem,
  FormulaItem,
  ScheduleBlock,
  WorkedExample,
} from './schema.ts';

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
    endPage: 24,
    visualMode: 'numbers',
    summary:
      'Build mastery over large numbers in Indian and International place value systems, expanded form, rounding, comparison, and Roman numerals. (Reference: Mathematics Made Easy – Class 5, pp. 5–24; illustrations below are AI-authored study aids until textbook PDF pages are uploaded.)',
    malayalamSummary:
      'വലിയ സംഖ്യകൾ, ഇന്ത്യൻ & ഇന്റർനാഷണൽ സ്ഥാനവിലകൾ (Place Value), വികസിത രൂപം (Expanded Form), സംഖ്യകളുടെ താരതമ്യം, റോമൻ സംഖ്യകൾ എന്നിവ ഇവിടെ പഠിക്കുന്നു.',
    learningObjectives: [
      'Read and write 7-digit and 8-digit numbers in Indian and International systems',
      'Identify place value and face value of any digit',
      'Compare, order, and round off large numbers',
      'Read and write basic Roman numerals accurately',
    ],
    keyDefinitions: [
      {
        term: 'Place Value',
        definitionEn: 'The value of a digit depending on its position in a number.',
        definitionMl: 'ഒരു സംഖ്യയിലെ അക്കത്തിന്റെ സ്ഥാനം അനുസരിച്ച് അതിന് ലഭിക്കുന്ന മൂല്യം.',
      },
      {
        term: 'Expanded Form',
        definitionEn: 'Writing a number as the sum of the place values of all its digits.',
        definitionMl: 'എല്ലാ അക്കങ്ങളുടെയും സ്ഥാനവിലകളുടെ തുകയായി സംഖ്യ എഴുതുന്നത്.',
      },
    ],
    formulas: [
      { label: 'Place Value', expression: 'Digit × Value of its place', note: 'e.g., 6 in Ten Thousands = 60,000' },
      { label: 'Indian Periods', expression: 'Crores | Lakhs | Thousands | Ones', note: 'Commas: 1,23,45,678' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Indian Place Value',
        pageRef: 'Aligned to Ch. 1 (pp. 5–24)',
        problem: 'Write 4,35,208 in expanded form.',
        steps: [
          '4 is in Lakhs place → 4,00,000',
          '3 is in Ten Thousands place → 30,000',
          '5 is in Thousands place → 5,000',
          '2 is in Hundreds place → 200',
          '0 is in Tens place → 0; 8 is in Ones place → 8',
        ],
        answer: '4,00,000 + 30,000 + 5,000 + 200 + 8',
      },
    ],
  },
  {
    chapterNumber: 2,
    title: 'Addition and Subtraction',
    startPage: 26,
    endPage: 33,
    visualMode: 'addition',
    summary:
      'Add and subtract large numbers with regrouping (carrying and borrowing), estimate sums and differences, and solve everyday word problems.',
    malayalamSummary:
      'വലിയ സംഖ്യകളുടെ കൂട്ടൽ (Addition) കടമെടുത്തുള്ള കുറയ്ക്കൽ (Subtraction with Borrowing), ദൈനംദിന കണക്കുകൾ എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Add 6-digit and 7-digit numbers accurately with regrouping',
      'Subtract large numbers across zeros using borrowing',
      'Verify subtraction answers using addition',
      'Solve multi-step daily life word problems in ₹ and distances',
    ],
    keyDefinitions: [
      {
        term: 'Sum & Difference',
        definitionEn: 'Sum is the result of addition; Difference is the result of subtraction.',
        definitionMl: 'കൂട്ടുന്നതിന്റെ ഉത്തരം Sum; കുറയ്ക്കുന്നതിന്റെ ഉത്തരം Difference.',
      },
    ],
    formulas: [
      { label: 'Subtraction Check', expression: 'Difference + Subtrahend = Minuend' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Combining Amounts',
        pageRef: 'Aligned to Ch. 2 (pp. 26–33)',
        problem: 'A school library in Trivandrum had 14,560 books and received 3,875 new books. How many books are there now?',
        steps: [
          'Ones: 0 + 5 = 5',
          'Tens: 6 + 7 = 13 (write 3, carry 1)',
          'Hundreds: 5 + 8 + 1 = 14 (write 4, carry 1)',
          'Thousands: 4 + 3 + 1 = 8',
          'Ten Thousands: 1',
        ],
        answer: '18,435 books',
      },
    ],
  },
  {
    chapterNumber: 3,
    title: 'Multiplication and Division',
    startPage: 34,
    endPage: 46,
    visualMode: 'multiplication',
    summary:
      'Multiply large numbers using standard column method and distributive thinking, divide by 2-digit divisors, and apply the DMAS rule.',
    malayalamSummary:
      'വലിയ സംഖ്യകളെ ഗുണിക്കുക (Multiplication), തുല്യമായി ഭാഗിക്കുക (Division), DMAS നിയമം എന്നിവ ഇവിടെ പഠിക്കുന്നു.',
    learningObjectives: [
      'Multiply 4-digit numbers by 2-digit and 3-digit numbers',
      'Perform long division with 2-digit divisors and check remainder',
      'Solve equal-sharing word problems accurately',
    ],
    keyDefinitions: [
      {
        term: 'Dividend, Divisor, Quotient',
        definitionEn: 'Dividend is divided by Divisor to give Quotient and sometimes a Remainder.',
        definitionMl: 'ഭാഗിക്കപ്പെടുന്ന സംഖ്യ Dividend, ഭാഗിക്കുന്ന സംഖ്യ Divisor, ഉത്തരം Quotient, ബാക്കി Remainder.',
      },
    ],
    formulas: [
      { label: 'Division Check', expression: 'Dividend = (Divisor × Quotient) + Remainder' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Sharing Chocolates',
        pageRef: 'Aligned to Ch. 3 (pp. 34–46)',
        problem: '148 chocolates are shared equally among 12 friends. How many does each friend get and how many are left?',
        steps: [
          '12 × 12 = 144',
          '148 − 144 = 4 remaining',
          'Check: (12 × 12) + 4 = 148',
        ],
        answer: '12 chocolates each, 4 left over',
      },
    ],
  },
  {
    chapterNumber: 4,
    title: 'Factors and Multiples',
    startPage: 48,
    endPage: 61,
    visualMode: 'numbers',
    summary:
      'Explore divisibility rules (2, 3, 4, 5, 6, 9, 10), prime and composite numbers, prime factorisation, HCF, and LCM.',
    malayalamSummary:
      'ഘടകങ്ങൾ (Factors), ഗുണിതങ്ങൾ (Multiples), അഭാജ്യ സംഖ്യകൾ (Prime Numbers), HCF, LCM എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Use divisibility tests quickly without long division',
      'Distinguish prime and composite numbers',
      'Find HCF and LCM using prime factorisation',
    ],
    keyDefinitions: [
      {
        term: 'Prime Number',
        definitionEn: 'A number greater than 1 with exactly two factors: 1 and itself.',
        definitionMl: '1-ഉം ആ സംഖ്യയും മാത്രമേ ഘടകങ്ങളായി ഉള്ളൂ എങ്കിൽ അത് Prime Number ആണ്.',
      },
    ],
    formulas: [
      { label: 'Relationship', expression: 'HCF × LCM = Product of the two numbers' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Prime Factorisation',
        pageRef: 'Aligned to Ch. 4 (pp. 48–61)',
        problem: 'Find the HCF and LCM of 12 and 18.',
        steps: [
          '12 = 2 × 2 × 3',
          '18 = 2 × 3 × 3',
          'Common factors → HCF = 2 × 3 = 6',
          'LCM = 2 × 2 × 3 × 3 = 36',
        ],
        answer: 'HCF = 6, LCM = 36',
      },
    ],
  },
  {
    chapterNumber: 5,
    title: 'Fractions',
    startPage: 63,
    endPage: 80,
    visualMode: 'fractions',
    summary:
      'Understand parts of a whole, equivalent fractions, simplifying, comparing, adding, subtracting, multiplying, and dividing fractions.',
    malayalamSummary:
      'ഒരു മുഴുവൻ വസ്തുവിന്റെ തുല്യ ഭാഗങ്ങൾ ആണ് ഭിന്നസംഖ്യകൾ (Fractions). തുല്യ ഭിന്നസംഖ്യകൾ, കൂട്ടൽ, കുറയ്ക്കൽ എന്നിവ ഇവിടെ പഠിക്കുന്നു.',
    learningObjectives: [
      'Represent proper, improper, and mixed fractions visually',
      'Convert between improper fractions and mixed numbers',
      'Add and subtract like and unlike fractions using LCM',
      'Multiply and divide simple fractions in word problems',
    ],
    keyDefinitions: [
      {
        term: 'Fraction',
        definitionEn: 'A fraction represents equal parts of a whole.',
        definitionMl: 'ഒരു മുഴുവൻ വസ്തുവിന്റെ തുല്യ ഭാഗങ്ങളിൽ ഒന്നിനെയോ അതിലധികമോ സൂചിപ്പിക്കുന്നതാണ് Fraction.',
      },
      {
        term: 'Equivalent Fractions',
        definitionEn: 'Fractions that show the same amount using different numerators and denominators.',
        definitionMl: 'വ്യത്യസ്ത സംഖ്യകളാണെങ്കിലും ഒരേ മൂല്യം കാണിക്കുന്ന ഭിന്നസംഖ്യകൾ.',
      },
    ],
    formulas: [
      { label: 'Equivalent Fraction', expression: '(a × k) / (b × k) = a / b' },
      { label: 'Like Addition', expression: 'a/d + b/d = (a + b) / d' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Sharing a Pizza',
        pageRef: 'Aligned to Ch. 5 (pp. 63–80)',
        problem: 'Aaliya eats 2/8 of a pizza and her brother eats 3/8. How much pizza is left?',
        steps: [
          'Total eaten: 2/8 + 3/8 = 5/8',
          'Whole pizza = 8/8',
          'Pizza left: 8/8 − 5/8 = 3/8',
        ],
        answer: '3/8 of the pizza is left',
      },
    ],
  },
  {
    chapterNumber: 6,
    title: 'Decimal Numbers',
    startPage: 81,
    endPage: 99,
    visualMode: 'decimals',
    summary:
      'Explore tenths, hundredths, and thousandths on number lines and money scales, compare decimals, and perform decimal operations.',
    malayalamSummary:
      'ദശാംശ സംഖ്യകൾ (Decimals), പത്തിലൊന്ന് (Tenths), നൂറിലൊന്ന് (Hundredths), പണവും അളവുകളും ഉപയോഗിച്ചുള്ള കണക്കുകൾ.',
    learningObjectives: [
      'Read and write decimals up to thousandths',
      'Convert fractions to decimals and back',
      'Add, subtract, multiply, and divide decimal numbers accurately',
    ],
    keyDefinitions: [
      {
        term: 'Decimal Point',
        definitionEn: 'The dot that separates the whole number part from the fractional part.',
        definitionMl: 'പൂർണ്ണസംഖ്യയെയും ദശാംശ ഭാഗത്തെയും വേർതിരിക്കുന്ന ബിന്ദു.',
      },
    ],
    formulas: [
      { label: 'Place Values', expression: 'Tens | Ones . Tenths | Hundredths | Thousandths' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Decimal Addition',
        pageRef: 'Aligned to Ch. 6 (pp. 81–99)',
        problem: 'Add ₹124.50 and ₹38.75.',
        steps: [
          'Line up the decimal points vertically',
          'Paise: 0.50 + 0.75 = 1.25 (write .25, carry 1)',
          'Rupees: 124 + 38 + 1 = 163',
        ],
        answer: '₹163.25',
      },
    ],
  },
  {
    chapterNumber: 7,
    title: 'Money',
    startPage: 101,
    endPage: 109,
    visualMode: 'money',
    summary:
      'Work confidently with Indian Rupees (₹) and paise, prepare shopping bills, calculate change, and understand simple profit and loss.',
    malayalamSummary:
      'ഇന്ത്യൻ രൂപ (₹), പൈസ, ഷോപ്പിംഗ് ബില്ലുകൾ, ബാക്കി തുക കണക്കാക്കൽ, ലാഭവും നഷ്ടവും (Profit & Loss) എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Convert between rupees and paise cleanly',
      'Calculate shopping bills and correct change in INR (₹)',
      'Identify profit or loss from cost price and selling price',
    ],
    keyDefinitions: [
      {
        term: 'Profit & Loss',
        definitionEn: 'Profit happens when Selling Price > Cost Price. Loss happens when Cost Price > Selling Price.',
        definitionMl: 'വിറ്റ വില വാങ്ങിയ വിലയേക്കാൾ കൂടുതലെങ്കിൽ ലാഭം; കുറവെങ്കിൽ നഷ്ടം.',
      },
    ],
    formulas: [
      { label: 'Conversion', expression: '₹1 = 100 paise' },
      { label: 'Profit', expression: 'Profit = SP − CP' },
      { label: 'Loss', expression: 'Loss = CP − SP' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Kerala Grocery Shop',
        pageRef: 'Aligned to Ch. 7 (pp. 101–109)',
        problem: 'Aaliya buys 2 kg mangoes at ₹120/kg and 1 dozen bananas at ₹65. If she gives ₹500, what change does she get?',
        steps: [
          'Mangoes: 2 × ₹120 = ₹240',
          'Total bill: ₹240 + ₹65 = ₹305',
          'Change: ₹500 − ₹305 = ₹195',
        ],
        answer: '₹195',
      },
    ],
  },
  {
    chapterNumber: 8,
    title: 'Percentage',
    startPage: 110,
    endPage: 117,
    visualMode: 'percentage',
    summary:
      'Understand "per hundred" using 100-square grids, convert between fractions, decimals, and percentages, and find percentage of a quantity.',
    malayalamSummary:
      'ശതമാനം (Percentage) എന്നാൽ നൂറിൽ എത്ര എന്നാണ് അർത്ഥം. 100-കള്ളി ഗ്രിഡ് ഉപയോഗിച്ച് എളുപ്പത്തിൽ മനസ്സിലാക്കാം.',
    learningObjectives: [
      'Interpret percentages visually on a 100-square grid',
      'Convert fractions and decimals to percentages',
      'Calculate simple percentages of marks and prices',
    ],
    keyDefinitions: [
      {
        term: 'Per Cent (%)',
        definitionEn: 'Per cent literally means out of 100.',
        definitionMl: 'നൂറിൽ ഉള്ള ഭാഗത്തെയാണ് ശതമാനം (Percentage) എന്ന് പറയുന്നത്.',
      },
    ],
    formulas: [
      { label: 'Fraction to %', expression: 'Fraction × 100%' },
      { label: 'Percentage of N', expression: '(p / 100) × N' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Test Percentage',
        pageRef: 'Aligned to Ch. 8 (pp. 110–117)',
        problem: 'If 35 out of 100 grid squares are shaded, what fraction, decimal, and percentage is shaded?',
        steps: ['Fraction: 35/100 = 7/20', 'Decimal: 0.35', 'Percentage: 35%'],
        answer: '7/20, 0.35, and 35%',
      },
    ],
  },
  {
    chapterNumber: 9,
    title: 'Measurement',
    startPage: 119,
    endPage: 130,
    visualMode: 'measurement',
    summary:
      'Convert and calculate using metric units of length (mm, cm, m, km), mass (g, kg), and capacity (mL, L) with everyday Indian contexts.',
    malayalamSummary:
      'നീളം (Length), ഭാരം (Mass), അളവ് / ശേഷി (Capacity) എന്നിവയുടെ മെട്രിക് യൂണിറ്റുകളും മാറ്റങ്ങളും ഇവിടെ പഠിക്കുന്നു.',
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
      { label: 'Length', expression: '1 km = 1000 m, 1 m = 100 cm, 1 cm = 10 mm' },
      { label: 'Mass & Capacity', expression: '1 kg = 1000 g | 1 L = 1000 mL' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Measuring Juice',
        pageRef: 'Aligned to Ch. 9 (pp. 119–130)',
        problem: 'A jug holds 2 L 250 mL of lime juice. If 750 mL is served, how much remains?',
        steps: ['Convert: 2 L 250 mL = 2250 mL', '2250 − 750 = 1500 mL', 'Convert back: 1 L 500 mL'],
        answer: '1 L 500 mL (1.5 L)',
      },
    ],
  },
  {
    chapterNumber: 10,
    title: 'Time and Temperature',
    startPage: 131,
    endPage: 145,
    visualMode: 'time',
    summary:
      'Read 12-hour and 24-hour clocks, find elapsed time, read calendars, and understand Celsius (°C) and Fahrenheit (°F) thermometers.',
    malayalamSummary:
      'സമയം (12 & 24 മണിക്കൂർ ക്ലോക്ക്), കലണ്ടർ, താപനില (°C & °F തെർമോമീറ്റർ) എന്നിവ പഠിക്കുന്നു.',
    learningObjectives: [
      'Convert between 12-hour (AM/PM) and 24-hour clock times',
      'Calculate duration between start and end times',
      'Read Celsius thermometer temperatures and weather examples',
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
      { label: 'Freezing / Boiling', expression: 'Water: 0°C (32°F) to 100°C (212°F)' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Study Duration',
        pageRef: 'Aligned to Ch. 10 (pp. 131–145)',
        problem: 'Aaliya starts maths at 4:45 PM and finishes at 5:30 PM. How long did she study?',
        steps: ['4:45 PM to 5:00 PM = 15 minutes', '5:00 PM to 5:30 PM = 30 minutes', 'Total = 15 + 30 = 45 minutes'],
        answer: '45 minutes',
      },
    ],
  },
  {
    chapterNumber: 11,
    title: 'Geometry',
    startPage: 147,
    endPage: 167,
    visualMode: 'geometry',
    summary:
      'Explore points, lines, rays, angles (acute, right, obtuse, straight), triangles, quadrilaterals, circles, and rotating 3D solids.',
    malayalamSummary:
      'ബിന്ദു, രേഖ, കോണുകൾ (Angles), ത്രികോണങ്ങൾ, വൃത്തം, ത്രിമാന രൂപങ്ങൾ (3D Shapes) എന്നിവ ഇവിടെ പഠിക്കുന്നു.',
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
        title: 'AI Study Aid: Circle Radius & Diameter',
        pageRef: 'Aligned to Ch. 11 (pp. 147–167)',
        problem: 'If a bangle has radius 3.5 cm, what is its diameter?',
        steps: ['Diameter = 2 × Radius', '2 × 3.5 cm = 7 cm'],
        answer: '7 cm',
      },
    ],
  },
  {
    chapterNumber: 12,
    title: 'Perimeter, Area and Volume',
    startPage: 168,
    endPage: 180,
    visualMode: 'area_volume',
    summary:
      'Calculate boundary length (perimeter), surface covering (area), and 3D space inside (volume) using gardens, floor tiles, and boxes.',
    malayalamSummary:
      'ചുറ്റളവ് (Perimeter), വിസ്തീർണ്ണം (Area), വ്യാപ്തം (Volume) എന്നിവ പൂന്തോട്ടവും ടൈലുകളും ബോക്സുകളും ഉപയോഗിച്ച് പഠിക്കാം.',
    learningObjectives: [
      'Calculate perimeter of squares, rectangles, and polygons',
      'Find area of squares and rectangles in square units',
      'Find volume of cubes and cuboids in cubic units',
    ],
    keyDefinitions: [
      {
        term: 'Perimeter vs Area vs Volume',
        definitionEn: 'Perimeter is the boundary around a shape, Area is the flat space inside, and Volume is the 3D space inside a solid.',
        definitionMl: 'Perimeter എന്നാൽ ചുറ്റളവ്, Area എന്നാൽ ഉള്ളിലെ പരപ്പളവ്, Volume എന്നാൽ ഉള്ളിലെ 3D സ്ഥലം.',
      },
    ],
    formulas: [
      { label: 'Rectangle Perimeter', expression: 'P = 2 × (length + breadth)' },
      { label: 'Rectangle Area', expression: 'A = length × breadth' },
      { label: 'Cuboid Volume', expression: 'V = l × b × h' },
    ],
    workedExamples: [
      {
        title: 'AI Study Aid: Fencing a Garden',
        pageRef: 'Aligned to Ch. 12 (pp. 168–180)',
        problem: 'A rectangular garden is 8 m long and 5 m wide. Find its perimeter and area.',
        steps: ['Perimeter = 2 × (8 + 5) = 2 × 13 = 26 m', 'Area = 8 × 5 = 40 sq m'],
        answer: 'Perimeter = 26 m, Area = 40 sq m',
      },
    ],
  },
  {
    chapterNumber: 13,
    title: 'Symmetry and Patterns',
    startPage: 182,
    endPage: 193,
    visualMode: 'symmetry',
    summary:
      'Discover lines of symmetry, mirror reflections, tiling patterns, rotational turns, and growing number sequences.',
    malayalamSummary:
      'സമമിതി (Symmetry), കണ്ണാടി പ്രതിഫലനം (Reflection), പാറ്റേണുകൾ, സംഖ്യാ ക്രമങ്ങൾ എന്നിവ പഠിക്കുന്നു.',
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
        title: 'AI Study Aid: Number Pattern',
        pageRef: 'Aligned to Ch. 13 (pp. 182–193)',
        problem: 'Find the next two terms in: 3, 6, 12, 24, __, __',
        steps: ['Rule: multiply each term by 2', '24 × 2 = 48', '48 × 2 = 96'],
        answer: '48, 96',
      },
    ],
  },
  {
    chapterNumber: 14,
    title: 'Data Handling',
    startPage: 195,
    endPage: 207,
    visualMode: 'data',
    summary:
      'Collect, organise, and read tally marks, pictographs, bar graphs, and circle (pie) charts using relatable classroom and weather data.',
    malayalamSummary:
      'ടാലി മാർക്ക്, ചിത്രഗ്രാഫ് (Pictograph), ബാർ ഗ്രാഫ്, വൃത്തഗ്രാഫ് എന്നിവ വായിക്കാനും ഉണ്ടാക്കാനും പഠിക്കുന്നു.',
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
        title: 'AI Study Aid: Fruit Survey Bar Graph',
        pageRef: 'Aligned to Ch. 14 (pp. 195–207)',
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
}

export const SUPPLEMENTARY_QUESTIONS_SEED: QuestionSeed[] = [
  {
    chapterNumber: 1,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is the place value of 7 in the number 5,72,340?',
    options: ['700', '7,000', '70,000', '7,00,000'],
    correctAnswer: '70,000',
    hint: 'Count the digits to the right of 7 (2, 3, 4, 0) — four zeros!',
    explanationEn: '7 sits in the Ten Thousands place, so its place value is 7 × 10,000 = 70,000.',
    explanationMl: '7 Ten Thousands സ്ഥാനത്തായതിനാൽ മൂല്യം 70,000 ആണ്.',
    pageRef: 'AI Supplementary · Aligned to Ch. 1 (pp. 5–24)',
  },
  {
    chapterNumber: 1,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Which number is greater: 6,48,210 or 6,84,012?',
    options: ['6,48,210', '6,84,012', 'Both are equal', 'Cannot compare'],
    correctAnswer: '6,84,012',
    hint: 'Compare from left to right. Both have 6 in Lakhs; check Ten Thousands next.',
    explanationEn: 'In the Ten Thousands place, 8 > 4, so 6,84,012 is greater.',
    explanationMl: 'ലക്ഷം സ്ഥാനത്ത് രണ്ടും 6 ആണ്. അടുത്ത സ്ഥാനത്ത് 8 > 4 ആയതിനാൽ 6,84,012 വലുതാണ്.',
    pageRef: 'AI Supplementary · Aligned to Ch. 1 (pp. 5–24)',
  },
  {
    chapterNumber: 2,
    difficulty: 1,
    questionType: 'mental_math',
    prompt: 'Mental Math: 4,250 + 1,750 = ?',
    options: ['5,000', '5,900', '6,000', '6,100'],
    correctAnswer: '6,000',
    hint: 'Add 250 + 750 first to make a clean 1,000.',
    explanationEn: '4,000 + 1,000 = 5,000 and 250 + 750 = 1,000. Total is 6,000.',
    explanationMl: '250 + 750 = 1,000. അപ്പോൾ 4,000 + 1,000 + 1,000 = 6,000.',
    pageRef: 'AI Supplementary · Aligned to Ch. 2 (pp. 26–33)',
  },
  {
    chapterNumber: 3,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'If 96 mangoes are packed equally into 8 baskets, how many mangoes go in each basket?',
    options: ['11', '12', '13', '14'],
    correctAnswer: '12',
    hint: 'Divide 96 by 8. Think: 8 × 10 = 80, and 16 left.',
    explanationEn: '80 ÷ 8 = 10 and 16 ÷ 8 = 2, so 96 ÷ 8 = 12 mangoes per basket.',
    explanationMl: '96 ÷ 8 = 12. ഓരോ കുട്ടയിലും 12 മാങ്ങ വീതം.',
    pageRef: 'AI Supplementary · Aligned to Ch. 3 (pp. 34–46)',
  },
  {
    chapterNumber: 4,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'Which of the following is a prime number?',
    options: ['21', '27', '29', '33'],
    correctAnswer: '29',
    hint: 'Check if any number besides 1 and itself divides each choice cleanly.',
    explanationEn: '21 = 3×7, 27 = 3×9, 33 = 3×11. Only 29 has exactly two factors: 1 and 29.',
    explanationMl: '29-ന് 1-ഉം 29-ഉം മാത്രമേ ഘടകങ്ങളുള്ളൂ; അതിനാൽ അത് Prime Number ആണ്.',
    pageRef: 'AI Supplementary · Aligned to Ch. 4 (pp. 48–61)',
  },
  {
    chapterNumber: 5,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'Which fraction is equivalent to 1/2?',
    options: ['2/5', '3/6', '3/5', '4/6'],
    correctAnswer: '3/6',
    hint: 'Multiply numerator and denominator of 1/2 by the same number.',
    explanationEn: '(1 × 3) / (2 × 3) = 3/6, which shows the exact same half of a whole.',
    explanationMl: '1/2-നെ മുകളിലും താഴെയും 3 കൊണ്ട് ഗുണിച്ചാൽ 3/6 ലഭിക്കും.',
    pageRef: 'AI Supplementary · Aligned to Ch. 5 (pp. 63–80)',
  },
  {
    chapterNumber: 5,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'Aaliya drank 1/4 of a juice bottle in the morning and 2/4 in the evening. How much is left?',
    options: ['1/4', '2/4', '3/4', '1'],
    correctAnswer: '1/4',
    hint: 'First add 1/4 + 2/4, then subtract from 4/4.',
    explanationEn: '1/4 + 2/4 = 3/4 drunk. Whole bottle is 4/4, so 4/4 − 3/4 = 1/4 left.',
    explanationMl: 'ആകെ കുടിച്ചത് 3/4. ബാക്കി 4/4 − 3/4 = 1/4.',
    pageRef: 'AI Supplementary · Aligned to Ch. 5 (pp. 63–80)',
  },
  {
    chapterNumber: 6,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'Write 3/10 as a decimal number.',
    options: ['0.03', '0.3', '3.0', '3.1'],
    correctAnswer: '0.3',
    hint: 'Dividing by 10 moves the digit into the first place after the decimal point (tenths).',
    explanationEn: '3 tenths is written as 0.3.',
    explanationMl: 'പത്തിലൊന്ന് സ്ഥാനത്ത് 3 എഴുതിയാൽ 0.3.',
    pageRef: 'AI Supplementary · Aligned to Ch. 6 (pp. 81–99)',
  },
  {
    chapterNumber: 7,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'You buy a notebook for ₹45.50 and a pen for ₹14.50. If you pay ₹100, what change will you get?',
    options: ['₹30', '₹40', '₹45', '₹50'],
    correctAnswer: '₹40',
    hint: 'Add 45.50 + 14.50 first (notice the two 0.50 make ₹1!).',
    explanationEn: '₹45.50 + ₹14.50 = ₹60.00. Change = ₹100 − ₹60 = ₹40.',
    explanationMl: 'ആകെ തുക ₹60. ബാക്കി ₹100 − ₹60 = ₹40.',
    pageRef: 'AI Supplementary · Aligned to Ch. 7 (pp. 101–109)',
  },
  {
    chapterNumber: 8,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 50% of 80?',
    options: ['20', '30', '40', '50'],
    correctAnswer: '40',
    hint: '50% means exactly half.',
    explanationEn: '50% = 50/100 = 1/2. Half of 80 is 40.',
    explanationMl: '50% എന്നാൽ പകുതിയാണ്. 80-ന്റെ പകുതി 40.',
    pageRef: 'AI Supplementary · Aligned to Ch. 8 (pp. 110–117)',
  },
  {
    chapterNumber: 9,
    difficulty: 2,
    questionType: 'mcq',
    prompt: 'How many metres are in 3.5 km?',
    options: ['350 m', '3,050 m', '3,500 m', '35,000 m'],
    correctAnswer: '3,500 m',
    hint: 'Remember: 1 km = 1,000 m.',
    explanationEn: '3.5 × 1,000 = 3,500 m.',
    explanationMl: '1 km = 1,000 m. അതിനാൽ 3.5 km = 3,500 m.',
    pageRef: 'AI Supplementary · Aligned to Ch. 9 (pp. 119–130)',
  },
  {
    chapterNumber: 10,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'What is 3:15 PM on a 24-hour clock?',
    options: ['03:15', '13:15', '15:15', '17:15'],
    correctAnswer: '15:15',
    hint: 'For PM hours after 12:59, add 12 to the hour.',
    explanationEn: '3 + 12 = 15, so 3:15 PM is 15:15.',
    explanationMl: 'PM സമയത്ത് 12 കൂട്ടുക: 3 + 12 = 15:15.',
    pageRef: 'AI Supplementary · Aligned to Ch. 10 (pp. 131–145)',
  },
  {
    chapterNumber: 11,
    difficulty: 1,
    questionType: 'mcq',
    prompt: 'An angle measuring 125° is called an:',
    options: ['Acute angle', 'Right angle', 'Obtuse angle', 'Straight angle'],
    correctAnswer: 'Obtuse angle',
    hint: 'Compare 125° with 90° and 180°.',
    explanationEn: 'Because 125° is greater than 90° and less than 180°, it is an obtuse angle.',
    explanationMl: '90°-യിൽ കൂടുതലും 180°-യിൽ കുറവും ഉള്ള കോൺ Obtuse Angle ആണ്.',
    pageRef: 'AI Supplementary · Aligned to Ch. 11 (pp. 147–167)',
  },
  {
    chapterNumber: 12,
    difficulty: 2,
    questionType: 'word_problem',
    prompt: 'A square tile has side 9 cm. What is its area?',
    options: ['18 sq cm', '36 sq cm', '81 sq cm', '72 sq cm'],
    correctAnswer: '81 sq cm',
    hint: 'Area of a square = side × side (not 4 × side!).',
    explanationEn: 'Area = 9 cm × 9 cm = 81 sq cm. (36 cm is the perimeter.)',
    explanationMl: 'സമചതുരത്തിന്റെ വിസ്തീർണ്ണം = വശം × വശം = 9 × 9 = 81 sq cm.',
    pageRef: 'AI Supplementary · Aligned to Ch. 12 (pp. 168–180)',
  },
  {
    chapterNumber: 13,
    difficulty: 1,
    questionType: 'mental_math',
    prompt: 'Complete the pattern: 5, 11, 17, 23, __',
    options: ['27', '28', '29', '30'],
    correctAnswer: '29',
    hint: 'Find how much is added to jump from 5 to 11, and 11 to 17.',
    explanationEn: 'Each term increases by +6, so 23 + 6 = 29.',
    explanationMl: 'ഓരോ സംഖ്യയിലും 6 കൂട്ടുന്നു. 23 + 6 = 29.',
    pageRef: 'AI Supplementary · Aligned to Ch. 13 (pp. 182–193)',
  },
  {
    chapterNumber: 14,
    difficulty: 1,
    questionType: 'word_problem',
    prompt: 'In a pictograph, 1 book icon = 5 books. If Aaliya read 4 book icons, how many books did she read?',
    options: ['9', '16', '20', '25'],
    correctAnswer: '20',
    hint: 'Multiply the number of icons by the key value.',
    explanationEn: '4 × 5 = 20 books.',
    explanationMl: '4 × 5 = 20 പുസ്തകങ്ങൾ.',
    pageRef: 'AI Supplementary · Aligned to Ch. 14 (pp. 195–207)',
  },
];
