import {
  Compression,
  Permission,
  Query,
  Role,
  TablesDBIndexType,
  type Storage,
  type TablesDB,
} from 'node-appwrite';

export interface AppwriteSchemaOptions {
  tablesDB: TablesDB;
  storage: Storage;
  databaseId: string;
  bucketId: string;
  verbose?: boolean;
}

type ColumnDef =
  | { kind: 'str'; key: string; size: number; required?: boolean }
  | { kind: 'int'; key: string; required?: boolean }
  | { kind: 'bool'; key: string; required?: boolean; def?: boolean };

interface TableDef {
  id: string;
  name: string;
  perms?: string[];
  columns: ColumnDef[];
}

const TABLE_SCHEMAS: TableDef[] = [
  {
    id: 'users',
    name: 'Users',
    columns: [
      { kind: 'str', key: 'uid', size: 128, required: true },
      { kind: 'str', key: 'email', size: 255, required: true },
      { kind: 'str', key: 'displayName', size: 120, required: true },
      { kind: 'str', key: 'role', size: 32, required: true },
      { kind: 'str', key: 'status', size: 24, required: true },
      { kind: 'str', key: 'preferredLanguage', size: 16 },
      { kind: 'str', key: 'lastLoginAt', size: 64 },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'student_profiles',
    name: 'StudentProfiles',
    columns: [
      { kind: 'str', key: 'userId', size: 128, required: true },
      { kind: 'str', key: 'fullName', size: 120, required: true },
      { kind: 'str', key: 'school', size: 200, required: true },
      { kind: 'str', key: 'grade', size: 40, required: true },
      { kind: 'str', key: 'parentUserId', size: 128 },
      { kind: 'str', key: 'teacherUserId', size: 128 },
      { kind: 'int', key: 'streakDays' },
      { kind: 'int', key: 'totalMinutes' },
      { kind: 'int', key: 'currentLevel' },
      { kind: 'bool', key: 'onboardingComplete', def: false },
      { kind: 'bool', key: 'monitoringEnabled', def: true },
      { kind: 'bool', key: 'consentGranted', def: false },
      { kind: 'str', key: 'weakTopics', size: 4000 },
      { kind: 'str', key: 'strongTopics', size: 4000 },
      { kind: 'str', key: 'updatedAt', size: 64 },
    ],
  },
  {
    id: 'textbook_chapters',
    name: 'TextbookChapters',
    perms: [Permission.read(Role.any())],
    columns: [
      { kind: 'str', key: 'subject', size: 64 },
      { kind: 'int', key: 'chapterNumber', required: true },
      { kind: 'str', key: 'title', size: 160, required: true },
      { kind: 'int', key: 'startPage', required: true },
      { kind: 'int', key: 'endPage', required: true },
      { kind: 'str', key: 'textbookTitle', size: 200 },
      { kind: 'str', key: 'author', size: 120 },
      { kind: 'str', key: 'publisher', size: 200 },
      { kind: 'str', key: 'summary', size: 4000, required: true },
      { kind: 'str', key: 'malayalamSummary', size: 4000 },
      { kind: 'str', key: 'visualMode', size: 40 },
      { kind: 'str', key: 'learningObjectives', size: 6000 },
      { kind: 'str', key: 'keyDefinitions', size: 8000 },
      { kind: 'str', key: 'formulas', size: 6000 },
      { kind: 'str', key: 'workedExamples', size: 10000 },
    ],
  },
  {
    id: 'textbook_uploads',
    name: 'TextbookUploads',
    columns: [
      { kind: 'str', key: 'uploadedByUserId', size: 128 },
      { kind: 'str', key: 'title', size: 200, required: true },
      { kind: 'str', key: 'subject', size: 64 },
      { kind: 'str', key: 'materialType', size: 40, required: true },
      { kind: 'str', key: 'chapterId', size: 128 },
      { kind: 'str', key: 'fileName', size: 255, required: true },
      { kind: 'str', key: 'mimeType', size: 100, required: true },
      { kind: 'int', key: 'fileSize', required: true },
      { kind: 'str', key: 'storageFileId', size: 128, required: true },
      { kind: 'str', key: 'aiAnalysisJson', size: 12000 },
      { kind: 'str', key: 'extractedPageRef', size: 120 },
      { kind: 'str', key: 'unreadablePages', size: 1000 },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'learning_lessons',
    name: 'LearningLessons',
    perms: [Permission.read(Role.any())],
    columns: [
      { kind: 'str', key: 'chapterId', size: 128, required: true },
      { kind: 'int', key: 'lessonOrder', required: true },
      { kind: 'str', key: 'title', size: 160, required: true },
      { kind: 'str', key: 'pageRef', size: 120 },
      { kind: 'int', key: 'stepIndex' },
      { kind: 'str', key: 'objective', size: 1000 },
      { kind: 'str', key: 'contentEn', size: 6000, required: true },
      { kind: 'str', key: 'contentMl', size: 4000 },
    ],
  },
  {
    id: 'student_progress',
    name: 'StudentProgress',
    columns: [
      { kind: 'str', key: 'studentId', size: 128, required: true },
      { kind: 'str', key: 'chapterId', size: 128, required: true },
      { kind: 'str', key: 'status', size: 32, required: true },
      { kind: 'int', key: 'currentStep' },
      { kind: 'int', key: 'completionPct' },
      { kind: 'int', key: 'accuracyPct' },
      { kind: 'int', key: 'correctCount' },
      { kind: 'int', key: 'incorrectCount' },
      { kind: 'int', key: 'timeSpentMinutes' },
      { kind: 'int', key: 'adaptiveLevel' },
      { kind: 'str', key: 'lastAccessedAt', size: 64 },
    ],
  },
  {
    id: 'quiz_questions',
    name: 'QuizQuestions',
    columns: [
      { kind: 'str', key: 'chapterId', size: 128, required: true },
      { kind: 'int', key: 'difficulty', required: true },
      { kind: 'str', key: 'questionType', size: 32, required: true },
      { kind: 'str', key: 'prompt', size: 2000, required: true },
      { kind: 'str', key: 'options', size: 4000, required: true },
      { kind: 'str', key: 'correctAnswer', size: 300, required: true },
      { kind: 'str', key: 'hint', size: 1000 },
      { kind: 'str', key: 'explanationEn', size: 2000, required: true },
      { kind: 'str', key: 'explanationMl', size: 2000 },
      { kind: 'str', key: 'pageRef', size: 200 },
      { kind: 'str', key: 'sourceType', size: 40, required: true },
      { kind: 'str', key: 'createdByUserId', size: 128 },
    ],
  },
  {
    id: 'quiz_results',
    name: 'QuizResults',
    columns: [
      { kind: 'str', key: 'studentId', size: 128, required: true },
      { kind: 'str', key: 'chapterId', size: 128 },
      { kind: 'str', key: 'assessmentType', size: 40, required: true },
      { kind: 'int', key: 'totalQuestions', required: true },
      { kind: 'int', key: 'correctAnswers', required: true },
      { kind: 'int', key: 'scorePct', required: true },
      { kind: 'int', key: 'durationSeconds' },
      { kind: 'str', key: 'weakConcepts', size: 4000 },
      { kind: 'str', key: 'detailedAnswers', size: 16000 },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'homework',
    name: 'Homework',
    columns: [
      { kind: 'str', key: 'studentId', size: 128, required: true },
      { kind: 'str', key: 'chapterId', size: 128, required: true },
      { kind: 'str', key: 'assignedByUserId', size: 128 },
      { kind: 'str', key: 'title', size: 200, required: true },
      { kind: 'str', key: 'instructions', size: 2000, required: true },
      { kind: 'str', key: 'pageRef', size: 120 },
      { kind: 'str', key: 'dueDate', size: 32, required: true },
      { kind: 'str', key: 'status', size: 32, required: true },
      { kind: 'int', key: 'scorePct' },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'learning_history',
    name: 'LearningHistory',
    columns: [
      { kind: 'str', key: 'studentId', size: 128, required: true },
      { kind: 'str', key: 'chapterId', size: 128 },
      { kind: 'str', key: 'activityType', size: 40, required: true },
      { kind: 'str', key: 'summary', size: 500, required: true },
      { kind: 'int', key: 'durationMinutes' },
      { kind: 'str', key: 'metadata', size: 2000 },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'achievements',
    name: 'Achievements',
    columns: [
      { kind: 'str', key: 'studentId', size: 128, required: true },
      { kind: 'str', key: 'code', size: 120, required: true },
      { kind: 'str', key: 'title', size: 160, required: true },
      { kind: 'str', key: 'description', size: 500, required: true },
      { kind: 'str', key: 'unlockedAt', size: 64 },
    ],
  },
  {
    id: 'ai_configurations',
    name: 'AIConfigurations',
    columns: [
      { kind: 'str', key: 'configKey', size: 64, required: true },
      { kind: 'str', key: 'teacherName', size: 80, required: true },
      { kind: 'str', key: 'avatarStyle', size: 40, required: true },
      { kind: 'str', key: 'voiceName', size: 40 },
      { kind: 'str', key: 'personality', size: 1000 },
      { kind: 'int', key: 'englishRatioPct' },
      { kind: 'bool', key: 'malayalamAssistEnabled', def: true },
      { kind: 'str', key: 'systemPromptAddon', size: 2000 },
      { kind: 'str', key: 'updatedByUserId', size: 128 },
      { kind: 'str', key: 'updatedAt', size: 64 },
    ],
  },
  {
    id: 'application_settings',
    name: 'ApplicationSettings',
    columns: [
      { kind: 'str', key: 'settingKey', size: 64, required: true },
      { kind: 'str', key: 'appName', size: 120, required: true },
      { kind: 'str', key: 'schoolName', size: 200, required: true },
      { kind: 'str', key: 'defaultLanguage', size: 16 },
      { kind: 'str', key: 'dailyScheduleJson', size: 6000 },
      { kind: 'bool', key: 'monitoringGlobalEnabled', def: true },
      { kind: 'bool', key: 'notificationsEnabled', def: true },
      { kind: 'bool', key: 'maintenanceMode', def: false },
      { kind: 'str', key: 'enabledModulesJson', size: 2000 },
      { kind: 'str', key: 'updatedAt', size: 64 },
    ],
  },
  {
    id: 'audit_logs',
    name: 'AuditLogs',
    columns: [
      { kind: 'str', key: 'actorUserId', size: 128 },
      { kind: 'str', key: 'actorEmail', size: 255 },
      { kind: 'str', key: 'action', size: 80, required: true },
      { kind: 'str', key: 'targetType', size: 80, required: true },
      { kind: 'str', key: 'targetId', size: 128 },
      { kind: 'str', key: 'details', size: 4000 },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'chat_messages',
    name: 'ChatMessages',
    columns: [
      { kind: 'str', key: 'studentId', size: 128, required: true },
      { kind: 'str', key: 'chapterId', size: 128, required: true },
      { kind: 'str', key: 'role', size: 24, required: true },
      { kind: 'str', key: 'messageEn', size: 6000, required: true },
      { kind: 'str', key: 'messageMl', size: 4000 },
      { kind: 'str', key: 'blackboardSteps', size: 4000 },
      { kind: 'str', key: 'visualMode', size: 40 },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
  {
    id: 'notifications',
    name: 'Notifications',
    columns: [
      { kind: 'str', key: 'userId', size: 128, required: true },
      { kind: 'str', key: 'title', size: 200, required: true },
      { kind: 'str', key: 'body', size: 1000, required: true },
      { kind: 'str', key: 'category', size: 40 },
      { kind: 'bool', key: 'isRead', def: false },
      { kind: 'str', key: 'createdAt', size: 64 },
    ],
  },
];

function getErrCode(err: unknown): number | undefined {
  return (err as { code?: number })?.code;
}

function getErrMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? '');
}

async function ignoreExists(
  label: string,
  fn: () => Promise<unknown>,
  verbose: boolean,
): Promise<boolean> {
  try {
    await fn();
    if (verbose) console.log(`Created ${label}`);
    return true;
  } catch (err) {
    if (getErrCode(err) === 409) {
      if (verbose) console.log(`Already exists: ${label}`);
      return false;
    }
    throw err;
  }
}

async function waitForTableColumns(
  tablesDB: TablesDB,
  databaseId: string,
  tableId: string,
  expectedKeys: string[],
  timeoutMs = 35_000,
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await tablesDB.listColumns({
      databaseId,
      tableId,
      queries: [Query.limit(100)],
    });
    const byKey = new Map<string, { status?: string; error?: string }>();
    for (const col of res.columns ?? []) {
      const c = col as { key?: string; status?: string; error?: string };
      if (c.key) byKey.set(c.key, c);
    }

    const failed: string[] = [];
    let allReady = true;
    for (const key of expectedKeys) {
      const info = byKey.get(key);
      if (!info) {
        allReady = false;
      } else if (info.status === 'failed') {
        failed.push(`${key} (${info.error || 'failed'})`);
      } else if (info.status !== 'available') {
        allReady = false;
      }
    }

    if (failed.length > 0) {
      throw new Error(
        `Appwrite table "${tableId}" has failed column(s): ${failed.join(', ')}`,
      );
    }
    if (allReady) return;
    await new Promise((r) => setTimeout(r, 800));
  }
  console.warn(`[Appwrite] Timed out waiting for all columns on table "${tableId}"`);
}

export async function provisionAppwriteSchema({
  tablesDB,
  storage,
  databaseId,
  bucketId,
  verbose = false,
}: AppwriteSchemaOptions): Promise<void> {
  if (verbose) {
    console.log(`Provisioning Appwrite TablesDB database "${databaseId}"...`);
  }

  try {
    await ignoreExists(
      `database:${databaseId}`,
      () => tablesDB.create(databaseId, "Aaliya's Math Buddy DB", true),
      verbose,
    );
  } catch (err) {
    throw new Error(
      `Could not create Appwrite database "${databaseId}": ${getErrMsg(err)}. If your Appwrite plan already has a database limit, create or reuse one and set APPWRITE_DATABASE_ID.`,
    );
  }

  // Create tables and their columns sequentially per table to avoid DDL lock races
  for (const table of TABLE_SCHEMAS) {
    await ignoreExists(
      `table:${table.id}`,
      () => tablesDB.createTable(databaseId, table.id, table.name, table.perms ?? [], true, true),
      verbose,
    );

    const existingRes = await tablesDB.listColumns({
      databaseId,
      tableId: table.id,
      queries: [Query.limit(100)],
    });
    const existingKeys = new Set(
      (existingRes.columns ?? []).map((c) => (c as { key?: string }).key).filter(Boolean),
    );

    let createdCount = 0;
    for (const col of table.columns) {
      if (existingKeys.has(col.key)) continue;
      if (col.kind === 'str') {
        await ignoreExists(
          `${table.id}.${col.key}`,
          () =>
            tablesDB.createStringColumn(
              databaseId,
              table.id,
              col.key,
              col.size,
              Boolean(col.required),
            ),
          verbose,
        );
      } else if (col.kind === 'int') {
        await ignoreExists(
          `${table.id}.${col.key}`,
          () =>
            tablesDB.createIntegerColumn(
              databaseId,
              table.id,
              col.key,
              Boolean(col.required),
            ),
          verbose,
        );
      } else {
        await ignoreExists(
          `${table.id}.${col.key}`,
          () =>
            tablesDB.createBooleanColumn(
              databaseId,
              table.id,
              col.key,
              Boolean(col.required),
              col.def ?? false,
            ),
          verbose,
        );
      }
      createdCount += 1;
    }

    if (createdCount > 0 || table.id === 'textbook_chapters' || table.id === 'quiz_questions') {
      await waitForTableColumns(
        tablesDB,
        databaseId,
        table.id,
        table.columns.map((c) => c.key),
      );
    }
  }

  // Storage Bucket for textbook PDFs, worksheets & school materials
  try {
    await ignoreExists(
      `bucket:${bucketId}`,
      () =>
        storage.createBucket(
          bucketId,
          'Textbooks & Materials',
          [Permission.read(Role.users()), Permission.create(Role.users())],
          false,
          true,
          50 * 1024 * 1024,
          ['pdf', 'png', 'jpg', 'jpeg', 'webp'],
          Compression.None,
          true,
          true,
        ),
      verbose,
    );
  } catch (err) {
    console.warn(`[Appwrite storage bucket skipped] ${getErrMsg(err)}`);
  }

  const idx = (
    table: string,
    key: string,
    cols: string[],
    type = TablesDBIndexType.Key,
  ) =>
    ignoreExists(
      `index:${table}.${key}`,
      () => tablesDB.createIndex(databaseId, table, key, type, cols),
      verbose,
    );

  // Drop legacy single-column unique chapterNumber index so multiple subjects can each have Chapter 1, 2, ...
  try {
    await tablesDB.deleteIndex({
      databaseId,
      tableId: 'textbook_chapters',
      key: 'idx_chNum',
    });
    if (verbose) console.log('Removed legacy unique index textbook_chapters.idx_chNum');
  } catch (err) {
    if (getErrCode(err) !== 404) {
      // ignore if already absent or non-removable
    }
  }

  await Promise.allSettled([
    idx('users', 'idx_uid', ['uid'], TablesDBIndexType.Unique),
    idx('users', 'idx_role', ['role']),
    idx('student_profiles', 'idx_userId', ['userId'], TablesDBIndexType.Unique),
    idx('textbook_chapters', 'idx_subject_chNum', ['subject', 'chapterNumber']),
    idx('student_progress', 'idx_student_chapter', ['studentId', 'chapterId'], TablesDBIndexType.Unique),
    idx('quiz_questions', 'idx_chapter_diff', ['chapterId', 'difficulty']),
    idx('chat_messages', 'idx_chat_sc', ['studentId', 'chapterId']),
  ]);
}
