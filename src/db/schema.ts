import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export type UserRole = 'super_admin' | 'admin' | 'parent' | 'user';
export type AccountStatus = 'active' | 'suspended';

export interface WorkedExample {
  title: string;
  pageRef: string;
  problem: string;
  steps: string[];
  answer: string;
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

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull().default('Learner'),
    role: text('role').$type<UserRole>().notNull().default('user'),
    status: text('status').$type<AccountStatus>().notNull().default('active'),
    preferredLanguage: text('preferred_language').notNull().default('en'),
    lastLoginAt: timestamp('last_login_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_role').on(table.role)],
);

export const studentProfiles = pgTable(
  'student_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    fullName: text('full_name').notNull().default('Aaliya'),
    school: text('school').notNull().default('The Oxford School, Trivandrum, Kerala'),
    grade: text('grade').notNull().default('Grade 5'),
    parentUserId: integer('parent_user_id').references(() => users.id, { onDelete: 'set null' }),
    teacherUserId: integer('teacher_user_id').references(() => users.id, { onDelete: 'set null' }),
    streakDays: integer('streak_days').notNull().default(1),
    totalMinutes: integer('total_minutes').notNull().default(0),
    currentLevel: integer('current_level').notNull().default(1),
    onboardingComplete: boolean('onboarding_complete').notNull().default(false),
    monitoringEnabled: boolean('monitoring_enabled').notNull().default(true),
    consentGranted: boolean('consent_granted').notNull().default(false),
    weakTopics: jsonb('weak_topics').$type<string[]>().notNull().default([]),
    strongTopics: jsonb('strong_topics').$type<string[]>().notNull().default([]),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_student_profiles_parent').on(table.parentUserId)],
);

