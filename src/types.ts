export type UserRole = 'super_admin' | 'admin' | 'parent' | 'user';

export interface AppUser {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'active' | 'suspended';
  preferredLanguage: string;
}

export interface StudentProfile {
  id: string;
  userId: string;
  fullName: string;
  school: string;
  grade: string;
  parentUserId: string | null;
  teacherUserId: string | null;
  streakDays: number;
  totalMinutes: number;
  currentLevel: number;
  onboardingComplete: boolean;
  monitoringEnabled: boolean;
  consentGranted: boolean;
  weakTopics: string[];
  strongTopics: string[];
}

export interface DefinitionItem {
  term: string;
  definitionEn: string;
  definitionMl: string;
}

export interface FormulaItem {
  label: string;
  expression: string;
  note?: string;
}

export interface WorkedExample {
  title: string;
  pageRef: string;
  problem: string;
  steps: string[];
  answer: string;
}

export interface TextbookChapter {
  id: string;
  subject: string;
  chapterNumber: number;
  title: string;
  startPage: number;
  endPage: number;
  textbookTitle: string;
  author: string;
  publisher: string;
  summary: string;
  malayalamSummary: string;
  learningObjectives: string[];
  keyDefinitions: DefinitionItem[];
  formulas: FormulaItem[];
  workedExamples: WorkedExample[];
  visualMode: string;
}

export interface LearningLesson {
  id: string;
  chapterId: string;
  lessonOrder: number;
  title: string;
  pageRef: string;
  stepIndex: number;
  objective: string;
  contentEn: string;
  contentMl: string;
  blackboardSteps: string[];
  realLifeContext: string;
  isAiSupplementary: boolean;
}

export interface StudentProgressRow {
  id: string;
  studentId: string;
  chapterId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  currentStep: number;
  completionPct: number;
  accuracyPct: number;
  correctCount: number;
  incorrectCount: number;
  timeSpentMinutes: number;
  adaptiveLevel: number;
  lastAccessedAt: string;
}

export interface QuizQuestion {
  id: string;
  chapterId: string;
  difficulty: number;
  questionType: string;
  prompt: string;
  options: string[];
  hint: string;
  pageRef: string;
  sourceType: 'textbook_aligned' | 'ai_supplementary';
}

export interface QuizResultRow {
  id: string;
  studentId: string;
  chapterId: string | null;
  assessmentType: string;
  totalQuestions: number;
  correctAnswers: number;
  scorePct: number;
  durationSeconds: number;
  weakConcepts: string[];
  detailedAnswers: Array<{
    questionId: string;
    prompt: string;
    selectedAnswer: string;
    correctAnswer: string;
    isCorrect: boolean;
    explanationEn: string;
    explanationMl?: string;
    pageRef?: string;
  }>;
  createdAt: string;
}

export interface HomeworkRow {
  id: string;
  studentId: string;
  chapterId: string;
  title: string;
  instructions: string;
  pageRef: string;
  dueDate: string;
  status: 'assigned' | 'completed' | 'reviewed';
  scorePct: number | null;
  createdAt: string;
}

export interface LearningHistoryRow {
  id: string;
  studentId: string;
  chapterId: string | null;
  activityType: string;
  summary: string;
  durationMinutes: number;
  createdAt: string;
}

export interface AchievementRow {
  id: string;
  studentId: string;
  code: string;
  title: string;
  description: string;
  unlockedAt: string;
}

export interface ScheduleBlock {
  label: string;
  minutes: number;
  purpose: string;
}

export interface EnabledModules {
  classroom3d: boolean;
  visualDemos: boolean;
  voiceTutor: boolean;
  malayalamAssist: boolean;
  assessments: boolean;
  parentPortal: boolean;
  monitoring: boolean;
}

export interface AiConfig {
  configKey: string;
  teacherName: string;
  avatarStyle: 'classic_teal' | 'warm_amber' | 'academic_slate';
  voiceName: string;
  personality: string;
  englishRatioPct: number;
  malayalamAssistEnabled: boolean;
  systemPromptAddon: string;
}

