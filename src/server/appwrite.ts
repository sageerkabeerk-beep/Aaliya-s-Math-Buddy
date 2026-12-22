import { Client, ID, Query, Storage, TablesDB } from 'node-appwrite';
import type {
  AiConfig,
  AppSettings,
  DefinitionItem,
  FormulaItem,
  ScheduleBlock,
  WorkedExample,
} from '../types.ts';
import {
  DEFAULT_DAILY_SCHEDULE,
  EXTRA_SUBJECT_CHAPTERS_SEED,
  SUPPLEMENTARY_QUESTIONS_SEED,
  TEXTBOOK_AUTHOR,
  TEXTBOOK_CHAPTERS_SEED,
  TEXTBOOK_PUBLISHER,
  TEXTBOOK_TITLE,
} from '../db/curriculum.ts';
import { DEFAULT_SUBJECT, isMathSubject, normalizeSubjectName } from '../lib/subjects.ts';
import { provisionAppwriteSchema } from './appwrite-schema.ts';

export const COLLECTIONS = {
  users: 'users',
  studentProfiles: 'student_profiles',
  textbookChapters: 'textbook_chapters',
  textbookUploads: 'textbook_uploads',
  learningLessons: 'learning_lessons',
  studentProgress: 'student_progress',
  quizQuestions: 'quiz_questions',
  quizResults: 'quiz_results',
  homework: 'homework',
  learningHistory: 'learning_history',
  achievements: 'achievements',
  aiConfigurations: 'ai_configurations',
  applicationSettings: 'application_settings',
  auditLogs: 'audit_logs',
  chatMessages: 'chat_messages',
  notifications: 'notifications',
} as const;

export function getAppwriteEnv() {
  const endpoint = (
    process.env['APPWRITE_ENDPOINT'] ||
    process.env['VITE_APPWRITE_ENDPOINT'] ||
    process.env['NEXT_PUBLIC_APPWRITE_ENDPOINT'] ||
    ''
  ).trim();
  const projectId = (
    process.env['APPWRITE_PROJECT_ID'] ||
    process.env['VITE_APPWRITE_PROJECT_ID'] ||
    process.env['NEXT_PUBLIC_APPWRITE_PROJECT_ID'] ||
    ''
  ).trim();
  const apiKey = (process.env['APPWRITE_SERVER_API_KEY'] || '').trim();
  const databaseId = (process.env['APPWRITE_DATABASE_ID'] || 'math_buddy_db').trim();
  const bucketId = (process.env['APPWRITE_STORAGE_BUCKET_ID'] || 'textbooks').trim();
  return { endpoint, projectId, apiKey, databaseId, bucketId };
}

export function isAppwriteConfigured(): boolean {
  const env = getAppwriteEnv();
  return Boolean(env.endpoint && env.projectId && env.apiKey && env.databaseId);
}

export function getAdminAppwrite() {
  const env = getAppwriteEnv();
  if (!env.endpoint || !env.projectId || !env.apiKey) {
    throw new Error(
      'Appwrite is not configured. Please set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_DATABASE_ID, and APPWRITE_SERVER_API_KEY.',
    );
  }
  const client = new Client()
    .setEndpoint(env.endpoint)
    .setProject(env.projectId)
    .setKey(env.apiKey);

  return {
    client,
    tablesDB: new TablesDB(client),
    storage: new Storage(client),
    databaseId: env.databaseId,
    bucketId: env.bucketId,
  };
}