export const textbookChapters = pgTable('textbook_chapters', {
  id: serial('id').primaryKey(),
  chapterNumber: integer('chapter_number').notNull().unique(),
  title: text('title').notNull(),
  startPage: integer('start_page').notNull(),
  endPage: integer('end_page').notNull(),
  textbookTitle: text('textbook_title').notNull().default('Mathematics Made Easy – Class 5'),
  author: text('author').notNull().default('Renu Punhani'),
  publisher: text('publisher').notNull().default('Creative Kids Edu Solutions Pvt. Ltd.'),
  summary: text('summary').notNull(),
  learningObjectives: jsonb('learning_objectives').$type<string[]>().notNull().default([]),
  keyDefinitions: jsonb('key_definitions').$type<DefinitionItem[]>().notNull().default([]),
  formulas: jsonb('formulas').$type<FormulaItem[]>().notNull().default([]),
  workedExamples: jsonb('worked_examples').$type<WorkedExample[]>().notNull().default([]),
  visualMode: text('visual_mode').notNull().default('numbers'),
  malayalamSummary: text('malayalam_summary').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const textbookUploads = pgTable('textbook_uploads', {
  id: serial('id').primaryKey(),
  uploadedByUserId: integer('uploaded_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  materialType: text('material_type').notNull().default('textbook'),
  chapterId: integer('chapter_id').references(() => textbookChapters.id, { onDelete: 'set null' }),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  storagePath: text('storage_path').notNull(),
  aiAnalysisJson: jsonb('ai_analysis_json').$type<Record<string, unknown>>().notNull().default({}),
  extractedPageRef: text('extracted_page_ref').notNull().default(''),
  unreadablePages: text('unreadable_pages').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const learningLessons = pgTable(
  'learning_lessons',
  {
    id: serial('id').primaryKey(),
    chapterId: integer('chapter_id')
      .references(() => textbookChapters.id, { onDelete: 'cascade' })
      .notNull(),
    lessonOrder: integer('lesson_order').notNull(),
    title: text('title').notNull(),
    pageRef: text('page_ref').notNull(),
    stepIndex: integer('step_index').notNull().default(1),
    objective: text('objective').notNull(),
    contentEn: text('content_en').notNull(),
    contentMl: text('content_ml').notNull().default(''),
    blackboardSteps: jsonb('blackboard_steps').$type<string[]>().notNull().default([]),
    realLifeContext: text('real_life_context').notNull().default(''),
    isAiSupplementary: boolean('is_ai_supplementary').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_chapter_lesson_order').on(table.chapterId, table.lessonOrder)],
);

export const studentProgress = pgTable(
  'student_progress',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    chapterId: integer('chapter_id')
      .references(() => textbookChapters.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('not_started'),
    currentStep: integer('current_step').notNull().default(1),
    completionPct: integer('completion_pct').notNull().default(0),
    accuracyPct: integer('accuracy_pct').notNull().default(0),
    correctCount: integer('correct_count').notNull().default(0),
    incorrectCount: integer('incorrect_count').notNull().default(0),
    timeSpentMinutes: integer('time_spent_minutes').notNull().default(0),
    adaptiveLevel: integer('adaptive_level').notNull().default(1),
    lastAccessedAt: timestamp('last_accessed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_student_chapter_progress').on(table.studentId, table.chapterId)],
);

export const quizQuestions = pgTable(
  'quiz_questions',
  {
    id: serial('id').primaryKey(),
    chapterId: integer('chapter_id')
      .references(() => textbookChapters.id, { onDelete: 'cascade' })
      .notNull(),
    difficulty: integer('difficulty').notNull().default(1),
    questionType: text('question_type').notNull().default('mcq'),
    prompt: text('prompt').notNull(),
    options: jsonb('options').$type<string[]>().notNull().default([]),
    correctAnswer: text('correct_answer').notNull(),
    hint: text('hint').notNull().default(''),
    explanationEn: text('explanation_en').notNull(),
    explanationMl: text('explanation_ml').notNull().default(''),
    pageRef: text('page_ref').notNull().default(''),
    sourceType: text('source_type').notNull().default('ai_supplementary'),
    createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_quiz_questions_chapter_diff').on(table.chapterId, table.difficulty)],
);

export const quizResults = pgTable(
  'quiz_results',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    chapterId: integer('chapter_id').references(() => textbookChapters.id, { onDelete: 'set null' }),
    assessmentType: text('assessment_type').notNull().default('chapter'),
    totalQuestions: integer('total_questions').notNull(),
    correctAnswers: integer('correct_answers').notNull(),
    scorePct: integer('score_pct').notNull(),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    weakConcepts: jsonb('weak_concepts').$type<string[]>().notNull().default([]),
    detailedAnswers: jsonb('detailed_answers').$type<Array<Record<string, unknown>>>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_quiz_results_student').on(table.studentId)],
);

export const homework = pgTable(
  'homework',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    chapterId: integer('chapter_id')
      .references(() => textbookChapters.id, { onDelete: 'cascade' })
      .notNull(),
    assignedByUserId: integer('assigned_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    instructions: text('instructions').notNull(),
    pageRef: text('page_ref').notNull().default(''),
    dueDate: text('due_date').notNull(),
    status: text('status').notNull().default('assigned'),
    scorePct: integer('score_pct'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_homework_student').on(table.studentId)],
);

export const learningHistory = pgTable(
  'learning_history',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    chapterId: integer('chapter_id').references(() => textbookChapters.id, { onDelete: 'set null' }),
    activityType: text('activity_type').notNull(),
    summary: text('summary').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_learning_history_student_date').on(table.studentId, table.createdAt)],
);

export const achievements = pgTable(
  'achievements',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_student_achievement_code').on(table.studentId, table.code)],
);

export const aiConfigurations = pgTable('ai_configurations', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique(),
  teacherName: text('teacher_name').notNull().default('Meera Teacher'),
  avatarStyle: text('avatar_style').notNull().default('classic_teal'),
  voiceName: text('voice_name').notNull().default('en-IN'),
  personality: text('personality').notNull().default('Warm, patient, encouraging primary-school mathematics teacher who celebrates effort and teaches step by step.'),
  englishRatioPct: integer('english_ratio_pct').notNull().default(92),
  malayalamAssistEnabled: boolean('malayalam_assist_enabled').notNull().default(true),
  systemPromptAddon: text('system_prompt_addon').notNull().default(''),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applicationSettings = pgTable('application_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  appName: text('app_name').notNull().default("Aaliya's Math Buddy"),
  schoolName: text('school_name').notNull().default('The Oxford School, Trivandrum, Kerala'),
  defaultLanguage: text('default_language').notNull().default('en'),
  dailyScheduleJson: jsonb('daily_schedule_json').$type<ScheduleBlock[]>().notNull().default([]),
  monitoringGlobalEnabled: boolean('monitoring_global_enabled').notNull().default(true),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
  enabledModulesJson: jsonb('enabled_modules_json').$type<EnabledModules>().notNull().default({
    classroom3d: true,
    visualDemos: true,
    voiceTutor: true,
    malayalamAssist: true,
    assessments: true,
    parentPortal: true,
    monitoring: true,
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull().default(''),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_logs_created').on(table.createdAt)],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => studentProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    chapterId: integer('chapter_id').references(() => textbookChapters.id, { onDelete: 'set null' }),
    role: text('role').notNull(),
    messageEn: text('message_en').notNull(),
    messageMl: text('message_ml').notNull().default(''),
    blackboardSteps: jsonb('blackboard_steps').$type<string[]>().notNull().default([]),
    visualMode: text('visual_mode').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_chat_messages_student_chapter').on(table.studentId, table.chapterId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category').notNull().default('lesson'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user').on(table.userId)],
);