export interface AppSettings {
  settingKey: string;
  appName: string;
  schoolName: string;
  defaultLanguage: 'en' | 'ml';
  dailyScheduleJson: ScheduleBlock[];
  monitoringGlobalEnabled: boolean;
  notificationsEnabled: boolean;
  maintenanceMode: boolean;
  enabledModulesJson: EnabledModules;
}

export interface NotificationRow {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatMessageRow {
  id?: string;
  role: 'user' | 'assistant';
  messageEn: string;
  messageMl: string;
  blackboardSteps: string[];
  visualMode?: string;
  createdAt?: string;
}

export interface ArchivedChatRow {
  id: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  step: number;
  messageCount: number;
  preview: string;
  archivedAt: string;
  messages: ChatMessageRow[];
}

export type QuestionModeStatus =
  | 'waiting_permission'
  | 'acknowledging'
  | 'listening'
  | 'processing'
  | 'answering'
  | 'completed'
  | 'ready_to_resume';

export interface PausedLessonSnapshot {
  grade: string;
  subject: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  topic: string;
  lessonStep: number;
  learningObjective: string;
  currentExplanation: string;
  spokenChunks: string[];
  pausedChunkIndex: number;
  remainingSpeechText: string;
  blackboardLines: string[];
  unfinishedQuestion: string;
  progressPct: number;
}

export interface DoubtMeta {
  confusedConcept: string;
  teachingMethodUsed: string;
  offTopicRedirected: boolean;
  suggestedCheck: 'ask_if_understood' | 'ready_to_resume' | 'needs_another_example';
}

export interface LessonMasteryMeta {
  understood: boolean;
  readyForNextStep: boolean;
  feedbackNote: string;
}

export type ExamQuestionFormat = 'mcq' | 'short_answer' | 'descriptive' | 'application';

export interface ChapterExamQuestion {
  id: string;
  order: number;
  format: ExamQuestionFormat;
  conceptTag: string;
  maxMarks: number;
  prompt: string;
  options?: string[];
  hint?: string;
}

export interface ChapterExamEvaluation {
  questionId: string;
  order: number;
  format: ExamQuestionFormat;
  conceptTag: string;
  prompt: string;
  studentAnswer: string;
  expectedAnswer: string;
  marksAwarded: number;
  maxMarks: number;
  verdict: 'correct' | 'partial' | 'incorrect';
  feedback: string;
  mistakeExplanation: string;
  correctExplanation: string;
}

export interface ChapterExamResultSummary {
  sessionId: string;
  chapterId: string;
  mode: 'full' | 'retest';
  passingScorePct: number;
  totalMarks: number;
  maxMarks: number;
  scorePct: number;
  passed: boolean;
  strongAreas: string[];
  weakAreas: string[];
  revisionRecommendations: string[];
  evaluations: ChapterExamEvaluation[];
}

export interface DoubtAnalyticsSummary {
  questionsAsked: number;
  doubtsResolved: number;
  avgResolutionSeconds: number;
  repeatedConcepts: Array<{ concept: string; count: number }>;
  understoodConcepts: string[];
}

export interface TextbookUploadRow {
  id: string;
  title: string;
  subject?: string;
  materialType: string;
  chapterId: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  aiAnalysisJson: Record<string, unknown>;
  extractedPageRef: string;
  unreadablePages: string;
  createdAt: string;
}

export const LESSON_STEPS = [
  { step: 1, label: 'Class Opening' },
  { step: 2, label: 'Concept Lesson' },
  { step: 3, label: 'Examples & Analogy' },
  { step: 4, label: 'Worked Demo' },
  { step: 5, label: 'Interactive Q&A' },
  { step: 6, label: 'Doubt Clearing' },
  { step: 7, label: 'Check Round' },
  { step: 8, label: 'Revision' },
  { step: 9, label: 'Chapter Exam' },
  { step: 10, label: 'Mastery (80%+)' },
] as const;

export const GENERATED_IMAGES = {
  classroomBanner: '/src/assets/images/classroom_banner_1797791551945.jpg',
  teacherAvatar: '/src/assets/images/teacher_avatar_1797791552009.jpg',
  indianShop: '/src/assets/images/indian_shop_scene_1797791552879.jpg',
  textbookArt: '/src/assets/images/math_textbook_art_1797791553067.jpg',
} as const;