export function createUserAppwriteClient(jwt: string) {
  const env = getAppwriteEnv();
  if (!env.endpoint || !env.projectId) {
    throw new Error('Appwrite endpoint and project ID are not configured.');
  }
  return new Client()
    .setEndpoint(env.endpoint)
    .setProject(env.projectId)
    .setJWT(jwt);
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') {
    return (raw as T) ?? fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapChapterDoc(doc: Record<string, unknown>) {
  return {
    id: String(doc['$id']),
    subject: normalizeSubjectName(doc['subject'] ? String(doc['subject']) : DEFAULT_SUBJECT),
    chapterNumber: Number(doc['chapterNumber'] ?? 1),
    title: String(doc['title'] ?? ''),
    startPage: Number(doc['startPage'] ?? 1),
    endPage: Number(doc['endPage'] ?? 1),
    textbookTitle: String(doc['textbookTitle'] ?? TEXTBOOK_TITLE),
    author: String(doc['author'] ?? TEXTBOOK_AUTHOR),
    publisher: String(doc['publisher'] ?? TEXTBOOK_PUBLISHER),
    summary: String(doc['summary'] ?? ''),
    malayalamSummary: String(doc['malayalamSummary'] ?? ''),
    visualMode: String(doc['visualMode'] ?? 'numbers'),
    learningObjectives: safeJsonParse<string[]>(doc['learningObjectives'], []),
    keyDefinitions: safeJsonParse<DefinitionItem[]>(doc['keyDefinitions'], []),
    formulas: safeJsonParse<FormulaItem[]>(doc['formulas'], []),
    workedExamples: safeJsonParse<WorkedExample[]>(doc['workedExamples'], []),
  };
}

export function staticChaptersFallback() {
  const mathChapters = TEXTBOOK_CHAPTERS_SEED.map((ch) => ({
    id: `ch-${ch.chapterNumber}`,
    subject: DEFAULT_SUBJECT,
    chapterNumber: ch.chapterNumber,
    title: ch.title,
    startPage: ch.startPage,
    endPage: ch.endPage,
    textbookTitle: TEXTBOOK_TITLE,
    author: TEXTBOOK_AUTHOR,
    publisher: TEXTBOOK_PUBLISHER,
    summary: ch.summary,
    malayalamSummary: ch.malayalamSummary,
    visualMode: ch.visualMode,
    learningObjectives: ch.learningObjectives,
    keyDefinitions: ch.keyDefinitions,
    formulas: ch.formulas,
    workedExamples: ch.workedExamples,
  }));
  const extraChapters = EXTRA_SUBJECT_CHAPTERS_SEED.map((ch) => ({
    id: ch.id,
    subject: ch.subject,
    chapterNumber: ch.chapterNumber,
    title: ch.title,
    startPage: ch.startPage,
    endPage: ch.endPage,
    textbookTitle: ch.textbookTitle,
    author: ch.author,
    publisher: ch.publisher,
    summary: ch.summary,
    malayalamSummary: ch.malayalamSummary,
    visualMode: ch.visualMode,
    learningObjectives: ch.learningObjectives,
    keyDefinitions: ch.keyDefinitions,
    formulas: ch.formulas,
    workedExamples: ch.workedExamples,
  }));
  return [...mathChapters, ...extraChapters];
}

const CHAPTER_CACHE_TTL_MS = 5 * 60_000;
const chapterCache = new Map<
  string,
  { value: ReturnType<typeof mapChapterDoc>; expiresAt: number }
>();

export function invalidateChapterCache(): void {
  chapterCache.clear();
}

export async function resolveChapterById(chapterId: string) {
  const trimmed = chapterId.trim();
  const cached = chapterCache.get(trimmed);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const chNumMatch = trimmed.match(/^ch-(\d+)$/i);
  const parsedNum = chNumMatch ? Number(chNumMatch[1]) : null;
  const fallbackList = staticChaptersFallback();
  const fallback =
    fallbackList.find((c) => c.id === trimmed) ??
    (parsedNum !== null ? fallbackList.find((c) => c.chapterNumber === parsedNum) : undefined);

  if (!isAppwriteConfigured() || getLastAppwriteConfigIssue()) {
    return fallback ?? null;
  }

  try {
    await ensureAppwriteSeedData();
    const { tablesDB, databaseId } = getAdminAppwrite();
    try {
      const doc = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.textbookChapters,
        trimmed,
      )) as unknown as Record<string, unknown>;
      const mapped = mapChapterDoc(doc);
      chapterCache.set(trimmed, { value: mapped, expiresAt: Date.now() + CHAPTER_CACHE_TTL_MS });
      return mapped;
    } catch (getErr) {
      const code = (getErr as { code?: number })?.code;
      if (code !== 404) throw getErr;
      if (parsedNum !== null) {
        const byNum = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [
          Query.equal('chapterNumber', parsedNum),
          Query.limit(20),
        ]);
        const mathMatch =
          byNum.rows.find((r) =>
            isMathSubject(String((r as unknown as Record<string, unknown>)['subject'] ?? DEFAULT_SUBJECT)),
          ) ?? byNum.rows[0];
        if (mathMatch) {
          const mapped = mapChapterDoc(mathMatch as unknown as Record<string, unknown>);
          chapterCache.set(trimmed, { value: mapped, expiresAt: Date.now() + CHAPTER_CACHE_TTL_MS });
          return mapped;
        }
      }
      if (fallback) {
        chapterCache.set(trimmed, { value: fallback, expiresAt: Date.now() + 60_000 });
      }
      return fallback ?? null;
    }
  } catch (err) {
    const issue = recordAppwriteConfigIssue(err);
    if (!issue) {
      console.warn('[Appwrite] resolveChapterById fallback:', err instanceof Error ? err.message : err);
    }
    return fallback ?? null;
  }
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  configKey: 'default',
  teacherName: 'Meera Teacher',
  avatarStyle: 'classic_teal',
  voiceName: 'studio:Kore',
  personality:
    'Warm, patient, encouraging primary-school mathematics teacher who teaches step by step and never just hands out the final answer.',
  englishRatioPct: 92,
  malayalamAssistEnabled: true,
  systemPromptAddon:
    'Primary student is Aaliya in Grade 5 at The Oxford School, Trivandrum, Kerala, India. Use familiar Indian examples and INR (₹).',
};

export const DEFAULT_SETTINGS: AppSettings = {
  settingKey: 'global',
  appName: "Aaliya's Math Buddy",
  schoolName: 'The Oxford School, Trivandrum, Kerala',
  defaultLanguage: 'en',
  dailyScheduleJson: DEFAULT_DAILY_SCHEDULE,
  monitoringGlobalEnabled: true,
  notificationsEnabled: true,
  maintenanceMode: false,
  enabledModulesJson: {
    classroom3d: true,
    visualDemos: true,
    voiceTutor: true,
    malayalamAssist: true,
    assessments: true,
    parentPortal: true,
    monitoring: true,
  },
};

let seedPromise: Promise<void> | null = null;
let seedCompleted = false;
let configIssueCooldownUntil = 0;
let lastConfigIssue: string | null = null;
let lastLoggedIssue = '';

export function getAppwriteScopeIssue(error: unknown): string | null {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('missing scopes')) {
    const match = msg.match(/missing scopes\s*\(([^)]+)\)/i);
    const scopes = match ? match[1] : 'required TablesDB/Storage scopes';
    return `Appwrite server API key is missing scopes (${scopes}). Update the API key in Appwrite Console → Overview → Integrations → API Keys.`;
  }
  if (lower.includes('database with the requested id could not be found')) {
    return 'Appwrite database was not found. Run "npm run setup:appwrite" or verify APPWRITE_DATABASE_ID.';
  }
  if (
    lower.includes('table with the requested id could not be found') ||
    lower.includes('collection with the requested id could not be found')
  ) {
    return 'Appwrite tables were not found. Run "npm run setup:appwrite" once to create them.';
  }
  if (lower.includes('could not create appwrite database')) {
    return msg;
  }
  return null;
}

export function getLastAppwriteConfigIssue(): string | null {
  if (Date.now() < configIssueCooldownUntil) {
    return lastConfigIssue;
  }
  return null;
}

export function recordAppwriteConfigIssue(error: unknown): string | null {
  const issue = getAppwriteScopeIssue(error);
  if (!issue) return null;
  lastConfigIssue = issue;
  configIssueCooldownUntil = Date.now() + 60_000;
  if (lastLoggedIssue !== issue) {
    lastLoggedIssue = issue;
    console.warn(`[Appwrite setup needed] ${issue}`);
  }
  return issue;
}

export function clearAppwriteConfigIssue(): void {
  lastConfigIssue = null;
  configIssueCooldownUntil = 0;
  lastLoggedIssue = '';
}

export async function ensureAppwriteSeedData(): Promise<void> {
  if (!isAppwriteConfigured() || seedCompleted) return;
  if (getLastAppwriteConfigIssue()) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const { tablesDB, storage, databaseId, bucketId } = getAdminAppwrite();
    const runSeed = async () => {
      const chRes = await tablesDB.listRows(
        databaseId,
        COLLECTIONS.textbookChapters,
        [Query.limit(200)],
      );
      const existingById = new Map<string, Record<string, unknown>>();
      const existingMathByNumber = new Map<number, Record<string, unknown>>();
      for (const row of chRes.rows) {
        const rec = row as Record<string, unknown>;
        existingById.set(String(rec['$id']), rec);
        const subj = normalizeSubjectName(rec['subject'] ? String(rec['subject']) : DEFAULT_SUBJECT);
        const num = Number(rec['chapterNumber']);
        if (isMathSubject(subj) && Number.isFinite(num) && num > 0) {
          existingMathByNumber.set(num, rec);
        }
      }

      const needsChapterSync = TEXTBOOK_CHAPTERS_SEED.some((ch) => {
        const existing =
          existingById.get(`ch-${ch.chapterNumber}`) ??
          existingMathByNumber.get(ch.chapterNumber);
        if (!existing) return true;
        return (
          String(existing['subject'] ?? '') !== DEFAULT_SUBJECT ||
          String(existing['title'] ?? '') !== ch.title ||
          Number(existing['startPage'] ?? 0) !== ch.startPage ||
          Number(existing['endPage'] ?? 0) !== ch.endPage ||
          String(existing['textbookTitle'] ?? '') !== TEXTBOOK_TITLE
        );
      });

      if (needsChapterSync) {
        const chapterIdByNumber = new Map<number, string>();
        for (const ch of TEXTBOOK_CHAPTERS_SEED) {
          const rowId = `ch-${ch.chapterNumber}`;
          const existing = existingById.get(rowId) ?? existingMathByNumber.get(ch.chapterNumber);
          const payload = {
            subject: DEFAULT_SUBJECT,
            chapterNumber: ch.chapterNumber,
            title: ch.title,
            startPage: ch.startPage,
            endPage: ch.endPage,
            textbookTitle: TEXTBOOK_TITLE,
            author: TEXTBOOK_AUTHOR,
            publisher: TEXTBOOK_PUBLISHER,
            summary: ch.summary,
            malayalamSummary: ch.malayalamSummary,
            visualMode: ch.visualMode,
            learningObjectives: JSON.stringify(ch.learningObjectives),
            keyDefinitions: JSON.stringify(ch.keyDefinitions),
            formulas: JSON.stringify(ch.formulas),
            workedExamples: JSON.stringify(ch.workedExamples),
          };
          if (existing) {
            const targetId = String(existing['$id']);
            const updated = await tablesDB.updateRow(
              databaseId,
              COLLECTIONS.textbookChapters,
              targetId,
              payload,
            );
            chapterIdByNumber.set(ch.chapterNumber, updated.$id);
          } else {
            try {
              const created = await tablesDB.createRow(
                databaseId,
                COLLECTIONS.textbookChapters,
                rowId,
                payload,
              );
              chapterIdByNumber.set(ch.chapterNumber, created.$id);
            } catch (createErr) {
              if ((createErr as { code?: number })?.code === 409) {
                const refetched = await tablesDB.listRows(
                  databaseId,
                  COLLECTIONS.textbookChapters,
                  [
                    Query.equal('subject', DEFAULT_SUBJECT),
                    Query.equal('chapterNumber', ch.chapterNumber),
                    Query.limit(1),
                  ],
                );
                if (refetched.rows[0]) {
                  const targetId = String((refetched.rows[0] as unknown as Record<string, unknown>)['$id']);
                  const updated = await tablesDB.updateRow(
                    databaseId,
                    COLLECTIONS.textbookChapters,
                    targetId,
                    payload,
                  );
                  chapterIdByNumber.set(ch.chapterNumber, updated.$id);
                } else {
                  chapterIdByNumber.set(ch.chapterNumber, rowId);
                }
              } else {
                throw createErr;
              }
            }
          }
        }

        // Refresh built-in seeded questions to align with the 17-chapter index
        // while preserving any custom teacher/admin-created questions.
        const qRes = await tablesDB.listRows(databaseId, COLLECTIONS.quizQuestions, [
          Query.limit(500),
        ]);
        const hasAlignedSeed = qRes.rows.some((r) => {
          const rec = r as Record<string, unknown>;
          return String(rec['pageRef'] ?? '').startsWith('Textbook Ch.');
        });

        if (qRes.total === 0 || !hasAlignedSeed) {
          for (const r of qRes.rows) {
            const rec = r as Record<string, unknown>;
            const isBuiltInSeed =
              String(rec['createdByUserId'] ?? '') === '' &&
              String(rec['sourceType'] ?? '') === 'ai_supplementary';
            if (isBuiltInSeed) {
              await tablesDB.deleteRow(
                databaseId,
                COLLECTIONS.quizQuestions,
                String(rec['$id']),
              );
            }
          }

          for (const q of SUPPLEMENTARY_QUESTIONS_SEED) {
            const chId = chapterIdByNumber.get(q.chapterNumber) ?? `ch-${q.chapterNumber}`;
            await tablesDB.createRow(databaseId, COLLECTIONS.quizQuestions, ID.unique(), {
              chapterId: chId,
              difficulty: q.difficulty,
              questionType: q.questionType,
              prompt: q.prompt,
              options: JSON.stringify(q.options),
              correctAnswer: q.correctAnswer,
              hint: q.hint,
              explanationEn: q.explanationEn,
              explanationMl: q.explanationMl,
              pageRef: q.pageRef,
              sourceType: q.sourceType ?? 'ai_supplementary',
              createdByUserId: '',
            });
          }
        }
      }

      // Seed starter Science & Malayalam chapters only if that subject currently has zero chapters
      const existingSubjects = new Set<string>();
      for (const row of chRes.rows) {
        const rec = row as Record<string, unknown>;
        existingSubjects.add(
          normalizeSubjectName(rec['subject'] ? String(rec['subject']) : DEFAULT_SUBJECT).toLowerCase(),
        );
      }
      for (const extra of EXTRA_SUBJECT_CHAPTERS_SEED) {
        if (existingSubjects.has(extra.subject.toLowerCase())) continue;
        try {
          await tablesDB.createRow(
            databaseId,
            COLLECTIONS.textbookChapters,
            extra.id,
            {
              subject: extra.subject,
              chapterNumber: extra.chapterNumber,
              title: extra.title,
              startPage: extra.startPage,
              endPage: extra.endPage,
              textbookTitle: extra.textbookTitle,
              author: extra.author,
              publisher: extra.publisher,
              summary: extra.summary,
              malayalamSummary: extra.malayalamSummary,
              visualMode: extra.visualMode,
              learningObjectives: JSON.stringify(extra.learningObjectives),
              keyDefinitions: JSON.stringify(extra.keyDefinitions),
              formulas: JSON.stringify(extra.formulas),
              workedExamples: JSON.stringify(extra.workedExamples),
            },
          );
        } catch (err) {
          if ((err as { code?: number })?.code !== 409) {
            console.warn(`[Appwrite] Starter subject seed skipped (${extra.id}):`, err);
          }
        }
      }

      const aiRes = await tablesDB.listRows(databaseId, COLLECTIONS.aiConfigurations, [
        Query.equal('configKey', 'default'),
        Query.limit(1),
      ]);
      if (aiRes.total === 0) {
        await tablesDB.createRow(databaseId, COLLECTIONS.aiConfigurations, 'default', {
          ...DEFAULT_AI_CONFIG,
          updatedAt: new Date().toISOString(),
        });
      }

      const setRes = await tablesDB.listRows(databaseId, COLLECTIONS.applicationSettings, [
        Query.equal('settingKey', 'global'),
        Query.limit(1),
      ]);
      if (setRes.total === 0) {
        await tablesDB.createRow(databaseId, COLLECTIONS.applicationSettings, 'global', {
          settingKey: 'global',
          appName: DEFAULT_SETTINGS.appName,
          schoolName: DEFAULT_SETTINGS.schoolName,
          defaultLanguage: DEFAULT_SETTINGS.defaultLanguage,
          dailyScheduleJson: JSON.stringify(DEFAULT_SETTINGS.dailyScheduleJson),
          monitoringGlobalEnabled: DEFAULT_SETTINGS.monitoringGlobalEnabled,
          notificationsEnabled: DEFAULT_SETTINGS.notificationsEnabled,
          maintenanceMode: DEFAULT_SETTINGS.maintenanceMode,
          enabledModulesJson: JSON.stringify(DEFAULT_SETTINGS.enabledModulesJson),
          updatedAt: new Date().toISOString(),
        });
      }
    };

    try {
      try {
        await runSeed();
      } catch (firstErr) {
        const code = (firstErr as { code?: number })?.code;
        const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
        const needsSchemaRepair =
          code === 404 ||
          msg.includes('unknown attribute') ||
          msg.includes('unknown column') ||
          msg.includes('invalid document structure') ||
          msg.includes('invalid row structure');
        if (needsSchemaRepair) {
          if (process.env['VERCEL'] === '1') {
            throw new Error(
              `Appwrite database "${databaseId}" or its tables are missing/incomplete. Run "npm run setup:appwrite" once from your computer.`,
            );
          }
          console.info(
            `[Appwrite] Ensuring complete schema for "${databaseId}" before seeding...`,
          );
          await provisionAppwriteSchema({
            tablesDB,
            storage,
            databaseId,
            bucketId,
            verbose: true,
          });
          await runSeed();
        } else {
          throw firstErr;
        }
      }
      seedCompleted = true;
      clearAppwriteConfigIssue();
    } catch (error) {
      seedPromise = null;
      const issue = recordAppwriteConfigIssue(error);
      if (!issue) {
        console.error('Appwrite seed initialization failed:', error);
      }
    }
  })();

  return seedPromise;
}

let aiConfigCache: { value: AiConfig; expiresAt: number } | null = null;
let settingsCache: { value: AppSettings; expiresAt: number } | null = null;

export function invalidateConfigCaches(): void {
  aiConfigCache = null;
  settingsCache = null;
}

export async function getActiveAiConfig(): Promise<AiConfig> {
  if (!isAppwriteConfigured()) return DEFAULT_AI_CONFIG;
  if (aiConfigCache && aiConfigCache.expiresAt > Date.now()) {
    return aiConfigCache.value;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const res = await tablesDB.listRows(databaseId, COLLECTIONS.aiConfigurations, [
      Query.equal('configKey', 'default'),
      Query.limit(1),
    ]);
    const doc = res.rows[0] as Record<string, unknown> | undefined;
    if (!doc) return DEFAULT_AI_CONFIG;
    const value: AiConfig = {
      configKey: 'default',
      teacherName: String(doc['teacherName'] ?? DEFAULT_AI_CONFIG.teacherName),
      avatarStyle: (doc['avatarStyle'] as AiConfig['avatarStyle']) ?? 'classic_teal',
      voiceName: String(doc['voiceName'] ?? DEFAULT_AI_CONFIG.voiceName),
      personality: String(doc['personality'] ?? DEFAULT_AI_CONFIG.personality),
      englishRatioPct: Number(doc['englishRatioPct'] ?? 92),
      malayalamAssistEnabled: Boolean(doc['malayalamAssistEnabled'] ?? true),
      systemPromptAddon: String(doc['systemPromptAddon'] ?? ''),
    };
    aiConfigCache = { value, expiresAt: Date.now() + 300_000 };
    return value;
  } catch {
    return DEFAULT_AI_CONFIG;
  }
}

export async function getGlobalSettings(): Promise<AppSettings> {
  if (!isAppwriteConfigured()) return DEFAULT_SETTINGS;
  if (settingsCache && settingsCache.expiresAt > Date.now()) {
    return settingsCache.value;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const res = await tablesDB.listRows(databaseId, COLLECTIONS.applicationSettings, [
      Query.equal('settingKey', 'global'),
      Query.limit(1),
    ]);
    const doc = res.rows[0] as Record<string, unknown> | undefined;
    if (!doc) return DEFAULT_SETTINGS;
    const value: AppSettings = {
      settingKey: 'global',
      appName: String(doc['appName'] ?? DEFAULT_SETTINGS.appName),
      schoolName: String(doc['schoolName'] ?? DEFAULT_SETTINGS.schoolName),
      defaultLanguage: (doc['defaultLanguage'] as 'en' | 'ml') ?? 'en',
      dailyScheduleJson: safeJsonParse<ScheduleBlock[]>(
        doc['dailyScheduleJson'],
        DEFAULT_SETTINGS.dailyScheduleJson,
      ),
      monitoringGlobalEnabled: Boolean(doc['monitoringGlobalEnabled'] ?? true),
      notificationsEnabled: Boolean(doc['notificationsEnabled'] ?? true),
      maintenanceMode: Boolean(doc['maintenanceMode'] ?? false),
      enabledModulesJson: safeJsonParse(
        doc['enabledModulesJson'],
        DEFAULT_SETTINGS.enabledModulesJson,
      ),
    };
    settingsCache = { value, expiresAt: Date.now() + 300_000 };
    return value;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function recordAuditLog(params: {
  actorUserId?: string | null;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
}) {
  if (!isAppwriteConfigured()) return;
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    await tablesDB.createRow(databaseId, COLLECTIONS.auditLogs, ID.unique(), {
      actorUserId: params.actorUserId ?? '',
      actorEmail: params.actorEmail ?? 'system',
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? '',
      details: JSON.stringify(params.details ?? {}),
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to write Appwrite audit log:', error);
  }
}
