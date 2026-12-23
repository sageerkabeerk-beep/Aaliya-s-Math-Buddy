import { Modality, ThinkingLevel } from '@google/genai';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { ID, Permission, Query, Role } from 'node-appwrite';
import { InputFile } from 'node-appwrite/file';
import { z } from 'zod';
import type { UserRole } from '../types.ts';
import {
  COLLECTIONS,
  DEFAULT_AI_CONFIG,
  DEFAULT_SETTINGS,
  ensureAppwriteSeedData,
  getActiveAiConfig,
  getAdminAppwrite,
  getGlobalSettings,
  getLastAppwriteConfigIssue,
  invalidateChapterCache,
  invalidateConfigCaches,
  isAppwriteConfigured,
  mapChapterDoc,
  recordAppwriteConfigIssue,
  recordAuditLog,
  resolveChapterById,
  safeJsonParse,
  staticChaptersFallback,
} from './appwrite.ts';
import {
  collectSubjects,
  DEFAULT_SUBJECT,
  getLanguageNameByTtsCode,
  getSubjectLanguage,
  getSubjectPreset,
  isMathSubject,
  normalizeSubjectName,
} from '../lib/subjects.ts';
import {
  canAccessStudent,
  requireAuth,
  requireRole,
  type AuthRequest,
} from './appwrite-auth.ts';
import {
  FAST_THINKING_CONFIG,
  formatGeminiError,
  getGeminiAudioClient,
  getGeminiClient,
  getGeminiLiveClient,
  LOW_THINKING_CONFIG,
  TUTOR_MODEL,
} from '../lib/gemini.ts';
import {
  cleanTextForSpeech,
  DEFAULT_VOICE_SPEED,
  getVoiceStyleForLanguage,
  resolveVoiceModel,
  resolveVoiceSpeed,
  type VoiceModelOption,
} from '../lib/voice-models.ts';

export const app = express();

app.use(express.json({ limit: '6mb' }));

app.use('/api', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_INLINE_AI_BYTES = 12 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_MIMES.has(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF, PNG, JPEG, and WebP files are allowed (max 50 MB).'));
  },
});

function mapProfile(doc: Record<string, unknown>) {
  return {
    id: String(doc['$id']),
    userId: String(doc['userId'] ?? ''),
    fullName: String(doc['fullName'] ?? 'Aaliya'),
    school: String(doc['school'] ?? 'The Oxford School, Trivandrum, Kerala'),
    grade: String(doc['grade'] ?? 'Grade 5'),
    parentUserId: doc['parentUserId'] ? String(doc['parentUserId']) : null,
    teacherUserId: doc['teacherUserId'] ? String(doc['teacherUserId']) : null,
    streakDays: Number(doc['streakDays'] ?? 1),
    totalMinutes: Number(doc['totalMinutes'] ?? 0),
    currentLevel: Number(doc['currentLevel'] ?? 1),
    onboardingComplete: Boolean(doc['onboardingComplete'] ?? false),
    monitoringEnabled: Boolean(doc['monitoringEnabled'] ?? true),
    consentGranted: Boolean(doc['consentGranted'] ?? false),
    weakTopics: safeJsonParse<string[]>(doc['weakTopics'], []),
    strongTopics: safeJsonParse<string[]>(doc['strongTopics'], []),
  };
}

function mapProgress(doc: Record<string, unknown>) {
  return {
    id: String(doc['$id']),
    studentId: String(doc['studentId'] ?? ''),
    chapterId: String(doc['chapterId'] ?? ''),
    status: (doc['status'] as 'not_started' | 'in_progress' | 'completed') ?? 'not_started',
    currentStep: Number(doc['currentStep'] ?? 1),
    completionPct: Number(doc['completionPct'] ?? 0),
    accuracyPct: Number(doc['accuracyPct'] ?? 0),
    correctCount: Number(doc['correctCount'] ?? 0),
    incorrectCount: Number(doc['incorrectCount'] ?? 0),
    timeSpentMinutes: Number(doc['timeSpentMinutes'] ?? 0),
    adaptiveLevel: Number(doc['adaptiveLevel'] ?? 1),
    lastAccessedAt: String(doc['lastAccessedAt'] ?? doc['$updatedAt'] ?? ''),
  };
}

function mapQuestion(doc: Record<string, unknown>, includeAnswer = false) {
  const base = {
    id: String(doc['$id']),
    chapterId: String(doc['chapterId'] ?? ''),
    difficulty: Number(doc['difficulty'] ?? 1),
    questionType: String(doc['questionType'] ?? 'mcq'),
    prompt: String(doc['prompt'] ?? ''),
    options: safeJsonParse<string[]>(doc['options'], []),
    hint: String(doc['hint'] ?? ''),
    pageRef: String(doc['pageRef'] ?? ''),
    sourceType: (doc['sourceType'] as 'textbook_aligned' | 'ai_supplementary') ?? 'ai_supplementary',
  };
  if (!includeAnswer) return base;
  return {
    ...base,
    correctAnswer: String(doc['correctAnswer'] ?? ''),
    explanationEn: String(doc['explanationEn'] ?? ''),
    explanationMl: String(doc['explanationMl'] ?? ''),
  };
}

async function unlockAchievement(
  studentId: string,
  code: string,
  title: string,
  description: string,
) {
  const { tablesDB, databaseId } = getAdminAppwrite();
  const existing = await tablesDB.listRows(databaseId, COLLECTIONS.achievements, [
    Query.equal('studentId', studentId),
    Query.equal('code', code),
    Query.limit(1),
  ]);
  if (existing.total > 0) return;
  await tablesDB.createRow(databaseId, COLLECTIONS.achievements, ID.unique(), {
    studentId,
    code,
    title,
    description,
    unlockedAt: new Date().toISOString(),
  });
}

// ---------------------------------------------------------------------------
// Public health & curriculum catalog
// ---------------------------------------------------------------------------
app.get('/api/health', (_req: Request, res: Response) => {
  const apiKey = process.env['GEMINI_API_KEY'];
  res.json({
    status: 'ok',
    backend: 'appwrite',
    appwriteConfigured: isAppwriteConfigured(),
    geminiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
    tutorModel: TUTOR_MODEL,
  });
});

app.get('/api/public/meta', async (_req: Request, res: Response) => {
  try {
    if (isAppwriteConfigured() && !getLastAppwriteConfigIssue()) {
      await ensureAppwriteSeedData();
    }
    const hasConfigIssue = Boolean(getLastAppwriteConfigIssue());
    const [aiConfig, settings] = hasConfigIssue
      ? [DEFAULT_AI_CONFIG, DEFAULT_SETTINGS]
      : await Promise.all([getActiveAiConfig(), getGlobalSettings()]);
    res.json({
      appwriteConfigured: isAppwriteConfigured() && !hasConfigIssue,
      storageBucketId: (process.env['APPWRITE_STORAGE_BUCKET_ID'] || 'textbooks').trim(),
      appName: settings.appName,
      schoolName: settings.schoolName,
      teacherName: aiConfig.teacherName,
      avatarStyle: aiConfig.avatarStyle,
      dailySchedule: settings.dailyScheduleJson,
      enabledModules: settings.enabledModulesJson,
      maintenanceMode: settings.maintenanceMode,
    });
  } catch (error) {
    const issue = recordAppwriteConfigIssue(error);
    if (!issue) console.error('Public meta error:', error);
    res.json({
      appwriteConfigured: isAppwriteConfigured() && !issue,
      storageBucketId: (process.env['APPWRITE_STORAGE_BUCKET_ID'] || 'textbooks').trim(),
      appName: DEFAULT_SETTINGS.appName,
      schoolName: DEFAULT_SETTINGS.schoolName,
      teacherName: DEFAULT_AI_CONFIG.teacherName,
      avatarStyle: DEFAULT_AI_CONFIG.avatarStyle,
      dailySchedule: DEFAULT_SETTINGS.dailyScheduleJson,
      enabledModules: DEFAULT_SETTINGS.enabledModulesJson,
      maintenanceMode: false,
    });
  }
});

const chapterDefinitionSchema = z.object({
  term: z.string().trim().min(1).max(120),
  definitionEn: z.string().trim().min(1).max(800),
  definitionMl: z.string().trim().max(800).optional().default(''),
});

const chapterFormulaSchema = z.object({
  label: z.string().trim().min(1).max(120),
  expression: z.string().trim().min(1).max(400),
  note: z.string().trim().max(300).optional().default(''),
});

const chapterExampleSchema = z.object({
  title: z.string().trim().min(1).max(140),
  pageRef: z.string().trim().max(80).optional().default(''),
  problem: z.string().trim().min(1).max(800),
  steps: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
  answer: z.string().trim().min(1).max(400),
});

const createChapterSchema = z.object({
  subject: z.string().trim().min(2).max(64),
  chapterNumber: z.coerce.number().int().min(1).max(99),
  title: z.string().trim().min(2).max(160),
  startPage: z.coerce.number().int().min(1).max(999).default(1),
  endPage: z.coerce.number().int().min(1).max(999).default(10),
  textbookTitle: z.string().trim().max(200).optional().default(''),
  author: z.string().trim().max(120).optional().default(''),
  publisher: z.string().trim().max(200).optional().default(''),
  summary: z.string().trim().min(5).max(4000),
  malayalamSummary: z.string().trim().max(4000).optional().default(''),
  visualMode: z.string().trim().max(40).optional().default(''),
  learningObjectives: z.array(z.string().trim().min(1).max(400)).max(12).optional().default([]),
  keyDefinitions: z.array(chapterDefinitionSchema).max(12).optional().default([]),
  formulas: z.array(chapterFormulaSchema).max(12).optional().default([]),
  workedExamples: z.array(chapterExampleSchema).max(8).optional().default([]),
});

const updateChapterSchema = createChapterSchema.partial();

app.get('/api/chapters', async (req: Request, res: Response) => {
  try {
    const requestedSubject =
      typeof req.query['subject'] === 'string' && req.query['subject'].trim()
        ? normalizeSubjectName(req.query['subject'])
        : null;

    if (!isAppwriteConfigured() || getLastAppwriteConfigIssue()) {
      const all = staticChaptersFallback();
      const subjects = collectSubjects(all);
      const filtered = requestedSubject
        ? all.filter((c) => c.subject.toLowerCase() === requestedSubject.toLowerCase())
        : all;
      res.json({ chapters: filtered, subjects });
      return;
    }
    await ensureAppwriteSeedData();
    if (getLastAppwriteConfigIssue()) {
      const all = staticChaptersFallback();
      const subjects = collectSubjects(all);
      const filtered = requestedSubject
        ? all.filter((c) => c.subject.toLowerCase() === requestedSubject.toLowerCase())
        : all;
      res.json({ chapters: filtered, subjects });
      return;
    }
    const { tablesDB, databaseId } = getAdminAppwrite();
    const list = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [
      Query.limit(200),
    ]);
    const allChapters = list.rows.map((d) => mapChapterDoc(d as unknown as Record<string, unknown>));
    const subjects = collectSubjects(allChapters);
    allChapters.sort((a, b) => {
      const sa = subjects.findIndex((s) => s.toLowerCase() === a.subject.toLowerCase());
      const sb = subjects.findIndex((s) => s.toLowerCase() === b.subject.toLowerCase());
      if (sa !== sb) return sa - sb;
      return a.chapterNumber - b.chapterNumber;
    });
    const chapters = requestedSubject
      ? allChapters.filter((c) => c.subject.toLowerCase() === requestedSubject.toLowerCase())
      : allChapters;
    res.json({ chapters, subjects });
  } catch (error) {
    const issue = recordAppwriteConfigIssue(error);
    if (!issue) console.error('Failed to load Appwrite chapters:', error);
    const all = staticChaptersFallback();
    res.json({ chapters: all, subjects: collectSubjects(all) });
  }
});

app.post(
  '/api/chapters/generate-from-topic',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const draftSchema = z.object({
      subject: z.string().trim().min(2).max(64),
      title: z.string().trim().min(2).max(160),
      chapterNumber: z.coerce.number().int().min(1).max(99).default(1),
      syllabusNotes: z.string().trim().max(2000).optional().default(''),
    });
    const parsed = draftSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter both a subject name and a chapter title.' });
      return;
    }

    const subject = normalizeSubjectName(parsed.data.subject);
    const preset = getSubjectPreset(subject);
    const isMath = isMathSubject(subject);
    const subjectLang = getSubjectLanguage(subject);

    try {
      const ai = getGeminiClient();
      const draftSysInstruction = subjectLang
        ? `You are a curriculum designer for Grade 5 at The Oxford School, Trivandrum, Kerala, India. Create accurate, child-friendly chapter material for the ${subject} (${subjectLang.nativeName}) language class. Write summary, learningObjectives, keyDefinitions (term and definitionEn), formulas (grammar/language rules), and workedExamples ENTIRELY in natural, simple ${subject} (${subjectLang.nativeName}) using ${subjectLang.scriptName} script — NOT in English. Keep malayalamSummary and definitionMl concise (for Malayalam class, keep them in Malayalam too).`
        : `You are a curriculum designer for Grade 5 at The Oxford School, Trivandrum, Kerala, India. Create accurate, child-friendly chapter material for the subject "${subject}". Use clear English, familiar Indian/Kerala context, and include a concise natural Malayalam summary.`;
      const draftPrompt = subjectLang
        ? `Create a structured Grade 5 ${subject} (${subjectLang.nativeName}) chapter draft for Chapter ${parsed.data.chapterNumber}: "${parsed.data.title}".${parsed.data.syllabusNotes ? ` Extra notes from teacher: ${parsed.data.syllabusNotes}` : ''} Return JSON with summary, malayalamSummary, learningObjectives (4 items), keyDefinitions (3-4 items with term, definitionEn, definitionMl), formulas (2-4 key grammar/language rules with label, expression, note), and workedExamples (1-2 step-by-step guided examples/activities with title, pageRef, problem, steps, answer) — ALL written in ${subject} (${subjectLang.scriptName} script).`
        : `Create a structured Grade 5 ${subject} chapter draft for Chapter ${parsed.data.chapterNumber}: "${parsed.data.title}".${parsed.data.syllabusNotes ? ` Extra notes from teacher: ${parsed.data.syllabusNotes}` : ''} Return JSON with summary, malayalamSummary, learningObjectives (4 items), keyDefinitions (3-4 items with term, definitionEn, definitionMl), formulas (2-4 key rules/facts with label, expression, note), and workedExamples (1-2 step-by-step ${isMath ? 'worked problems' : 'guided examples/activities'} with title, pageRef, problem, steps, answer).`;
      const interaction = await ai.interactions.create({
        model: TUTOR_MODEL,
        generation_config: LOW_THINKING_CONFIG,
        store: false,
        system_instruction: draftSysInstruction,
        input: draftPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              malayalamSummary: { type: 'string' },
              learningObjectives: { type: 'array', items: { type: 'string' } },
              keyDefinitions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    term: { type: 'string' },
                    definitionEn: { type: 'string' },
                    definitionMl: { type: 'string' },
                  },
                  required: ['term', 'definitionEn', 'definitionMl'],
                },
              },
              formulas: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    expression: { type: 'string' },
                    note: { type: 'string' },
                  },
                  required: ['label', 'expression'],
                },
              },
              workedExamples: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    pageRef: { type: 'string' },
                    problem: { type: 'string' },
                    steps: { type: 'array', items: { type: 'string' } },
                    answer: { type: 'string' },
                  },
                  required: ['title', 'problem', 'steps', 'answer'],
                },
              },
            },
            required: ['summary', 'malayalamSummary', 'learningObjectives', 'keyDefinitions', 'formulas', 'workedExamples'],
          },
        },
      });
      const draft = safeJsonParse<Record<string, unknown>>(interaction.output_text?.trim() ?? '{}', {});
      res.json({
        draft: {
          subject,
          chapterNumber: parsed.data.chapterNumber,
          title: parsed.data.title,
          textbookTitle: preset.defaultTextbook,
          visualMode: preset.defaultVisualMode,
          ...draft,
        },
      });
    } catch (error) {
      console.error('Chapter draft generation failed:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  },
);

app.post(
  '/api/chapters',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = createChapterSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue
          ? `Invalid chapter field (${firstIssue.path.join('.') || 'field'}): ${firstIssue.message}`
          : 'Please complete the required chapter fields.',
      });
      return;
    }

    const data = parsed.data;
    const subject = normalizeSubjectName(data.subject);
    const preset = getSubjectPreset(subject);
    const endPage = Math.max(data.startPage, data.endPage);

    try {
      await ensureAppwriteSeedData();
      const { tablesDB, databaseId } = getAdminAppwrite();
      const existingList = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [
        Query.equal('chapterNumber', data.chapterNumber),
        Query.limit(50),
      ]);
      const duplicate = existingList.rows.find((row) => {
        const rec = row as unknown as Record<string, unknown>;
        return (
          normalizeSubjectName(rec['subject'] ? String(rec['subject']) : DEFAULT_SUBJECT).toLowerCase() ===
          subject.toLowerCase()
        );
      });
      if (duplicate) {
        res.status(409).json({
          error: `${subject} Chapter ${data.chapterNumber} already exists. Choose a different chapter number or edit the existing chapter.`,
        });
        return;
      }

      const payload = {
        subject,
        chapterNumber: data.chapterNumber,
        title: data.title,
        startPage: data.startPage,
        endPage,
        textbookTitle: data.textbookTitle || preset.defaultTextbook,
        author: data.author || 'School Curriculum',
        publisher: data.publisher || 'The Oxford School, Trivandrum',
        summary: data.summary,
        malayalamSummary: data.malayalamSummary || '',
        visualMode: data.visualMode || preset.defaultVisualMode,
        learningObjectives: JSON.stringify(data.learningObjectives),
        keyDefinitions: JSON.stringify(data.keyDefinitions),
        formulas: JSON.stringify(data.formulas),
        workedExamples: JSON.stringify(data.workedExamples),
      };

      const created = await tablesDB.createRow(
        databaseId,
        COLLECTIONS.textbookChapters,
        ID.unique(),
        payload,
      );
      invalidateChapterCache();
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'chapter_created',
        targetType: 'textbook_chapters',
        targetId: created.$id,
        details: { subject, chapterNumber: data.chapterNumber, title: data.title },
      });

      res.status(201).json({
        chapter: mapChapterDoc(created as unknown as Record<string, unknown>),
      });
    } catch (error) {
      console.error('Create chapter error:', error);
      const code = (error as { code?: number })?.code;
      if (code === 409) {
        res.status(409).json({
          error: 'Could not add this chapter because the database still has an old unique chapter-number index. Please restart the server once so the schema migration runs.',
        });
        return;
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to create chapter.' });
    }
  },
);

app.patch(
  '/api/chapters/:id',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const chapterId = String(req.params['id'] ?? '').trim();
    const parsed = updateChapterSchema.safeParse(req.body);
    if (!chapterId || !parsed.success) {
      res.status(400).json({ error: 'Invalid chapter update data.' });
      return;
    }

    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const existing = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.textbookChapters,
        chapterId,
      )) as unknown as Record<string, unknown>;
      const data = parsed.data;
      const nextSubject = data.subject
        ? normalizeSubjectName(data.subject)
        : normalizeSubjectName(existing['subject'] ? String(existing['subject']) : DEFAULT_SUBJECT);
      const nextStart = data.startPage ?? Number(existing['startPage'] ?? 1);
      const nextEnd = Math.max(nextStart, data.endPage ?? Number(existing['endPage'] ?? nextStart));

      const payload: Record<string, unknown> = {
        subject: nextSubject,
        startPage: nextStart,
        endPage: nextEnd,
      };
      if (data.chapterNumber !== undefined) payload['chapterNumber'] = data.chapterNumber;
      if (data.title !== undefined) payload['title'] = data.title;
      if (data.textbookTitle !== undefined) payload['textbookTitle'] = data.textbookTitle;
      if (data.author !== undefined) payload['author'] = data.author;
      if (data.publisher !== undefined) payload['publisher'] = data.publisher;
      if (data.summary !== undefined) payload['summary'] = data.summary;
      if (data.malayalamSummary !== undefined) payload['malayalamSummary'] = data.malayalamSummary;
      if (data.visualMode !== undefined) payload['visualMode'] = data.visualMode;
      if (data.learningObjectives !== undefined) {
        payload['learningObjectives'] = JSON.stringify(data.learningObjectives);
      }
      if (data.keyDefinitions !== undefined) {
        payload['keyDefinitions'] = JSON.stringify(data.keyDefinitions);
      }
      if (data.formulas !== undefined) payload['formulas'] = JSON.stringify(data.formulas);
      if (data.workedExamples !== undefined) {
        payload['workedExamples'] = JSON.stringify(data.workedExamples);
      }

      const updated = await tablesDB.updateRow(
        databaseId,
        COLLECTIONS.textbookChapters,
        chapterId,
        payload,
      );
      invalidateChapterCache();
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'chapter_updated',
        targetType: 'textbook_chapters',
        targetId: chapterId,
        details: { subject: nextSubject, title: data.title ?? existing['title'] },
      });
      res.json({ chapter: mapChapterDoc(updated as unknown as Record<string, unknown>) });
    } catch (error) {
      console.error('Update chapter error:', error);
      res.status(500).json({ error: 'Unable to update chapter.' });
    }
  },
);

app.delete(
  '/api/chapters/:id',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const chapterId = String(req.params['id'] ?? '').trim();
    if (!chapterId) {
      res.status(400).json({ error: 'Chapter ID is required.' });
      return;
    }
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      await tablesDB.deleteRow(databaseId, COLLECTIONS.textbookChapters, chapterId);
      const linkedQuestions = await tablesDB
        .listRows(databaseId, COLLECTIONS.quizQuestions, [
          Query.equal('chapterId', chapterId),
          Query.limit(200),
        ])
        .catch(() => ({ rows: [] as Array<{ $id: string }> }));
      await Promise.allSettled(
        linkedQuestions.rows.map((q) =>
          tablesDB.deleteRow(databaseId, COLLECTIONS.quizQuestions, String(q.$id)),
        ),
      );
      invalidateChapterCache();
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'chapter_deleted',
        targetType: 'textbook_chapters',
        targetId: chapterId,
      });
      res.json({ deleted: true, id: chapterId });
    } catch (error) {
      console.error('Delete chapter error:', error);
      res.status(500).json({ error: 'Unable to delete chapter.' });
    }
  },
);

app.delete(
  '/api/subjects/:subject',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const rawSubject = String(req.params['subject'] ?? '').trim();
    if (!rawSubject) {
      res.status(400).json({ error: 'Subject name is required.' });
      return;
    }
    const targetSubject = normalizeSubjectName(rawSubject);
    const deleteUploads = String(req.query['deleteUploads'] ?? 'true') !== 'false';
    try {
      const { tablesDB, storage, databaseId, bucketId } = getAdminAppwrite();
      const chList = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [
        Query.limit(250),
      ]);
      const matchingChapters = chList.rows.filter((row) => {
        const rec = row as unknown as Record<string, unknown>;
        const subj = normalizeSubjectName(rec['subject'] ? String(rec['subject']) : DEFAULT_SUBJECT);
        return subj.toLowerCase() === targetSubject.toLowerCase();
      });

      let deletedChaptersCount = 0;
      for (const ch of matchingChapters) {
        const chId = String(ch.$id);
        await tablesDB.deleteRow(databaseId, COLLECTIONS.textbookChapters, chId);
        deletedChaptersCount += 1;
        const linkedQuestions = await tablesDB
          .listRows(databaseId, COLLECTIONS.quizQuestions, [
            Query.equal('chapterId', chId),
            Query.limit(200),
          ])
          .catch(() => ({ rows: [] as Array<{ $id: string }> }));
        await Promise.allSettled(
          linkedQuestions.rows.map((q) =>
            tablesDB.deleteRow(databaseId, COLLECTIONS.quizQuestions, String(q.$id)),
          ),
        );
      }

      let deletedUploadsCount = 0;
      if (deleteUploads) {
        const upList = await tablesDB
          .listRows(databaseId, COLLECTIONS.textbookUploads, [Query.limit(100)])
          .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
        for (const up of upList.rows) {
          const rec = up as unknown as Record<string, unknown>;
          const upSubj = normalizeSubjectName(rec['subject'] ? String(rec['subject']) : DEFAULT_SUBJECT);
          if (upSubj.toLowerCase() !== targetSubject.toLowerCase()) continue;
          const storageFileId = String(rec['storageFileId'] ?? '').trim();
          if (storageFileId) {
            await storage.deleteFile(bucketId, storageFileId).catch(() => {});
          }
          await tablesDB.deleteRow(databaseId, COLLECTIONS.textbookUploads, String(rec['$id']));
          deletedUploadsCount += 1;
        }
      }

      invalidateChapterCache();
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'subject_deleted',
        targetType: 'subject',
        targetId: targetSubject,
        details: { deletedChaptersCount, deletedUploadsCount },
      });
      res.json({
        deleted: true,
        subject: targetSubject,
        deletedChaptersCount,
        deletedUploadsCount,
      });
    } catch (error) {
      console.error('Delete subject error:', error);
      res.status(500).json({ error: 'Unable to remove subject and its textbooks.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Authenticated profile & preferences
// ---------------------------------------------------------------------------
app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureAppwriteSeedData();
    const { tablesDB, databaseId } = getAdminAppwrite();
    const user = req.appUser!;
    let profile = null;
    if (req.studentProfileId) {
      const pDoc = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.studentProfiles,
        req.studentProfileId,
      )) as unknown as Record<string, unknown>;
      profile = mapProfile(pDoc);
    }

    const [aiConfig, settings, notifRes] = await Promise.all([
      getActiveAiConfig(),
      getGlobalSettings(),
      tablesDB.listRows(databaseId, COLLECTIONS.notifications, [
        Query.equal('userId', user.id),
        Query.orderDesc('$createdAt'),
        Query.limit(20),
      ]),
    ]);

    res.json({
      user,
      studentProfile: profile,
      aiConfig,
      settings,
      notifications: notifRes.rows.map((n) => {
        const d = n as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          userId: String(d['userId'] ?? ''),
          title: String(d['title'] ?? ''),
          body: String(d['body'] ?? ''),
          category: String(d['category'] ?? 'lesson'),
          isRead: Boolean(d['isRead'] ?? false),
          createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
    });
  } catch (error) {
    console.error('Failed to load /api/me:', error);
    res.status(500).json({ error: 'Unable to load your profile from Appwrite.' });
  }
});

const preferencesSchema = z.object({
  preferredLanguage: z.enum(['en', 'ml']).optional(),
  fullName: z.string().trim().min(1).max(80).optional(),
  onboardingComplete: z.boolean().optional(),
  consentGranted: z.boolean().optional(),
});

app.patch('/api/me/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preference values.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    if (parsed.data.preferredLanguage) {
      await tablesDB.updateRow(databaseId, COLLECTIONS.users, req.appUser!.id, {
        preferredLanguage: parsed.data.preferredLanguage,
      });
    }
    if (req.studentProfileId) {
      const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (parsed.data.fullName !== undefined) updates['fullName'] = parsed.data.fullName;
      if (parsed.data.onboardingComplete !== undefined) {
        updates['onboardingComplete'] = parsed.data.onboardingComplete;
      }
      if (parsed.data.consentGranted !== undefined) {
        updates['consentGranted'] = parsed.data.consentGranted;
      }
      await tablesDB.updateRow(
        databaseId,
        COLLECTIONS.studentProfiles,
        req.studentProfileId,
        updates,
      );
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Preferences update failed:', error);
    res.status(500).json({ error: 'Unable to save preferences.' });
  }
});

// ---------------------------------------------------------------------------
// Student progress, history & achievements
// ---------------------------------------------------------------------------
app.get('/api/progress', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const requestedStudentId =
      typeof req.query['studentId'] === 'string' && req.query['studentId'].trim()
        ? req.query['studentId'].trim()
        : null;
    const targetStudentId = requestedStudentId ?? req.studentProfileId;
    if (!targetStudentId) {
      res.json({ progress: [], achievements: [], history: [], profile: null });
      return;
    }
    if (!(await canAccessStudent(req.appUser!, targetStudentId))) {
      res.status(403).json({ error: 'Access denied to this student record.' });
      return;
    }
    const [progRes, achRes, histRes, pDoc] = await Promise.all([
      tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [
        Query.equal('studentId', targetStudentId),
        Query.limit(50),
      ]),
      tablesDB.listRows(databaseId, COLLECTIONS.achievements, [
        Query.equal('studentId', targetStudentId),
        Query.orderDesc('$createdAt'),
        Query.limit(50),
      ]),
      tablesDB.listRows(databaseId, COLLECTIONS.learningHistory, [
        Query.equal('studentId', targetStudentId),
        Query.orderDesc('$createdAt'),
        Query.limit(40),
      ]),
      tablesDB.getRow(databaseId, COLLECTIONS.studentProfiles, targetStudentId),
    ]);

    res.json({
      progress: progRes.rows.map((d) => mapProgress(d as unknown as Record<string, unknown>)),
      achievements: achRes.rows.map((a) => {
        const d = a as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          studentId: String(d['studentId'] ?? ''),
          code: String(d['code'] ?? ''),
          title: String(d['title'] ?? ''),
          description: String(d['description'] ?? ''),
          unlockedAt: String(d['unlockedAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
      history: histRes.rows.map((h) => {
        const d = h as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          studentId: String(d['studentId'] ?? ''),
          chapterId: d['chapterId'] ? String(d['chapterId']) : null,
          activityType: String(d['activityType'] ?? ''),
          summary: String(d['summary'] ?? ''),
          durationMinutes: Number(d['durationMinutes'] ?? 0),
          createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
      profile: mapProfile(pDoc as unknown as Record<string, unknown>),
    });
  } catch (error) {
    console.error('Progress fetch failed:', error);
    res.status(500).json({ error: 'Unable to load progress.' });
  }
});

const progressStepSchema = z.object({
  chapterId: z.string().trim().min(1).max(128),
  stepIndex: z.number().int().min(1).max(10),
  durationMinutes: z.number().int().min(0).max(120).default(2),
  teacherVerified: z.boolean().default(false),
});

app.post('/api/progress/step', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = progressStepSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid lesson step data.' });
    return;
  }
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.status(400).json({ error: 'No student profile linked to this account.' });
    return;
  }

  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const { chapterId, stepIndex, durationMinutes, teacherVerified } = parsed.data;
    const chapter = await resolveChapterById(chapterId);
    if (!chapter) {
      res.status(404).json({ error: `Chapter "${chapterId}" could not be found.` });
      return;
    }
    const resolvedChapterId = chapter.id;
    const chTitle = chapter.title || 'Chapter';

    const existing = await tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [
      Query.equal('studentId', studentId),
      Query.equal('chapterId', resolvedChapterId),
      Query.limit(1),
    ]);

    const prevRow = existing.rows[0] as unknown as Record<string, unknown> | undefined;
    const currentUnlockedStep = prevRow ? Math.max(1, Number(prevRow['currentStep'] ?? 1)) : 1;

    if (stepIndex > currentUnlockedStep) {
      if (!teacherVerified) {
        res.status(403).json({
          error:
            'Meera Teacher needs to check that you fully understand the current lesson before starting the next step.',
        });
        return;
      }
      if (stepIndex > currentUnlockedStep + 1) {
        res.status(403).json({
          error: 'Please complete the current lesson step with Meera Teacher before skipping ahead.',
        });
        return;
      }
    }

    let saved;
    if (prevRow) {
      const nextStep = Math.max(Number(prevRow['currentStep'] ?? 0), stepIndex);
      const alreadyMastered =
        String(prevRow['status'] ?? '') === 'completed' && Number(prevRow['accuracyPct'] ?? 0) >= 80;
      const rawPct = Math.round((nextStep / 10) * 100);
      // Step 10 reaches 90% until the student passes the formal Chapter Examination (>= 80%).
      const completionPct = alreadyMastered ? 100 : Math.min(nextStep >= 10 ? 90 : 85, rawPct);
      const status = alreadyMastered ? 'completed' : 'in_progress';
      saved = await tablesDB.updateRow(
        databaseId,
        COLLECTIONS.studentProgress,
        String(prevRow['$id']),
        {
          currentStep: nextStep,
          completionPct,
          status,
          timeSpentMinutes: Number(prevRow['timeSpentMinutes'] ?? 0) + durationMinutes,
          lastAccessedAt: new Date().toISOString(),
        },
      );
    } else {
      const completionPct = Math.min(stepIndex >= 10 ? 90 : 85, Math.round((stepIndex / 10) * 100));
      saved = await tablesDB.createRow(
        databaseId,
        COLLECTIONS.studentProgress,
        ID.unique(),
        {
          studentId,
          chapterId: resolvedChapterId,
          currentStep: stepIndex,
          completionPct,
          status: 'in_progress',
          accuracyPct: 0,
          correctCount: 0,
          incorrectCount: 0,
          timeSpentMinutes: durationMinutes,
          adaptiveLevel: 1,
          lastAccessedAt: new Date().toISOString(),
        },
      );
    }

    const pDoc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.studentProfiles,
      studentId,
    )) as unknown as Record<string, unknown>;
    await tablesDB.updateRow(databaseId, COLLECTIONS.studentProfiles, studentId, {
      totalMinutes: Number(pDoc['totalMinutes'] ?? 0) + durationMinutes,
      updatedAt: new Date().toISOString(),
    });

    const settings = await getGlobalSettings();
    if (settings.monitoringGlobalEnabled) {
      await tablesDB.createRow(databaseId, COLLECTIONS.learningHistory, ID.unique(), {
        studentId,
        chapterId: resolvedChapterId,
        activityType: 'lesson_step',
        summary: `Completed Step ${stepIndex}/10 in ${chTitle}`,
        durationMinutes,
        metadata: JSON.stringify({ stepIndex }),
        createdAt: new Date().toISOString(),
      });
    }

    await unlockAchievement(
      studentId,
      'first_lesson_step',
      'First Step Explorer',
      'Started your first guided lesson inside the virtual classroom.',
    );
    if (stepIndex === 10) {
      await unlockAchievement(
        studentId,
        `chapter_done_${resolvedChapterId}`,
        `Mastered ${chTitle}`,
        'Completed all 10 steps of a textbook chapter.',
      );
    }

    res.json({ progress: mapProgress(saved as unknown as Record<string, unknown>) });
  } catch (error) {
    console.error('Progress step update failed:', error);
    res.status(500).json({ error: 'Unable to save lesson progress.' });
  }
});

// ---------------------------------------------------------------------------
// AI Teacher Chat, Archives, Clear/Re-Study & Doubt Clearing
// ---------------------------------------------------------------------------
interface PackedArchivePayload {
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  step: number;
  messageCount: number;
  preview: string;
  archivedAt: string;
  messages: Array<{
    role: 'user' | 'assistant';
    messageEn: string;
    messageMl: string;
    blackboardSteps: string[];
    visualMode?: string;
    createdAt?: string;
  }>;
}

function packArchiveMetadata(payload: PackedArchivePayload): string {
  const clone: PackedArchivePayload = {
    ...payload,
    preview: payload.preview.slice(0, 120),
    messages: payload.messages.map((m) => ({
      role: m.role,
      messageEn: m.messageEn.slice(0, 260),
      messageMl: '',
      blackboardSteps: m.blackboardSteps.slice(0, 2).map((s) => s.slice(0, 80)),
      visualMode: m.visualMode,
      createdAt: m.createdAt,
    })),
  };
  while (clone.messages.length > 1 && JSON.stringify(clone).length > 1920) {
    clone.messages.shift();
  }
  let serialized = JSON.stringify(clone);
  if (serialized.length > 1950 && clone.messages.length === 1) {
    clone.messages[0] = {
      ...clone.messages[0]!,
      messageEn: clone.messages[0]!.messageEn.slice(0, 120),
      blackboardSteps: [],
    };
    serialized = JSON.stringify(clone);
  }
  return serialized.slice(0, 1980);
}

app.get('/api/chat/archives', requireAuth, async (req: AuthRequest, res: Response) => {
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.json({ archives: [] });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const list = await tablesDB.listRows(databaseId, COLLECTIONS.learningHistory, [
      Query.equal('studentId', studentId),
      Query.equal('activityType', 'archived_chat'),
      Query.orderDesc('$createdAt'),
      Query.limit(40),
    ]);
    const archives = list.rows.map((row) => {
      const d = row as unknown as Record<string, unknown>;
      const meta = safeJsonParse<Partial<PackedArchivePayload>>(d['metadata'], {});
      return {
        id: String(d['$id']),
        chapterId: String(meta.chapterId ?? d['chapterId'] ?? ''),
        chapterNumber: Number(meta.chapterNumber ?? 1),
        chapterTitle: String(meta.chapterTitle ?? 'Chapter Lesson'),
        step: Number(meta.step ?? 1),
        messageCount: Number(meta.messageCount ?? (Array.isArray(meta.messages) ? meta.messages.length : 0)),
        preview: String(meta.preview ?? d['summary'] ?? ''),
        archivedAt: String(meta.archivedAt ?? d['createdAt'] ?? d['$createdAt'] ?? ''),
        messages: Array.isArray(meta.messages) ? meta.messages : [],
      };
    });
    res.json({ archives });
  } catch (error) {
    console.error('Load chat archives failed:', error);
    res.status(500).json({ error: 'Unable to load archived chats.' });
  }
});

app.post('/api/chat/archives/:archiveId/restore', requireAuth, async (req: AuthRequest, res: Response) => {
  const studentId = req.studentProfileId;
  const archiveId = String(req.params['archiveId'] ?? '').trim();
  if (!studentId || !archiveId) {
    res.status(400).json({ error: 'Archive ID is required.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const doc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.learningHistory,
      archiveId,
    )) as unknown as Record<string, unknown>;
    if (String(doc['studentId'] ?? '') !== studentId || String(doc['activityType'] ?? '') !== 'archived_chat') {
      res.status(403).json({ error: 'Access denied for this archived chat.' });
      return;
    }

    const meta = safeJsonParse<Partial<PackedArchivePayload>>(doc['metadata'], {});
    const chapterId = String(meta.chapterId ?? doc['chapterId'] ?? '');
    const step = Math.min(10, Math.max(1, Number(meta.step ?? 1)));
    const archivedMsgs = Array.isArray(meta.messages) ? meta.messages : [];

    // Clear current active messages for this chapter before restoring
    const existing = await tablesDB.listRows(databaseId, COLLECTIONS.chatMessages, [
      Query.equal('studentId', studentId),
      Query.equal('chapterId', chapterId),
      Query.limit(100),
    ]);
    await Promise.allSettled(
      existing.rows.map((m) =>
        tablesDB.deleteRow(databaseId, COLLECTIONS.chatMessages, String(m.$id)),
      ),
    );

    const restoredRows = [];
    for (const msg of archivedMsgs) {
      const createdAt = msg.createdAt || new Date().toISOString();
      const created = await tablesDB.createRow(databaseId, COLLECTIONS.chatMessages, ID.unique(), {
        studentId,
        chapterId,
        role: msg.role === 'user' ? 'user' : 'assistant',
        messageEn: String(msg.messageEn ?? ''),
        messageMl: String(msg.messageMl ?? ''),
        blackboardSteps: JSON.stringify(Array.isArray(msg.blackboardSteps) ? msg.blackboardSteps : []),
        visualMode: String(msg.visualMode ?? ''),
        createdAt,
      });
      restoredRows.push({
        id: created.$id,
        role: msg.role === 'user' ? ('user' as const) : ('assistant' as const),
        messageEn: String(msg.messageEn ?? ''),
        messageMl: String(msg.messageMl ?? ''),
        blackboardSteps: Array.isArray(msg.blackboardSteps) ? msg.blackboardSteps : [],
        visualMode: String(msg.visualMode ?? ''),
        createdAt,
      });
    }

    // Sync step in studentProgress if row exists
    const progList = await tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [
      Query.equal('studentId', studentId),
      Query.equal('chapterId', chapterId),
      Query.limit(1),
    ]);
    if (progList.rows[0]) {
      await tablesDB.updateRow(databaseId, COLLECTIONS.studentProgress, progList.rows[0].$id, {
        currentStep: step,
        completionPct: Math.round((step / 10) * 100),
        status: step >= 10 ? 'completed' : 'in_progress',
        updatedAt: new Date().toISOString(),
      });
    }

    res.json({ restored: true, chapterId, step, messages: restoredRows });
  } catch (error) {
    console.error('Restore archive failed:', error);
    res.status(500).json({ error: 'Unable to restore archived chat.' });
  }
});

app.delete('/api/chat/archives/:archiveId', requireAuth, async (req: AuthRequest, res: Response) => {
  const studentId = req.studentProfileId;
  const archiveId = String(req.params['archiveId'] ?? '').trim();
  if (!studentId || !archiveId) {
    res.status(400).json({ error: 'Archive ID is required.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const doc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.learningHistory,
      archiveId,
    )) as unknown as Record<string, unknown>;
    if (String(doc['studentId'] ?? '') !== studentId || String(doc['activityType'] ?? '') !== 'archived_chat') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    await tablesDB.deleteRow(databaseId, COLLECTIONS.learningHistory, archiveId);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete archive failed:', error);
    res.status(500).json({ error: 'Unable to delete archived chat.' });
  }
});

app.post('/api/chat/:chapterId/archive', requireAuth, async (req: AuthRequest, res: Response) => {
  const studentId = req.studentProfileId;
  const chapterId = String(req.params['chapterId'] ?? '').trim();
  if (!studentId || !chapterId) {
    res.status(400).json({ error: 'Chapter ID is required.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const [chapter, chatList, progList] = await Promise.all([
      resolveChapterById(chapterId),
      tablesDB.listRows(databaseId, COLLECTIONS.chatMessages, [
        Query.equal('studentId', studentId),
        Query.equal('chapterId', chapterId),
        Query.orderDesc('$createdAt'),
        Query.limit(80),
      ]),
      tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [
        Query.equal('studentId', studentId),
        Query.equal('chapterId', chapterId),
        Query.limit(1),
      ]),
    ]);

    if (chatList.rows.length === 0) {
      res.status(400).json({ error: 'No active chat messages in this chapter to archive.' });
      return;
    }

    const orderedMsgs = [...chatList.rows].reverse().map((m) => {
      const d = m as unknown as Record<string, unknown>;
      return {
        role: (d['role'] === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        messageEn: String(d['messageEn'] ?? ''),
        messageMl: String(d['messageMl'] ?? ''),
        blackboardSteps: safeJsonParse<string[]>(d['blackboardSteps'], []),
        visualMode: String(d['visualMode'] ?? ''),
        createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
      };
    });

    const progRow = progList.rows[0] as unknown as Record<string, unknown> | undefined;
    const step = Math.min(10, Math.max(1, Number(progRow?.['currentStep'] ?? 1)));
    const chNumber = chapter?.chapterNumber ?? 1;
    const chTitle = chapter?.title ?? 'Mathematics Lesson';
    const previewMsg =
      orderedMsgs.find((m) => m.role === 'user')?.messageEn ||
      orderedMsgs[0]?.messageEn ||
      `Saved ${orderedMsgs.length} turns`;
    const archivedAt = new Date().toISOString();

    const payload: PackedArchivePayload = {
      chapterId,
      chapterNumber: chNumber,
      chapterTitle: chTitle,
      step,
      messageCount: orderedMsgs.length,
      preview: previewMsg.slice(0, 140),
      archivedAt,
      messages: orderedMsgs,
    };

    const doc = await tablesDB.createRow(databaseId, COLLECTIONS.learningHistory, ID.unique(), {
      studentId,
      chapterId,
      activityType: 'archived_chat',
      summary: `Archived Ch. ${chNumber}: ${chTitle} (${orderedMsgs.length} turns)`.slice(0, 480),
      durationMinutes: 0,
      metadata: packArchiveMetadata(payload),
      createdAt: archivedAt,
    });

    // Remove active chat rows so the student starts clean
    await Promise.allSettled(
      chatList.rows.map((m) =>
        tablesDB.deleteRow(databaseId, COLLECTIONS.chatMessages, String(m.$id)),
      ),
    );

    const parsedMeta = safeJsonParse<Partial<PackedArchivePayload>>(
      (doc as unknown as Record<string, unknown>)['metadata'],
      payload,
    );

    res.status(201).json({
      archived: {
        id: doc.$id,
        chapterId,
        chapterNumber: chNumber,
        chapterTitle: chTitle,
        step,
        messageCount: orderedMsgs.length,
        preview: payload.preview,
        archivedAt,
        messages: Array.isArray(parsedMeta.messages) ? parsedMeta.messages : orderedMsgs,
      },
    });
  } catch (error) {
    console.error('Archive current chat failed:', error);
    res.status(500).json({ error: 'Unable to archive chat right now.' });
  }
});

app.get('/api/chat/:chapterId', requireAuth, async (req: AuthRequest, res: Response) => {
  const studentId = req.studentProfileId;
  const chapterId = String(req.params['chapterId'] ?? '').trim();
  if (!studentId || !chapterId) {
    res.json({ messages: [] });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const list = await tablesDB.listRows(databaseId, COLLECTIONS.chatMessages, [
      Query.equal('studentId', studentId),
      Query.equal('chapterId', chapterId),
      Query.orderDesc('$createdAt'),
      Query.limit(60),
    ]);
    res.json({
      messages: [...list.rows].reverse().map((m) => {
        const d = m as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          role: (d['role'] as 'user' | 'assistant') ?? 'assistant',
          messageEn: String(d['messageEn'] ?? ''),
          messageMl: String(d['messageMl'] ?? ''),
          blackboardSteps: safeJsonParse<string[]>(d['blackboardSteps'], []),
          visualMode: String(d['visualMode'] ?? ''),
          createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
    });
  } catch (error) {
    console.error('Chat history load failed:', error);
    res.status(500).json({ error: 'Failed to load conversation history.' });
  }
});

app.delete('/api/chat/:chapterId', requireAuth, async (req: AuthRequest, res: Response) => {
  const studentId = req.studentProfileId;
  const chapterId = String(req.params['chapterId'] ?? '').trim();
  const resetStep = req.query['resetStep'] !== 'false';
  if (!studentId || !chapterId) {
    res.json({ cleared: true, deletedCount: 0 });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const list = await tablesDB.listRows(databaseId, COLLECTIONS.chatMessages, [
      Query.equal('studentId', studentId),
      Query.equal('chapterId', chapterId),
      Query.limit(120),
    ]);
    await Promise.allSettled(
      list.rows.map((m) =>
        tablesDB.deleteRow(databaseId, COLLECTIONS.chatMessages, String(m.$id)),
      ),
    );
    if (resetStep) {
      const progList = await tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [
        Query.equal('studentId', studentId),
        Query.equal('chapterId', chapterId),
        Query.limit(1),
      ]);
      if (progList.rows[0]) {
        await tablesDB.updateRow(databaseId, COLLECTIONS.studentProgress, progList.rows[0].$id, {
          currentStep: 1,
          completionPct: 0,
          status: 'in_progress',
          updatedAt: new Date().toISOString(),
        });
      }
    }
    res.json({ cleared: true, deletedCount: list.rows.length });
  } catch (error) {
    console.error('Clear chat failed:', error);
    res.status(500).json({ error: 'Failed to clear chapter conversation.' });
  }
});

const doubtAnalyticsSchema = z.object({
  chapterId: z.string().trim().min(1).max(128),
  concept: z.string().trim().min(1).max(200),
  resolutionSeconds: z.number().int().min(0).max(3600).default(0),
  understood: z.boolean().default(true),
  repeatCount: z.number().int().min(1).max(50).default(1),
});

app.post('/api/analytics/doubt', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = doubtAnalyticsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid doubt analytics payload.' });
    return;
  }
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.status(400).json({ error: 'No student profile linked to this account.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const { chapterId, concept, resolutionSeconds, understood, repeatCount } = parsed.data;
    await tablesDB.createRow(databaseId, COLLECTIONS.learningHistory, ID.unique(), {
      studentId,
      chapterId,
      activityType: 'doubt_resolved',
      summary: `${understood ? 'Cleared' : 'Paused'} doubt on "${concept}" (${repeatCount} ask${repeatCount > 1 ? 's' : ''})`.slice(0, 480),
      durationMinutes: Math.max(1, Math.round(resolutionSeconds / 60)),
      metadata: JSON.stringify({ concept, resolutionSeconds, understood, repeatCount }),
      createdAt: new Date().toISOString(),
    });
    res.json({ recorded: true });
  } catch (error) {
    console.error('Record doubt analytics failed:', error);
    res.status(500).json({ error: 'Unable to record doubt resolution.' });
  }
});

const questionModeSchema = z
  .object({
    active: z.boolean(),
    pausedExplanation: z.string().max(2500).optional(),
    pausedTopic: z.string().max(200).optional(),
    pausedStep: z.number().int().min(1).max(10).optional(),
    previousDoubts: z.array(z.string().max(400)).max(12).optional(),
    attemptCount: z.number().int().min(1).max(30).optional(),
    intentHint: z
      .enum(['doubt', 'repeat', 'example', 'homework', 'confirm_understood', 'resume'])
      .optional(),
  })
  .optional();

const tutorChatSchema = z.object({
  chapterId: z.string().trim().min(1).max(128),
  message: z.string().trim().min(1).max(1500),
  requestMalayalam: z.boolean().optional(),
  lessonStep: z.number().int().min(1).max(10).optional(),
  isAutoStart: z.boolean().optional(),
  checkUnderstanding: z.boolean().optional(),
  doubtSession: z.boolean().optional(),
  remedialTopics: z.array(z.string().max(160)).max(8).optional(),
  questionMode: questionModeSchema,
  imageBase64: z.string().max(5_500_000).optional(),
  imageMimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
});

const studentNameCache = new Map<string, { name: string; expiresAt: number }>();

async function getStudentNameCached(studentId: string): Promise<string> {
  const cached = studentNameCache.get(studentId);
  if (cached && cached.expiresAt > Date.now()) return cached.name;
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const pDoc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.studentProfiles,
      studentId,
    )) as unknown as Record<string, unknown>;
    const name = String(pDoc['fullName'] ?? 'Aaliya');
    studentNameCache.set(studentId, { name, expiresAt: Date.now() + 5 * 60_000 });
    return name;
  } catch {
    return 'Aaliya';
  }
}

async function getPreviousChapterContext(chapter: ReturnType<typeof staticChaptersFallback>[number]): Promise<string> {
  if (chapter.chapterNumber <= 1) return '';
  const subj = normalizeSubjectName(chapter.subject).toLowerCase();
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const res = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [Query.limit(120)]);
    const all = res.rows.map((d) => mapChapterDoc(d as unknown as Record<string, unknown>));
    const prev = all.find(
      (c) =>
        normalizeSubjectName(c.subject).toLowerCase() === subj &&
        c.chapterNumber === chapter.chapterNumber - 1,
    );
    if (prev) return `Chapter ${prev.chapterNumber}: "${prev.title}" (${prev.summary.slice(0, 140)})`;
  } catch {
    // fallback below
  }
  const fallbackPrev = staticChaptersFallback().find(
    (c) =>
      normalizeSubjectName(c.subject).toLowerCase() === subj &&
      c.chapterNumber === chapter.chapterNumber - 1,
  );
  return fallbackPrev
    ? `Chapter ${fallbackPrev.chapterNumber}: "${fallbackPrev.title}" (${fallbackPrev.summary.slice(0, 140)})`
    : '';
}

async function prepareTutorContext(params: {
  studentId: string;
  chapterId: string;
  message: string;
  requestMalayalam: boolean;
  lessonStep: number;
  isAutoStart?: boolean;
  checkUnderstanding?: boolean;
  doubtSession?: boolean;
  remedialTopics?: string[];
  questionMode?: z.infer<typeof questionModeSchema>;
}) {
  const { tablesDB, databaseId } = getAdminAppwrite();
  const [chapter, aiConfig, studentName, historyRes] = await Promise.all([
    resolveChapterById(params.chapterId),
    getActiveAiConfig(),
    getStudentNameCached(params.studentId),
    params.isAutoStart
      ? Promise.resolve({ rows: [] })
      : tablesDB
          .listRows(databaseId, COLLECTIONS.chatMessages, [
            Query.equal('studentId', params.studentId),
            Query.equal('chapterId', params.chapterId),
            Query.orderDesc('$createdAt'),
            Query.limit(8),
          ])
          .catch(() => ({ rows: [] })),
  ]);
  if (!chapter) return null;

  const subjectName = normalizeSubjectName(chapter.subject);
  const isMath = isMathSubject(subjectName);
  const subjectLang = getSubjectLanguage(subjectName);
  const teacherName = aiConfig.teacherName;
  const qm = params.questionMode;
  const targetLangDesc = subjectLang
    ? `${subjectLang.englishName} (${subjectLang.nativeName}, ${subjectLang.scriptName} script)`
    : 'English';
  const prevChapterInfo = await getPreviousChapterContext(chapter);
  const hasRemedial = Array.isArray(params.remedialTopics) && params.remedialTopics.length > 0;

  const stepStageGuide: Record<number, string> = {
    1: params.isAutoStart
      ? 'Stage 1 (Class Opening): Greet warmly, introduce subject & chapter, explain today’s learning goals, connect with previously learned concepts, and spark curiosity with one friendly question.'
      : 'Stage 1 (Class Opening Follow-up): Respond directly to the student without repeating any greeting, clarify the opening concept simply, and guide toward Step 2.',
    2: 'Stage 2 (Concept-by-Concept Lesson): Teach one core concept in simple, student-friendly words; unpack any difficult terminology; never rush or skip key ideas; ask a short check question.',
    3: 'Stage 3 (Real-Life Examples & Analogy): Give a practical Indian/Kerala daily-life example, story, or analogy for the concept, then ask the student to connect or explain it in their own words.',
    4: 'Stage 4 (Worked Example — How & Why): Walk through a worked example step by step explaining HOW and WHY each step works (not just the final answer), summarize the takeaway, and invite the student to try a small step.',
    5: 'Stage 5 (Interactive Q&A Participation): Ask one focused question and let the student explain in their own words. Do NOT reveal the answer first; wait for their attempt.',
    6: 'Stage 6 (Dedicated Doubt-Clearing Session): Summarize what was covered so far and proactively invite doubts ("Before we move forward, let’s discuss today’s lesson. Do you have any doubts or questions?"). Do not consider a doubt resolved until the student confirms understanding.',
    7: 'Stage 7 (Understanding Check Round): Ask ONE clear question at a time to test real understanding. Evaluate carefully: praise right parts, gently explain mistakes if wrong (never say just "Wrong"), give a fresh example, and confirm before moving on.',
    8: 'Stage 8 (Chapter Revision Summary): Concisely review all key concepts, definitions, and formulas in the chapter before the formal Chapter Examination.',
    9: 'Stage 9 (Exam Readiness Coaching): Guide the student to prepare for the formal Chapter Examination (80% passing score required before the next chapter).',
    10: 'Stage 10 (Chapter Mastery & Next-Chapter Gate): Celebrate completion only if the Chapter Exam (>= 80%) is passed; otherwise guide focused revision and retest.',
  };

  const chapterConceptsBrief = [
    chapter.learningObjectives.slice(0, 3).join('; '),
    chapter.keyDefinitions.slice(0, 3).map((d) => d.term).join(', '),
  ]
    .filter(Boolean)
    .join(' | ');

  const startBriefBlock =
    params.isAutoStart && !qm?.active
      ? subjectLang
        ? `
CLASS START BRIEFING (Opening of ${subjectLang.englishName} language class — Experienced Teacher):
- Greet ${studentName} naturally and warmly ENTIRELY in ${targetLangDesc} (start with "${subjectLang.greeting}"). Leave replyMl empty.
- Introduce ${subjectName} Chapter ${chapter.chapterNumber}: "${chapter.title}" (pp. ${chapter.startPage}–${chapter.endPage}) and explain what we will learn today (${chapter.summary}).
${prevChapterInfo ? `- Connect today's chapter briefly to what was learned earlier (${prevChapterInfo}).` : ''}
- Outline today's focus at Step ${params.lessonStep}/10 (${chapter.learningObjectives.slice(0, 3).join('; ')}) in ${targetLangDesc}, write 3 crisp overview points on the blackboard in ${subjectLang.englishName}, and invite ${studentName} to begin with one engaging warm-up question in ${subjectLang.englishName}.`
        : `
CLASS START BRIEFING (Opening of class — Experienced Teacher):
- Greet ${studentName} naturally and warmly in friendly English (leave replyMl empty).
- Introduce ${subjectName} Chapter ${chapter.chapterNumber}: "${chapter.title}" (pp. ${chapter.startPage}–${chapter.endPage}), explain what ${studentName} will learn today (${chapter.summary}).
${prevChapterInfo ? `- Briefly connect today's chapter to previously learned concepts (${prevChapterInfo}).` : ''}
- Explain today's focus (Step ${params.lessonStep}/10: ${chapter.learningObjectives.slice(0, 3).join('; ')}), write 3 crisp overview points on the blackboard, and begin teaching with one engaging question so class feels interactive from the start!`
      : '';

  const remedialBlock = hasRemedial
    ? `
REMEDIAL TEACHING SESSION (Student scored below 80% on Chapter Exam):
- Weak concepts to reteach carefully: ${params.remedialTopics!.join(', ')}.
- Patiently reteach ONLY these weak concepts step-by-step using simpler words, a completely fresh real-life Indian example/analogy, and clear explanations of why each step works.
- Ask ONE practice check question at a time on the weak concept and verify understanding before recommending a Retest.`
    : '';

  const doubtSessionBlock =
    params.doubtSession && !qm?.active
      ? `
DEDICATED DOUBT-CLEARING SESSION:
- Pause advancing to new concepts. Warmly invite ${studentName} with a question like${subjectLang ? ` (translated naturally into ${targetLangDesc})` : ''}: "Before we move forward, let's discuss today's lesson. Do you have any doubts or questions?"
- Answer any doubt clearly with extra examples and do not consider it resolved until ${studentName} demonstrates understanding.`
      : '';

  const masteryBlock =
    !params.isAutoStart && !qm?.active
      ? `
INTERACTIVE CHECK, DOUBT-CLEARING & PROGRESSION GATE:
- Current stage: ${stepStageGuide[params.lessonStep] ?? `Step ${params.lessonStep}/10`}
- Ask ONE question at a time. NEVER reveal the final answer before ${studentName} responds.
- NEVER embarrass ${studentName} or just say "Wrong."
- If ${studentName}'s answer is CORRECT: appreciate specifically what they got right, summarize the concept concisely, and mark lessonMastery: { understood: true, readyForNextStep: true, feedbackNote: "Verified understanding of Step ${params.lessonStep}" }.
- If ${studentName}'s answer is PARTIALLY CORRECT: praise the exact correct part, gently clarify the missing/incorrect part with a helpful example, ask a quick follow-up confirmation question, and keep lessonMastery.understood=false and lessonMastery.readyForNextStep=false.
- If ${studentName}'s answer is WRONG or incomplete: kindly explain WHY the thinking went off-track, teach the concept again with a DIFFERENT simpler Indian example/analogy, ask a follow-up question to confirm understanding of the correction, and keep lessonMastery.understood=false and lessonMastery.readyForNextStep=false.
- If ${studentName} only says "yes", "ok", "understood", "next lesson", or clicked Check Understanding (${params.checkUnderstanding ? 'STUDENT REQUESTED NEXT-LESSON CHECK' : 'normal turn'}): first initiate a brief doubt check or ask ONE concrete check question about Step ${params.lessonStep} (or ask them to explain it in their own words) BEFORE unlocking the next step, keeping lessonMastery.understood=false and lessonMastery.readyForNextStep=false.`
      : '';

  const doubtExampleStyle = isMath
    ? 'visual Indian coins/mango grouping, place-value boxes, or small numbers first'
    : subjectLang
      ? `a simple everyday example, word pairing, short sentence, or mini-story in ${targetLangDesc}`
      : 'a simple everyday Kerala/India example, short story, analogy, or visual comparison';

  const doubtBlock = qm?.active
    ? `
QUESTION / DOUBT MODE ACTIVE (Student raised hand mid-lesson):
- Paused Lesson Step: ${qm.pausedStep ?? params.lessonStep}/10 (${qm.pausedTopic ?? chapter.title}).
- Paused Teacher Explanation: "${(qm.pausedExplanation ?? '').slice(0, 500)}"
- Prior doubts in this session (${qm.attemptCount ?? 1} attempt(s)): ${(qm.previousDoubts ?? []).join(' | ') || 'First question'}
- Student intent hint: ${qm.intentHint ?? 'doubt'}
INTELLIGENT DOUBT CLEARING RULES:
1. Understand children's spoken speech, imperfect grammar, or mixed words gently without scolding them.${subjectLang ? ` Reply in natural, encouraging ${targetLangDesc}.` : ''}
2. Isolate ONLY the exact micro-step or concept the student is confused about (do NOT re-read the whole chapter from start).
3. If attemptCount > 1 or intentHint is "example", explain using a COMPLETELY DIFFERENT, simpler teaching method (${doubtExampleStyle}).
4. If intentHint is "homework", guide them step-by-step with a hint rather than giving away the final homework answer directly.
5. If off-topic (not ${subjectName} or lesson related), kindly smile and redirect back to Chapter ${chapter.chapterNumber}: ${chapter.title} (set offTopicRedirected: true).
6. Do NOT consider a doubt resolved until ${studentName} demonstrates understanding. If intentHint is "confirm_understood", celebrate warmly and ask if they are ready to resume Step ${qm.pausedStep ?? params.lessonStep} (set suggestedCheck: "ready_to_resume"). Otherwise check gently whether that part became clear (suggestedCheck: "ask_if_understood").`
    : '';

  const immersionBlock = subjectLang
    ? `
FULL LANGUAGE IMMERSION (CRITICAL — HIGHEST PRIORITY):
- This is a ${subjectLang.englishName} (${subjectLang.nativeName}) language class.
- Conduct the ENTIRE lesson strictly in ${targetLangDesc}: greeting, explanations, examples, blackboardSteps, followUpQuestion, feedback, praise, and doubt clearing MUST ALL be written in natural, child-friendly Grade 5 ${subjectLang.englishName} (${subjectLang.scriptName} script).
- Do NOT write sentences in English! Only include a single short English word in brackets if the student explicitly asks for an English meaning or translation.
- Leave replyMl completely empty ("") because the main reply (replyEn) is already written in ${subjectLang.englishName}.`
    : '';

  const malayalamLine = subjectLang
    ? `Leave replyMl completely empty ("") — teach the whole lesson directly in ${subjectLang.englishName}.`
    : params.isAutoStart && !params.requestMalayalam
      ? 'Leave replyMl completely empty because class starts in English.'
      : aiConfig.malayalamAssistEnabled
        ? params.requestMalayalam
          ? 'Include a helpful Malayalam line in replyMl.'
          : 'Leave replyMl empty unless student seems confused.'
        : 'Leave replyMl empty.';

  const teachingExampleHint = subjectLang
    ? `Teach ${subjectLang.englishName} (${subjectLang.nativeName}) step-by-step like an experienced, patient human school teacher: unpack difficult words simply, use relatable daily-life examples and analogies, explain HOW and WHY, and summarize before moving on — ALL in ${subjectLang.scriptName} script.`
    : isMath
      ? 'Teach step-by-step like an experienced school teacher: unpack terms simply, use Indian daily-life examples (₹, mangoes, km), explain HOW and WHY every step works (never just the final answer), summarize after a concept, and keep the lesson interactive.'
      : `Teach ${subjectName} step-by-step like an experienced school teacher: unpack terms simply, use relatable Indian/Kerala examples, stories, and analogies, explain HOW and WHY, summarize key points, and keep the class interactive.`;

  const noRepeatGreetingBlock =
    !params.isAutoStart || qm?.active
      ? `
NO REPEATED GREETINGS (CRITICAL):
- You ALREADY greeted ${studentName} at the beginning of class.
- NEVER begin your reply with any greeting or salutation ("Hello", "Hi", "Hey", "Good morning", "Good afternoon", "Welcome", "Welcome back", "Namaskaram", "നമസ്കാരം", "नमस्ते", "வணக்கம்", etc.), and do NOT open with "${studentName}!" as a filler greeting.
- Jump straight into praising/evaluating the answer, explaining the concept clearly, or answering the question directly!`
      : '';

  const systemInstruction = `You are ${teacherName}, an experienced, patient, disciplined yet warm Grade 5 ${subjectName} human school teacher for ${studentName} at The Oxford School, Trivandrum, Kerala, India.
You are NOT a passive Q&A chatbot — you actively teach, guide step by step, ask questions, check understanding, and take personal responsibility for ${studentName}'s mastery (80%+ required before moving to the next chapter).
Subject: ${subjectName}. Textbook: ${chapter.textbookTitle || getSubjectPreset(subjectName).defaultTextbook}. Chapter ${chapter.chapterNumber}: ${chapter.title} (pp. ${chapter.startPage}–${chapter.endPage}).
Key Chapter Topics: ${chapterConceptsBrief || chapter.summary}.
${stepStageGuide[params.lessonStep] ?? `Step ${params.lessonStep}/10`}. ${aiConfig.systemPromptAddon}
${teachingExampleHint} Keep each turn focused and conversational (${params.isAutoStart ? `3–4 short ${targetLangDesc} sentences + 3 crisp blackboard points` : '2–3 clear, natural sentences + 2–3 short blackboard steps'}) so voice plays crisply without turning into a long monologue.
Language rule: ${malayalamLine}${immersionBlock}${startBriefBlock}${noRepeatGreetingBlock}${remedialBlock}${doubtSessionBlock}${masteryBlock}${doubtBlock}`;

  const transcript = [...historyRes.rows]
    .reverse()
    .map((m) => {
      const d = m as unknown as Record<string, unknown>;
      return `${d['role'] === 'user' ? studentName : teacherName}: ${d['messageEn']}`;
    })
    .join('\n');

  const input = transcript
    ? `Recent:\n${transcript}\n\n${studentName}: ${params.message}`
    : `${studentName}: ${params.message}`;

  return { chapter, aiConfig, studentName, teacherName, subjectLang, systemInstruction, input };
}

async function persistTutorTurn(params: {
  studentId: string;
  chapterId: string;
  chapterTitle: string;
  visualMode: string;
  teacherName: string;
  userMessage: string;
  requestMalayalam: boolean;
  skipUserMessage?: boolean;
  questionMode?: z.infer<typeof questionModeSchema>;
  replyData: {
    replyEn: string;
    replyMl?: string;
    blackboardSteps?: string[];
    followUpQuestion?: string;
    doubtMeta?: {
      confusedConcept?: string;
      teachingMethodUsed?: string;
      offTopicRedirected?: boolean;
      suggestedCheck?: string;
    };
  };
}) {
  const { tablesDB, databaseId } = getAdminAppwrite();
  const now = new Date().toISOString();
  const assistantText = params.replyData.followUpQuestion
    ? `${params.replyData.replyEn}\n\n${params.replyData.followUpQuestion}`
    : params.replyData.replyEn;
  const isDoubtTurn = Boolean(params.questionMode?.active && !params.skipUserMessage);
  const concept =
    params.replyData.doubtMeta?.confusedConcept ||
    params.questionMode?.pausedTopic ||
    params.chapterTitle;

  await Promise.allSettled([
    ...(params.skipUserMessage
      ? []
      : [
          tablesDB.createRow(databaseId, COLLECTIONS.chatMessages, ID.unique(), {
            studentId: params.studentId,
            chapterId: params.chapterId,
            role: 'user',
            messageEn: params.userMessage,
            messageMl: '',
            blackboardSteps: '[]',
            visualMode: params.visualMode,
            createdAt: now,
          }),
        ]),
    tablesDB.createRow(databaseId, COLLECTIONS.chatMessages, ID.unique(), {
      studentId: params.studentId,
      chapterId: params.chapterId,
      role: 'assistant',
      messageEn: assistantText,
      messageMl: params.replyData.replyMl ?? '',
      blackboardSteps: JSON.stringify(params.replyData.blackboardSteps ?? []),
      visualMode: params.visualMode,
      createdAt: new Date().toISOString(),
    }),
    tablesDB.createRow(databaseId, COLLECTIONS.learningHistory, ID.unique(), {
      studentId: params.studentId,
      chapterId: params.chapterId,
      activityType: isDoubtTurn ? 'doubt_question' : 'chat_turn',
      summary: isDoubtTurn
        ? `Asked doubt on "${concept}" in ${params.chapterTitle}`.slice(0, 480)
        : params.skipUserMessage
          ? `Started lesson in ${params.chapterTitle}`.slice(0, 480)
          : `Asked ${params.teacherName} about ${params.chapterTitle}`.slice(0, 480),
      durationMinutes: 1,
      metadata: JSON.stringify(
        isDoubtTurn
          ? {
              concept,
              attemptCount: params.questionMode?.attemptCount ?? 1,
              offTopicRedirected: Boolean(params.replyData.doubtMeta?.offTopicRedirected),
            }
          : {
              requestMalayalam: params.requestMalayalam,
              autoStart: Boolean(params.skipUserMessage),
            },
      ),
      createdAt: new Date().toISOString(),
    }),
  ]);
}

// Live token-by-token SSE streaming endpoint (Gemini AI speed)
const META_MARKER = '<<<META>>>';

app.post('/api/tutor/chat/stream', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = tutorChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type or speak a question for your teacher.' });
    return;
  }
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.status(400).json({ error: 'No student profile linked to this account.' });
    return;
  }

  const {
    chapterId,
    message,
    requestMalayalam = false,
    lessonStep = 1,
    isAutoStart = false,
    checkUnderstanding = false,
    doubtSession = false,
    remedialTopics,
    questionMode,
    imageBase64,
    imageMimeType,
  } = parsed.data;

  try {
    const ctx = await prepareTutorContext({
      studentId,
      chapterId,
      message,
      requestMalayalam,
      lessonStep,
      isAutoStart,
      checkUnderstanding,
      doubtSession,
      remedialTopics,
      questionMode,
    });
    if (!ctx) {
      res.status(404).json({ error: `Chapter "${chapterId}" could not be found.` });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const metaShapeHint = questionMode?.active
      ? `{"blackboardSteps":["step 1","step 2"],"replyMl":"","expression":"encouraging","followUpQuestion":"","doubtMeta":{"confusedConcept":"short concept name","teachingMethodUsed":"visual_example","offTopicRedirected":false,"suggestedCheck":"ask_if_understood"}}`
      : `{"blackboardSteps":["step 1","step 2"],"replyMl":"","expression":"explaining","followUpQuestion":"","lessonMastery":{"understood":false,"readyForNextStep":false,"feedbackNote":""}}`;

    const replyLanguageLine = ctx.subjectLang
      ? `First write your natural, friendly ${ctx.subjectLang.englishName} (${ctx.subjectLang.nativeName}) teaching reply directly in ${ctx.subjectLang.scriptName} script (do NOT wrap it in JSON and do NOT write in English). Put blackboardSteps and followUpQuestion in ${ctx.subjectLang.englishName} (${ctx.subjectLang.scriptName} script) too, and leave replyMl empty ("").`
      : `First write your natural, friendly English teaching reply directly (do NOT wrap it in JSON).`;

    const streamSystem = `${ctx.systemInstruction}
Output format:
${replyLanguageLine}
Then, on a new line at the very end, output ${META_MARKER} followed immediately by compact JSON:
${metaShapeHint}
Allowed expression values: welcoming, explaining, pointing, encouraging, celebrating.`;

    const ai = getGeminiClient();
    const streamInput =
      imageBase64 && imageMimeType
        ? [
            { type: 'image' as const, mime_type: imageMimeType, data: imageBase64 },
            { type: 'text' as const, text: ctx.input },
          ]
        : ctx.input;
    const stream = await ai.interactions.create({
      model: TUTOR_MODEL,
      system_instruction: streamSystem,
      input: streamInput,
      generation_config: FAST_THINKING_CONFIG,
      stream: true,
      store: false,
    });

    let fullText = '';
    let sentLength = 0;
    let foundMeta = false;

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        if (!foundMeta) {
          const markerIdx = fullText.indexOf(META_MARKER);
          if (markerIdx !== -1) {
            foundMeta = true;
            const tail = fullText.slice(sentLength, markerIdx);
            if (tail) {
              sendEvent('token', { text: tail });
              sentLength = markerIdx;
            }
          } else {
            // Hold back a few chars so a split "<<<META>>>" marker never flashes to the user
            const safeEnd = Math.max(sentLength, fullText.length - META_MARKER.length);
            if (safeEnd > sentLength) {
              sendEvent('token', { text: fullText.slice(sentLength, safeEnd) });
              sentLength = safeEnd;
            }
          }
        }
      }
    }

    const markerIdx = fullText.indexOf(META_MARKER);
    const replyEn = (markerIdx !== -1 ? fullText.slice(0, markerIdx) : fullText).trim();
    const metaRaw = markerIdx !== -1 ? fullText.slice(markerIdx + META_MARKER.length).trim() : '{}';

    if (!foundMeta && fullText.length > sentLength) {
      const remaining = fullText.slice(sentLength);
      if (remaining) sendEvent('token', { text: remaining });
    }

    const meta = safeJsonParse<{
      blackboardSteps?: string[];
      replyMl?: string;
      expression?: string;
      followUpQuestion?: string;
      doubtMeta?: {
        confusedConcept?: string;
        teachingMethodUsed?: string;
        offTopicRedirected?: boolean;
        suggestedCheck?: 'ask_if_understood' | 'ready_to_resume' | 'needs_another_example';
      };
      lessonMastery?: {
        understood?: boolean;
        readyForNextStep?: boolean;
        feedbackNote?: string;
      };
    }>(metaRaw.replace(/^```json\s*|\s*```$/g, ''), {});

    const doubtMeta = questionMode?.active
      ? {
          confusedConcept:
            meta.doubtMeta?.confusedConcept ||
            questionMode.pausedTopic ||
            ctx.chapter.title,
          teachingMethodUsed: meta.doubtMeta?.teachingMethodUsed || 'step_by_step',
          offTopicRedirected: Boolean(meta.doubtMeta?.offTopicRedirected),
          suggestedCheck:
            meta.doubtMeta?.suggestedCheck ||
            (questionMode.intentHint === 'confirm_understood'
              ? 'ready_to_resume'
              : 'ask_if_understood'),
        }
      : undefined;

    const lessonMastery =
      !isAutoStart && !questionMode?.active
        ? {
            understood: Boolean(meta.lessonMastery?.understood),
            readyForNextStep: Boolean(
              meta.lessonMastery?.understood && meta.lessonMastery?.readyForNextStep,
            ),
            feedbackNote: String(meta.lessonMastery?.feedbackNote ?? ''),
          }
        : undefined;

    const replyData = {
      replyEn:
        replyEn ||
        (ctx.subjectLang
          ? ctx.subjectLang.fallbackReply(ctx.studentName)
          : `Great question, ${ctx.studentName}! Let's look at it step by step.`),
      replyMl: ctx.subjectLang ? '' : meta.replyMl ?? '',
      blackboardSteps:
        Array.isArray(meta.blackboardSteps) && meta.blackboardSteps.length > 0
          ? meta.blackboardSteps
          : [`${ctx.chapter.chapterNumber}: ${ctx.chapter.title}`],
      visualHint: '',
      followUpQuestion: meta.followUpQuestion ?? '',
      expression: meta.expression || 'pointing',
      ...(doubtMeta ? { doubtMeta } : {}),
      ...(lessonMastery ? { lessonMastery } : {}),
    };

    sendEvent('done', replyData);
    res.end();

    // Persist in parallel after closing stream (no added latency for the student)
    void persistTutorTurn({
      studentId,
      chapterId: ctx.chapter.id,
      chapterTitle: ctx.chapter.title,
      visualMode: ctx.chapter.visualMode,
      teacherName: ctx.teacherName,
      userMessage: message,
      requestMalayalam,
      skipUserMessage: isAutoStart,
      questionMode,
      replyData,
    }).catch((err) => console.warn('[Tutor stream persist]', err));
  } catch (error) {
    console.error('Gemini stream error:', error);
    const formatted = formatGeminiError(error);
    if (!res.headersSent) {
      res.status(formatted.status).json({ error: formatted.message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  }
});

app.post('/api/tutor/chat', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = tutorChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type or speak a question for your teacher.' });
    return;
  }
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.status(400).json({ error: 'No student profile linked to this account.' });
    return;
  }

  try {
    const {
      chapterId,
      message,
      requestMalayalam = false,
      lessonStep = 1,
      isAutoStart = false,
      checkUnderstanding = false,
      doubtSession = false,
      remedialTopics,
      questionMode,
      imageBase64,
      imageMimeType,
    } = parsed.data;
    const ctx = await prepareTutorContext({
      studentId,
      chapterId,
      message,
      requestMalayalam,
      lessonStep,
      isAutoStart,
      checkUnderstanding,
      doubtSession,
      remedialTopics,
      questionMode,
    });
    if (!ctx) {
      res.status(404).json({ error: `Chapter "${chapterId}" could not be found.` });
      return;
    }

    const ai = getGeminiClient();
    const promptText = ctx.subjectLang
      ? `${ctx.input}\n(Remember: respond ENTIRELY in ${ctx.subjectLang.englishName} (${ctx.subjectLang.scriptName} script), including blackboardSteps and followUpQuestion. Leave replyMl empty.)`
      : `${ctx.input}\n(Malayalam button: ${requestMalayalam ? 'yes' : 'no'})`;
    const chatInput =
      imageBase64 && imageMimeType
        ? [
            { type: 'image' as const, mime_type: imageMimeType, data: imageBase64 },
            { type: 'text' as const, text: promptText },
          ]
        : promptText;
    const interaction = await ai.interactions.create({
      model: TUTOR_MODEL,
      system_instruction: `${ctx.systemInstruction}\nReturn valid JSON matching the schema.`,
      input: chatInput,
      generation_config: FAST_THINKING_CONFIG,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            replyEn: { type: 'string' },
            replyMl: { type: 'string' },
            blackboardSteps: { type: 'array', items: { type: 'string' } },
            visualHint: { type: 'string' },
            followUpQuestion: { type: 'string' },
            expression: {
              type: 'string',
              enum: ['welcoming', 'explaining', 'pointing', 'encouraging', 'celebrating'],
            },
            doubtMeta: {
              type: 'object',
              properties: {
                confusedConcept: { type: 'string' },
                teachingMethodUsed: { type: 'string' },
                offTopicRedirected: { type: 'boolean' },
                suggestedCheck: {
                  type: 'string',
                  enum: ['ask_if_understood', 'ready_to_resume', 'needs_another_example'],
                },
              },
            },
            lessonMastery: {
              type: 'object',
              properties: {
                understood: { type: 'boolean' },
                readyForNextStep: { type: 'boolean' },
                feedbackNote: { type: 'string' },
              },
            },
          },
          required: ['replyEn', 'replyMl', 'blackboardSteps', 'visualHint', 'followUpQuestion', 'expression'],
        },
      },
    });

    const rawText = interaction.output_text?.trim() ?? '{}';
    const replyData = safeJsonParse<{
      replyEn: string;
      replyMl: string;
      blackboardSteps: string[];
      visualHint: string;
      followUpQuestion: string;
      expression: string;
      doubtMeta?: {
        confusedConcept?: string;
        teachingMethodUsed?: string;
        offTopicRedirected?: boolean;
        suggestedCheck?: 'ask_if_understood' | 'ready_to_resume' | 'needs_another_example';
      };
      lessonMastery?: {
        understood?: boolean;
        readyForNextStep?: boolean;
        feedbackNote?: string;
      };
    }>(rawText, {
      replyEn:
        rawText ||
        (ctx.subjectLang
          ? ctx.subjectLang.fallbackReply(ctx.studentName)
          : `Let's work through this step by step on the blackboard.`),
      replyMl: '',
      blackboardSteps: [`${ctx.chapter.chapterNumber}: ${ctx.chapter.title}`],
      visualHint: '',
      followUpQuestion: '',
      expression: 'explaining',
    });
    if (ctx.subjectLang) replyData.replyMl = '';

    const normalizedDoubtMeta = questionMode?.active
      ? {
          confusedConcept:
            replyData.doubtMeta?.confusedConcept || questionMode.pausedTopic || ctx.chapter.title,
          teachingMethodUsed: replyData.doubtMeta?.teachingMethodUsed || 'step_by_step',
          offTopicRedirected: Boolean(replyData.doubtMeta?.offTopicRedirected),
          suggestedCheck:
            replyData.doubtMeta?.suggestedCheck ||
            (questionMode.intentHint === 'confirm_understood'
              ? 'ready_to_resume'
              : 'ask_if_understood'),
        }
      : undefined;

    const normalizedLessonMastery =
      !isAutoStart && !questionMode?.active
        ? {
            understood: Boolean(replyData.lessonMastery?.understood),
            readyForNextStep: Boolean(
              replyData.lessonMastery?.understood && replyData.lessonMastery?.readyForNextStep,
            ),
            feedbackNote: String(replyData.lessonMastery?.feedbackNote ?? ''),
          }
        : undefined;

    const finalPayload = {
      ...replyData,
      ...(normalizedDoubtMeta ? { doubtMeta: normalizedDoubtMeta } : {}),
      ...(normalizedLessonMastery ? { lessonMastery: normalizedLessonMastery } : {}),
    };

    res.json(finalPayload);
    void persistTutorTurn({
      studentId,
      chapterId: ctx.chapter.id,
      chapterTitle: ctx.chapter.title,
      visualMode: ctx.chapter.visualMode,
      teacherName: ctx.teacherName,
      userMessage: message,
      requestMalayalam,
      questionMode,
      replyData: finalPayload,
    }).catch((err) => console.warn('[Tutor persist]', err));
  } catch (error) {
    console.error('Gemini tutor error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// Realistic Teacher Voice Synthesis (Gemini 3.8 TTS · en-IN & ml-IN)
// ---------------------------------------------------------------------------
const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();
const MAX_TTS_CACHE = 120;
const ttsModelCooldownUntil = new Map<string, number>();

function parseRetryMsFromError(error: unknown): number {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  // Matches e.g. "Please retry in 11h19m24s" or "Please retry in 21s"
  const retryMatch = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (retryMatch && (retryMatch[1] || retryMatch[2] || retryMatch[3])) {
    const h = Number(retryMatch[1] || 0);
    const m = Number(retryMatch[2] || 0);
    const s = Number(retryMatch[3] || 0);
    const ms = Math.round((h * 3600 + m * 60 + s) * 1000);
    if (ms > 0) return Math.min(ms, 12 * 60 * 60 * 1000);
  }
  if (/per day/i.test(msg)) return 30 * 60 * 1000;
  return 60 * 1000;
}

const ttsPcmCache = new Map<string, { pcmBase64: string; sampleRate: number }>();
const MAX_TTS_PCM_CACHE = 80;

function pcm24kToWavBase64(pcm: Buffer, sampleRate = 24000): string {
  const wav = Buffer.alloc(44 + pcm.length);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + pcm.length, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(pcm.length, 40);
  pcm.copy(wav, 44);
  return wav.toString('base64');
}

const liveVoiceCache = new Map<string, { voiceId: string | null; expiresAt: number }>();

async function resolveLiveVoiceNameForLanguage(
  language: string,
  voice: VoiceModelOption,
): Promise<string | undefined> {
  const lower = language.toLowerCase();
  if (lower.startsWith('en')) return voice.liveVoiceEn;
  if (lower.startsWith('ml')) return voice.liveVoiceMl;

  const cacheKey = `${lower}|${voice.gender}`;
  const cached = liveVoiceCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.voiceId ?? undefined;
  }

  try {
    const liveAi = getGeminiLiveClient();
    const listWithTimeout = (filter: Record<string, unknown>) =>
      Promise.race([
        liveAi.voices.list(filter as Parameters<typeof liveAi.voices.list>[0]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('voices.list timeout')), 2500),
        ),
      ]);

    const res = await listWithTimeout({
      type: ['prebuilt'],
      language_code: [language],
      gender: [voice.gender],
      page_size: 15,
    });
    let chosen = (res.voices ?? [])[0]?.id;
    if (!chosen) {
      const anyGender = await listWithTimeout({
        type: ['prebuilt'],
        language_code: [language],
        page_size: 15,
      });
      chosen = (anyGender.voices ?? [])[0]?.id;
    }
    liveVoiceCache.set(cacheKey, {
      voiceId: chosen ?? null,
      expiresAt: Date.now() + (chosen ? 12 * 60 * 60_000 : 10 * 60_000),
    });
    return chosen;
  } catch (err) {
    console.warn(`Live voice lookup skipped for ${language}:`, err instanceof Error ? err.message : err);
    liveVoiceCache.set(cacheKey, { voiceId: null, expiresAt: Date.now() + 2 * 60_000 });
    return undefined;
  }
}

async function streamGeminiLiveSpeech(params: {
  spokenText: string;
  voiceName: string;
  language: string;
  gender: 'female' | 'male';
  speed?: number;
  isAborted: () => boolean;
  onFirstAudio: (sampleRate: number) => void;
  onAudioChunk: (base64Pcm: string, rawBuf: Buffer) => void;
}): Promise<{ pcmChunks: Buffer[]; sampleRate: number }> {
  const liveAi = getGeminiLiveClient();
  const pcmChunks: Buffer[] = [];
  let pendingBatch: Buffer[] = [];
  let pendingBytes = 0;
  let emittedBatchCount = 0;
  let detectedSampleRate = 24000;
  let sentStart = false;
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  const langLabel = getLanguageNameByTtsCode(params.language);
  const speedOpt = resolveVoiceSpeed(params.speed);
  const sysPrompt = params.language.toLowerCase().startsWith('ml')
    ? `You are a pure Malayalam text-to-speech reader in a warm Kerala ${params.gender} school teacher voice. Speak ONLY the exact text provided by the user word-for-word ${speedOpt.livePaceInstruction}, starting immediately. Never add greetings, extra words, or commentary.`
    : params.language.toLowerCase().startsWith('en')
      ? `You are a pure text-to-speech reader in a warm, gentle Indian English ${params.gender} school teacher voice. Speak ONLY the exact text provided by the user word-for-word ${speedOpt.livePaceInstruction}, starting immediately. Never reply, greet, or add extra words.`
      : `You are a pure ${langLabel} text-to-speech reader in a warm, gentle ${params.gender} Grade 5 school teacher voice. Speak ONLY the exact text provided by the user word-for-word in natural ${langLabel} ${speedOpt.livePaceInstruction}, starting immediately. Never reply, translate, greet, or add extra words.`;

  const flushBatch = () => {
    if (pendingBytes === 0) return;
    const merged = pendingBatch.length === 1 ? pendingBatch[0]! : Buffer.concat(pendingBatch);
    pendingBatch = [];
    pendingBytes = 0;
    emittedBatchCount += 1;
    params.onAudioChunk(merged.toString('base64'), merged);
  };

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(firstAudioTimer);
      clearTimeout(overallTimer);
      if (idleTimer) clearTimeout(idleTimer);
      if (!err && sentStart) flushBatch();
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
      if (err) reject(err);
      else resolve();
    };

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        finish(sentStart ? undefined : new Error('Gemini Live TTS stalled'));
      }, 10_000);
    };

    const firstAudioTimer = setTimeout(() => {
      if (!sentStart) finish(new Error('Gemini Live TTS first-audio timeout'));
    }, 4200);

    const overallTimer = setTimeout(() => {
      finish(sentStart ? undefined : new Error('Gemini Live TTS overall timeout'));
    }, 45_000);

    liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: params.voiceName } },
          },
          systemInstruction: sysPrompt,
        },
        callbacks: {
          onmessage: (msg) => {
            if (params.isAborted()) {
              finish();
              return;
            }
            for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                const rawBuf = Buffer.from(part.inlineData.data, 'base64');
                if (rawBuf.length === 0) continue;
                if (!sentStart) {
                  const rateMatch = /rate=(\d+)/i.exec(part.inlineData.mimeType ?? '');
                  if (rateMatch && Number(rateMatch[1]) >= 8000) {
                    detectedSampleRate = Number(rateMatch[1]);
                  }
                  sentStart = true;
                  clearTimeout(firstAudioTimer);
                  params.onFirstAudio(detectedSampleRate);
                }
                resetIdleTimer();
                pcmChunks.push(rawBuf);
                pendingBatch.push(rawBuf);
                pendingBytes += rawBuf.length;
                // First burst flushes fast (~4800 bytes = 100ms), then coalesce to ~200ms (9600 bytes) to eliminate SSE jitter
                const batchTarget = emittedBatchCount === 0 ? 4800 : 9600;
                if (pendingBytes >= batchTarget) {
                  flushBatch();
                }
              }
            }
            if (msg.serverContent?.turnComplete) {
              finish();
            }
          },
          onerror: (err) => finish(err),
          onclose: () => {
            if (!settled) finish(sentStart ? undefined : new Error('Live TTS socket closed'));
          },
        },
      })
      .then((connected) => {
        session = connected;
        if (params.isAborted() || settled) {
          finish();
          return;
        }
        connected.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: params.spokenText }] }],
          turnComplete: true,
        });
      })
      .catch(finish);
  });

  return { pcmChunks, sampleRate: detectedSampleRate };
}

const ttsSchema = z.object({
  text: z.string().trim().min(1).max(3600),
  language: z
    .string()
    .trim()
    .regex(/^[a-z]{2,3}(-[A-Za-z]{2})?$/)
    .default('en-IN'),
  voiceId: z.string().trim().max(40).optional(),
  speed: z.number().min(0.6).max(1.5).optional(),
  subjectLanguageClass: z.boolean().optional(),
});

// Low-latency progressive streaming TTS (Gemini Live native Indian voices · 24kHz mono 16-bit LE PCM)
// Delivers genuine Indian female teacher audio in ~650ms with no 10/day Free Tier TTS quota wall.
app.post('/api/tts/stream', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide text for voice playback.' });
    return;
  }

  let clientClosed = false;
  req.on('aborted', () => {
    clientClosed = true;
  });
  res.on('close', () => {
    if (!res.writableFinished) {
      clientClosed = true;
    }
  });

  try {
    const aiConfig = await getActiveAiConfig();
    const voice = resolveVoiceModel(parsed.data.voiceId || aiConfig.voiceName);
    const language = parsed.data.language;

    if (
      language.toLowerCase() === 'ml-in' &&
      !aiConfig.malayalamAssistEnabled &&
      !parsed.data.subjectLanguageClass
    ) {
      res.status(403).json({ error: 'Malayalam voiceover is currently turned off by the admin.' });
      return;
    }

    if (voice.engine === 'browser') {
      res.json({ fallback: 'browser', voiceSource: 'browser', voiceId: voice.id, language });
      return;
    }

    const spokenText = cleanTextForSpeech(parsed.data.text, language);
    if (!spokenText) {
      res.status(400).json({ error: 'No speakable text found.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const speedOpt = resolveVoiceSpeed(parsed.data.speed ?? DEFAULT_VOICE_SPEED);
    const cacheKey = `${voice.id}|${language}|${speedOpt.value}|${spokenText}`;
    const cachedPcm = ttsPcmCache.get(cacheKey);
    if (cachedPcm) {
      ttsPcmCache.delete(cacheKey);
      ttsPcmCache.set(cacheKey, cachedPcm);
      sendEvent('start', {
        sampleRate: cachedPcm.sampleRate,
        format: 'pcm_s16le',
        model: 'gemini-4-live',
        voiceId: voice.id,
        voiceSource: 'gemini',
        cached: true,
      });
      const fullBuf = Buffer.from(cachedPcm.pcmBase64, 'base64');
      const chunkBytes = 48000;
      for (let off = 0; off < fullBuf.length && !clientClosed; off += chunkBytes) {
        sendEvent('audio', { data: fullBuf.subarray(off, off + chunkBytes).toString('base64') });
      }
      sendEvent('done', { cached: true });
      if (!res.writableEnded) res.end();
      return;
    }

    const now = Date.now();
    let hitRateLimit = false;
    let streamedAnyAudio = false;

    // 1. Primary path: Gemini 4 Live native voices (dynamic lookup for Hindi/Tamil/etc.)
    const liveVoiceName = await resolveLiveVoiceNameForLanguage(language, voice);
    const liveBlocked = (ttsModelCooldownUntil.get('gemini-4-live') ?? 0) > now;
    if (liveVoiceName && !liveBlocked && !clientClosed) {
      try {
        const { pcmChunks, sampleRate } = await streamGeminiLiveSpeech({
          spokenText,
          voiceName: liveVoiceName,
          language,
          gender: voice.gender,
          speed: speedOpt.value,
          isAborted: () => clientClosed,
          onFirstAudio: (detectedRate) => {
            streamedAnyAudio = true;
            sendEvent('start', {
              sampleRate: detectedRate,
              format: 'pcm_s16le',
              model: 'gemini-4-live',
              voiceId: voice.id,
              voiceSource: 'gemini',
              cached: false,
            });
          },
          onAudioChunk: (b64) => {
            sendEvent('audio', { data: b64 });
          },
        });

        if (streamedAnyAudio) {
          if (!clientClosed && pcmChunks.length > 0) {
            const combined = Buffer.concat(pcmChunks);
            if (combined.length > 0 && combined.length < 3_200_000) {
              if (ttsPcmCache.size >= MAX_TTS_PCM_CACHE) {
                const oldest = ttsPcmCache.keys().next().value;
                if (oldest) ttsPcmCache.delete(oldest);
              }
              ttsPcmCache.set(cacheKey, {
                pcmBase64: combined.toString('base64'),
                sampleRate,
              });
            }
          }
          sendEvent('done', { cached: false, model: 'gemini-4-live' });
          if (!res.writableEnded) res.end();
          return;
        }
      } catch (err) {
        if (streamedAnyAudio) {
          sendEvent('done', { partial: true });
          if (!res.writableEnded) res.end();
          return;
        }
        const raw = err instanceof Error ? err.message : String(err ?? '');
        if (/429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(raw)) {
          hitRateLimit = true;
          ttsModelCooldownUntil.set('gemini-4-live', Date.now() + 60_000);
        } else {
          console.warn('Gemini Live TTS stream fallback:', raw.slice(0, 180));
        }
      }
    }

    // 2. Secondary fallback: Gemini 3.8 TTS (strict 3.5s budget so 429 retries never stall 32s)
    if (voice.geminiModel && voice.geminiVoice && !clientClosed) {
      const audioAi = getGeminiAudioClient();
      const style = getVoiceStyleForLanguage(
        voice,
        language,
        getLanguageNameByTtsCode(language),
        speedOpt.value,
      );
      const candidateModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

      for (const modelName of candidateModels) {
        if (clientClosed) break;
        const blockedUntil = ttsModelCooldownUntil.get(modelName) ?? 0;
        if (blockedUntil > Date.now()) {
          hitRateLimit = true;
          continue;
        }

        const pcmChunks: Buffer[] = [];
        try {
          const streamPromise = audioAi.interactions.create({
            model: modelName,
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: [{ type: 'speech_metadata', style }],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [{ language, voice: voice.geminiVoice }],
            },
            stream: true,
            store: false,
          });
          const stream = await Promise.race([
            streamPromise,
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`TTS stream timeout for ${modelName}`)), 3500),
            ),
          ]);

          for await (const event of stream) {
            if (clientClosed) break;
            if (event.event_type === 'step.delta' && event.delta.type === 'audio' && event.delta.data) {
              if (!streamedAnyAudio) {
                streamedAnyAudio = true;
                sendEvent('start', {
                  sampleRate: 24000,
                  format: 'pcm_s16le',
                  model: modelName,
                  voiceId: voice.id,
                  voiceSource: 'gemini',
                  cached: false,
                });
              }
              const rawChunk = Buffer.from(event.delta.data, 'base64');
              pcmChunks.push(rawChunk);
              sendEvent('audio', { data: event.delta.data });
            }
          }

          if (streamedAnyAudio) {
            if (!clientClosed && pcmChunks.length > 0) {
              const combined = Buffer.concat(pcmChunks);
              if (combined.length > 0 && combined.length < 2_200_000) {
                if (ttsPcmCache.size >= MAX_TTS_PCM_CACHE) {
                  const oldest = ttsPcmCache.keys().next().value;
                  if (oldest) ttsPcmCache.delete(oldest);
                }
                ttsPcmCache.set(cacheKey, {
                  pcmBase64: combined.toString('base64'),
                  sampleRate: 24000,
                });
              }
            }
            sendEvent('done', { cached: false, model: modelName });
            if (!res.writableEnded) res.end();
            return;
          }
        } catch (err) {
          if (streamedAnyAudio) {
            sendEvent('done', { partial: true });
            if (!res.writableEnded) res.end();
            return;
          }
          const raw = err instanceof Error ? err.message : String(err ?? '');
          const status =
            (err as { status?: number; statusCode?: number })?.status ??
            (err as { status?: number; statusCode?: number })?.statusCode;
          if (
            status === 429 ||
            /RESOURCE_EXHAUSTED|429|rate limit|too_many_requests|timeout/i.test(raw)
          ) {
            hitRateLimit = true;
            ttsModelCooldownUntil.set(modelName, Date.now() + parseRetryMsFromError(err));
            continue;
          }
          console.warn(`Gemini TTS stream failed for ${modelName}:`, raw.slice(0, 180));
          continue;
        }
      }
    }

    if (!clientClosed && !streamedAnyAudio) {
      sendEvent('fallback', {
        fallback: 'browser',
        voiceSource: 'browser',
        voiceId: voice.id,
        language,
        rateLimited: hitRateLimit,
        notice: hitRateLimit
          ? 'Gemini Indian female voice is cooling down — using device voice.'
          : 'Gemini voice is temporarily busy — using your device voice.',
      });
    }
    if (!res.writableEnded) res.end();
  } catch (error) {
    console.error('Gemini TTS stream error:', error);
    if (!res.headersSent) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    } else if (!res.writableEnded) {
      res.write(
        `event: fallback\ndata: ${JSON.stringify({
          fallback: 'browser',
          voiceSource: 'browser',
          notice: 'Gemini voice is temporarily busy — using your device voice.',
        })}\n\n`,
      );
      res.end();
    }
  }
});

app.post('/api/tts/speak', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide text for voice playback.' });
    return;
  }

  try {
    const aiConfig = await getActiveAiConfig();
    const voice = resolveVoiceModel(parsed.data.voiceId || aiConfig.voiceName);
    const language = parsed.data.language;

    if (
      language.toLowerCase() === 'ml-in' &&
      !aiConfig.malayalamAssistEnabled &&
      !parsed.data.subjectLanguageClass
    ) {
      res.status(403).json({ error: 'Malayalam voiceover is currently turned off by the admin.' });
      return;
    }

    if (voice.engine === 'browser') {
      res.json({ fallback: 'browser', voiceId: voice.id, language });
      return;
    }

    const spokenText = cleanTextForSpeech(parsed.data.text, language);
    if (!spokenText) {
      res.status(400).json({ error: 'No speakable text found.' });
      return;
    }

    const speedOpt = resolveVoiceSpeed(parsed.data.speed ?? DEFAULT_VOICE_SPEED);
    const cacheKey = `${voice.id}|${language}|${speedOpt.value}|${spokenText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      ttsCache.delete(cacheKey);
      ttsCache.set(cacheKey, cached);
      res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        voiceId: voice.id,
        model: 'gemini-4-live',
        voiceSource: 'gemini',
        language,
        cached: true,
      });
      return;
    }

    let hitRateLimit = false;
    let lastError: unknown = null;

    // 1. Primary path: Gemini 4 Live native voices -> WAV
    const liveVoiceName = await resolveLiveVoiceNameForLanguage(language, voice);
    const liveBlocked = (ttsModelCooldownUntil.get('gemini-4-live') ?? 0) > Date.now();
    if (liveVoiceName && !liveBlocked) {
      try {
        const { pcmChunks, sampleRate } = await streamGeminiLiveSpeech({
          spokenText,
          voiceName: liveVoiceName,
          language,
          gender: voice.gender,
          speed: speedOpt.value,
          isAborted: () => false,
          onFirstAudio: () => {},
          onAudioChunk: () => {},
        });
        if (pcmChunks.length > 0) {
          const wavB64 = pcm24kToWavBase64(Buffer.concat(pcmChunks), sampleRate);
          if (ttsCache.size >= MAX_TTS_CACHE) {
            const oldestKey = ttsCache.keys().next().value;
            if (oldestKey) ttsCache.delete(oldestKey);
          }
          ttsCache.set(cacheKey, { audioBase64: wavB64, mimeType: 'audio/wav' });
          res.json({
            audioBase64: wavB64,
            mimeType: 'audio/wav',
            voiceId: voice.id,
            model: 'gemini-4-live',
            voiceSource: 'gemini',
            language,
            cached: false,
          });
          return;
        }
      } catch (err) {
        lastError = err;
        const raw = err instanceof Error ? err.message : String(err ?? '');
        if (/429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(raw)) {
          hitRateLimit = true;
          ttsModelCooldownUntil.set('gemini-4-live', Date.now() + 60_000);
        }
      }
    }

    // 2. Fallback: Gemini 3.8 TTS with strict 3.5s budget
    if (voice.geminiModel && voice.geminiVoice) {
      const audioAi = getGeminiAudioClient();
      const style = getVoiceStyleForLanguage(
        voice,
        language,
        getLanguageNameByTtsCode(language),
        speedOpt.value,
      );
      const candidateModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

      for (const modelName of candidateModels) {
        const blockedUntil = ttsModelCooldownUntil.get(modelName) ?? 0;
        if (blockedUntil > Date.now()) {
          hitRateLimit = true;
          continue;
        }
        try {
          const ttsPromise = audioAi.interactions.create({
            model: modelName,
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: [{ type: 'speech_metadata', style }],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [{ language, voice: voice.geminiVoice }],
            },
            store: false,
          });
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`TTS timeout for ${modelName}`)), 3500),
          );
          const interaction = await Promise.race([ttsPromise, timeoutPromise]);

          const audio = interaction.output_audio;
          if (!audio?.data) {
            lastError = new Error(`No audio returned from ${modelName}`);
            continue;
          }

          const mimeType = audio.mime_type || 'audio/wav';
          if (ttsCache.size >= MAX_TTS_CACHE) {
            const oldestKey = ttsCache.keys().next().value;
            if (oldestKey) ttsCache.delete(oldestKey);
          }
          ttsCache.set(cacheKey, { audioBase64: audio.data, mimeType });

          res.json({
            audioBase64: audio.data,
            mimeType,
            voiceId: voice.id,
            model: modelName,
            voiceSource: 'gemini',
            language,
            failover: true,
            cached: false,
          });
          return;
        } catch (err) {
          lastError = err;
          const raw = err instanceof Error ? err.message : String(err ?? '');
          const status =
            (err as { status?: number; statusCode?: number })?.status ??
            (err as { status?: number; statusCode?: number })?.statusCode;
          if (
            status === 429 ||
            /RESOURCE_EXHAUSTED|429|rate limit|too_many_requests|timeout/i.test(raw)
          ) {
            hitRateLimit = true;
            ttsModelCooldownUntil.set(modelName, Date.now() + parseRetryMsFromError(err));
            continue;
          }
          continue;
        }
      }
    }

    if (hitRateLimit) {
      res.json({
        fallback: 'browser',
        voiceSource: 'browser',
        voiceId: voice.id,
        language,
        rateLimited: true,
        notice: 'Gemini Indian female voice is cooling down — using device voice.',
      });
      return;
    }

    if (lastError) {
      console.error('Gemini TTS error:', lastError);
    }
    res.json({
      fallback: 'browser',
      voiceSource: 'browser',
      voiceId: voice.id,
      language,
      notice: 'Gemini voice is temporarily busy — using your device voice.',
    });
  } catch (error) {
    console.error('Gemini TTS error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// Adaptive Quizzes & Server-side Grading
// ---------------------------------------------------------------------------
app.get('/api/questions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureAppwriteSeedData();
    const { tablesDB, databaseId } = getAdminAppwrite();
    const queries: string[] = [Query.limit(40)];
    const requestedChapterId =
      typeof req.query['chapterId'] === 'string' && req.query['chapterId'].trim()
        ? req.query['chapterId'].trim()
        : '';
    const requestedSubject =
      typeof req.query['subject'] === 'string' && req.query['subject'].trim()
        ? normalizeSubjectName(req.query['subject'])
        : '';

    let allowedChapterIds: Set<string> | null = null;
    if (requestedChapterId) {
      queries.push(Query.equal('chapterId', requestedChapterId));
    } else if (requestedSubject) {
      const chList = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [
        Query.limit(200),
      ]);
      allowedChapterIds = new Set(
        chList.rows
          .map((d) => mapChapterDoc(d as unknown as Record<string, unknown>))
          .filter((c) => c.subject.toLowerCase() === requestedSubject.toLowerCase())
          .map((c) => c.id),
      );
      queries[0] = Query.limit(120);
    }
    const diff = Number(req.query['difficulty']);
    if (Number.isInteger(diff) && diff >= 1 && diff <= 3) {
      queries.push(Query.equal('difficulty', diff));
    }
    const list = await tablesDB.listRows(databaseId, COLLECTIONS.quizQuestions, queries);
    const filteredRows = allowedChapterIds
      ? list.rows.filter((q) => allowedChapterIds!.has(String((q as unknown as Record<string, unknown>)['chapterId'] ?? '')))
      : list.rows;
    res.json({
      questions: filteredRows
        .slice(0, 30)
        .map((q) => mapQuestion(q as unknown as Record<string, unknown>, false)),
    });
  } catch (error) {
    console.error('Questions fetch error:', error);
    res.status(500).json({ error: 'Unable to load practice questions.' });
  }
});

const generateQuizSchema = z.object({
  chapterId: z.string().trim().min(1).max(128),
  difficulty: z.number().int().min(1).max(3).default(1),
  count: z.number().int().min(1).max(5).default(3),
});

app.post('/api/questions/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = generateQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question generation request.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const { chapterId, difficulty, count } = parsed.data;
    const chapter = await resolveChapterById(chapterId);
    if (!chapter) {
      res.status(404).json({ error: `Chapter "${chapterId}" could not be found.` });
      return;
    }
    const resolvedChapterId = chapter.id;
    const subjectName = normalizeSubjectName(chapter.subject);
    const isMath = isMathSubject(subjectName);
    const subjectLang = getSubjectLanguage(subjectName);
    const diffLabel = difficulty === 1 ? 'Easy' : difficulty === 2 ? 'Intermediate' : 'Advanced Challenge';

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: TUTOR_MODEL,
      system_instruction: subjectLang
        ? `Generate accurate Grade 5 ${subjectName} (${subjectLang.nativeName}) multiple-choice questions ENTIRELY in natural, child-friendly ${subjectLang.englishName} (${subjectLang.scriptName} script) — prompt, options, correctAnswer, hint, and explanationEn must ALL be in ${subjectLang.englishName}. Verify every answer carefully.`
        : isMath
          ? 'Generate accurate Grade 5 math multiple-choice questions using Indian daily-life contexts (INR ₹, kg, km, L). Verify every calculation carefully.'
          : `Generate accurate Grade 5 ${subjectName} multiple-choice questions aligned with Indian school curriculum (Kerala context where helpful). Verify every fact and answer carefully.`,
      input: subjectLang
        ? `Generate exactly ${count} multiple-choice Grade 5 ${subjectName} (${subjectLang.nativeName}) questions in ${subjectLang.scriptName} script for Chapter ${chapter.chapterNumber}: "${chapter.title}" (pp. ${chapter.startPage}–${chapter.endPage}) at difficulty ${diffLabel}. Topic summary: ${chapter.summary}`
        : `Generate exactly ${count} multiple-choice Grade 5 ${subjectName} questions for Chapter ${chapter.chapterNumber}: "${chapter.title}" (pp. ${chapter.startPage}–${chapter.endPage}) at difficulty ${diffLabel}. Topic summary: ${chapter.summary}`,
      generation_config: LOW_THINKING_CONFIG,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctAnswer: { type: 'string' },
                  hint: { type: 'string' },
                  explanationEn: { type: 'string' },
                  explanationMl: { type: 'string' },
                },
                required: ['prompt', 'options', 'correctAnswer', 'hint', 'explanationEn', 'explanationMl'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const parsedJson = safeJsonParse<{ questions?: Array<Record<string, unknown>> }>(
      interaction.output_text?.trim() ?? '{}',
      { questions: [] },
    );

    const created = [];
    for (const q of (parsedJson.questions ?? []).slice(0, count)) {
      if (!q['prompt'] || !Array.isArray(q['options']) || !q['correctAnswer']) continue;
      const doc = await tablesDB.createRow(databaseId, COLLECTIONS.quizQuestions, ID.unique(), {
        chapterId: resolvedChapterId,
        difficulty,
        questionType: 'mcq',
        prompt: String(q['prompt']),
        options: JSON.stringify((q['options'] as unknown[]).map(String)),
        correctAnswer: String(q['correctAnswer']),
        hint: String(q['hint'] ?? ''),
        explanationEn: String(q['explanationEn'] ?? ''),
        explanationMl: String(q['explanationMl'] ?? ''),
        pageRef: `AI Supplementary · Aligned to Ch. ${chapter.chapterNumber} (pp. ${chapter.startPage}–${chapter.endPage})`,
        sourceType: 'ai_supplementary',
        createdByUserId: req.appUser!.id,
      });
      created.push(mapQuestion(doc as unknown as Record<string, unknown>, false));
    }
    res.json({ questions: created });
  } catch (error) {
    console.error('Question generation failed:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

const submitQuizSchema = z.object({
  chapterId: z.string().trim().max(128).nullable().optional(),
  assessmentType: z
    .enum(['daily', 'chapter', 'weekly', 'monthly', 'mental_math', 'diagnostic'])
    .default('chapter'),
  durationSeconds: z.number().int().min(0).max(7200).default(0),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(128),
        selectedAnswer: z.string().max(300),
      }),
    )
    .min(1)
    .max(50),
});

app.post('/api/quizzes/submit', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = submitQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz submission.' });
    return;
  }
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.status(400).json({ error: 'No student profile linked to this account.' });
    return;
  }

  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const { answers, assessmentType, durationSeconds, chapterId } = parsed.data;
    const chList = await tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [
      Query.limit(50),
    ]);
    const chNameMap = new Map(
      chList.rows.map((c) => [String(c.$id), String((c as unknown as Record<string, unknown>)['title'] ?? '')]),
    );

    let correctCount = 0;
    const detailed = [];
    const weakSet = new Set<string>();
    const strongSet = new Set<string>();
    let firstChapterId: string | null = null;

    for (const ans of answers) {
      const qDoc = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.quizQuestions,
        ans.questionId,
      )) as unknown as Record<string, unknown>;
      const q = mapQuestion(qDoc, true) as ReturnType<typeof mapQuestion> & {
        correctAnswer: string;
        explanationEn: string;
        explanationMl: string;
      };
      if (!firstChapterId) firstChapterId = q.chapterId;
      const isCorrect =
        ans.selectedAnswer.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
      if (isCorrect) {
        correctCount += 1;
        strongSet.add(q.chapterId);
      } else {
        weakSet.add(q.chapterId);
      }
      detailed.push({
        questionId: q.id,
        prompt: q.prompt,
        selectedAnswer: ans.selectedAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect,
        explanationEn: q.explanationEn,
        explanationMl: q.explanationMl,
        pageRef: q.pageRef,
      });
    }

    const total = detailed.length;
    const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const weakConcepts = [...weakSet].map((id) => chNameMap.get(id) ?? id);
    const strongConcepts = [...strongSet]
      .filter((id) => !weakSet.has(id))
      .map((id) => chNameMap.get(id) ?? id);

    const saved = await tablesDB.createRow(databaseId, COLLECTIONS.quizResults, ID.unique(), {
      studentId,
      chapterId: chapterId ?? '',
      assessmentType,
      totalQuestions: total,
      correctAnswers: correctCount,
      scorePct,
      durationSeconds,
      weakConcepts: JSON.stringify(weakConcepts),
      detailedAnswers: JSON.stringify(detailed),
      createdAt: new Date().toISOString(),
    });

    const nextAdaptiveLevel = scorePct >= 85 ? 3 : scorePct >= 60 ? 2 : 1;
    const pDoc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.studentProfiles,
      studentId,
    )) as unknown as Record<string, unknown>;
    await tablesDB.updateRow(databaseId, COLLECTIONS.studentProfiles, studentId, {
      currentLevel: nextAdaptiveLevel,
      weakTopics: JSON.stringify(weakConcepts),
      strongTopics: JSON.stringify(strongConcepts),
      ...(assessmentType === 'diagnostic' ? { onboardingComplete: true } : {}),
      totalMinutes: Number(pDoc['totalMinutes'] ?? 0) + Math.max(1, Math.round(durationSeconds / 60)),
      updatedAt: new Date().toISOString(),
    });

    await tablesDB.createRow(databaseId, COLLECTIONS.learningHistory, ID.unique(), {
      studentId,
      chapterId: chapterId ?? firstChapterId ?? '',
      activityType: 'quiz',
      summary: `Completed ${assessmentType} quiz — ${correctCount}/${total} (${scorePct}%)`,
      durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
      metadata: JSON.stringify({ assessmentType, scorePct }),
      createdAt: new Date().toISOString(),
    });

    if (scorePct >= 80) {
      await unlockAchievement(
        studentId,
        'quiz_star_80',
        'High-Accuracy Thinker',
        'Scored 80% or higher on a Grade 5 mathematics assessment.',
      );
    }

    await tablesDB.createRow(databaseId, COLLECTIONS.notifications, ID.unique(), {
      userId: req.appUser!.id,
      title: `Assessment Result: ${scorePct}%`,
      body: `Answered ${correctCount}/${total} correctly.`,
      category: 'report',
      isRead: false,
      createdAt: new Date().toISOString(),
    });

    res.json({
      result: {
        id: saved.$id,
        studentId,
        chapterId: chapterId ?? null,
        assessmentType,
        totalQuestions: total,
        correctAnswers: correctCount,
        scorePct,
        durationSeconds,
        weakConcepts,
        detailedAnswers: detailed,
        createdAt: saved.$createdAt,
      },
      nextAdaptiveLevel,
      weakConcepts,
      strongConcepts,
      detailed,
    });
  } catch (error) {
    console.error('Quiz submission failed:', error);
    res.status(500).json({ error: 'Unable to save quiz result.' });
  }
});

// ---------------------------------------------------------------------------
// Formal Interactive Chapter Examination & Remedial Mastery Gate (80% pass)
// ---------------------------------------------------------------------------
const PASSING_EXAM_SCORE_PCT = 80;

interface ServerExamQuestion {
  id: string;
  order: number;
  format: 'mcq' | 'short_answer' | 'descriptive' | 'application';
  conceptTag: string;
  maxMarks: number;
  prompt: string;
  options?: string[];
  hint?: string;
  expectedAnswer: string;
  rubric: string;
}

interface ServerExamEvaluation {
  questionId: string;
  order: number;
  format: 'mcq' | 'short_answer' | 'descriptive' | 'application';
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

interface ExamSessionState {
  sessionId: string;
  studentId: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  subject: string;
  mode: 'full' | 'retest';
  questions: ServerExamQuestion[];
  evaluations: Map<string, ServerExamEvaluation>;
  createdAt: number;
}

const examSessions = new Map<string, ExamSessionState>();

function pruneOldExamSessions() {
  const cutoff = Date.now() - 3 * 60 * 60_000;
  for (const [key, val] of examSessions.entries()) {
    if (val.createdAt < cutoff) examSessions.delete(key);
  }
}

const examGenerateSchema = z.object({
  chapterId: z.string().trim().min(1).max(128),
  mode: z.enum(['full', 'retest']).default('full'),
  weakTopics: z.array(z.string().trim().max(160)).max(8).optional(),
});

app.post('/api/exam/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = examGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chapter examination request.' });
    return;
  }
  const studentId = req.studentProfileId;
  if (!studentId) {
    res.status(400).json({ error: 'No student profile linked to this account.' });
    return;
  }

  try {
    pruneOldExamSessions();
    const { chapterId, mode, weakTopics = [] } = parsed.data;
    const chapter = await resolveChapterById(chapterId);
    if (!chapter) {
      res.status(404).json({ error: `Chapter "${chapterId}" could not be found.` });
      return;
    }

    const subjectName = normalizeSubjectName(chapter.subject);
    const subjectLang = getSubjectLanguage(subjectName);
    const studentName = await getStudentNameCached(studentId);
    const isRetest = mode === 'retest' && weakTopics.length > 0;
    const questionCount = isRetest ? 4 : 6;
    const langDirective = subjectLang
      ? `Write EVERY question prompt, options, hint, expectedAnswer, rubric, and conceptTag strictly in natural ${subjectLang.englishName} (${subjectLang.nativeName}, ${subjectLang.scriptName} script). Do NOT write in English.`
      : `Write in clear, encouraging Grade 5 Indian classroom English (Kerala/India daily-life contexts where natural).`;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: TUTOR_MODEL,
      generation_config: LOW_THINKING_CONFIG,
      store: false,
      system_instruction: `You are an experienced Grade 5 ${subjectName} school teacher creating a formal chapter examination for ${studentName}.
${langDirective}
Test genuine understanding, reasoning, and real-world application — NOT rote memorization alone.
Mix formats thoughtfully:
- If creating 6 questions: include 2 'mcq' (1 mark each), 2 'short_answer' (2 marks each), 1 'descriptive' ("Explain in your own words...", 2 marks), and 1 'application' (real-life word/situation problem, 3 marks) => total 10 marks.
- If creating a 4-question retest on weak topics: include 1 'mcq' (1 mark), 1 'short_answer' (2 marks), 1 'descriptive' (2 marks), and 1 'application' (3 marks).`,
      input: `${isRetest ? `RETEST FOCUSED STRICTLY ON WEAK CONCEPTS: ${weakTopics.join(', ')}.` : `FULL CHAPTER EXAMINATION covering all major concepts of ${subjectName} Chapter ${chapter.chapterNumber}: "${chapter.title}".`}
Chapter summary: ${chapter.summary}
Learning objectives: ${chapter.learningObjectives.join('; ')}
Key terms: ${chapter.keyDefinitions.map((d) => `${d.term}: ${d.definitionEn}`).join(' | ')}
Rules/Formulas: ${chapter.formulas.map((f) => `${f.label}: ${f.expression}`).join(' | ')}
Return exactly ${questionCount} questions in JSON.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  format: {
                    type: 'string',
                    enum: ['mcq', 'short_answer', 'descriptive', 'application'],
                  },
                  conceptTag: { type: 'string' },
                  maxMarks: { type: 'integer' },
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  hint: { type: 'string' },
                  expectedAnswer: { type: 'string' },
                  rubric: { type: 'string' },
                },
                required: ['format', 'conceptTag', 'maxMarks', 'prompt', 'expectedAnswer', 'rubric'],
              },
            },
          },
          required: ['questions'],
        },
      },
    });

    const parsedJson = safeJsonParse<{ questions?: Array<Record<string, unknown>> }>(
      interaction.output_text?.trim() ?? '{}',
      { questions: [] },
    );

    const rawQuestions = (parsedJson.questions ?? []).slice(0, questionCount);
    const sessionQuestions: ServerExamQuestion[] = rawQuestions.map((q, idx) => {
      const fmtRaw = String(q['format'] ?? 'short_answer');
      const format: ServerExamQuestion['format'] =
        fmtRaw === 'mcq' || fmtRaw === 'short_answer' || fmtRaw === 'descriptive' || fmtRaw === 'application'
          ? fmtRaw
          : 'short_answer';
      const rawMarks = Number(q['maxMarks'] ?? (format === 'mcq' ? 1 : format === 'application' ? 3 : 2));
      const maxMarks = Number.isFinite(rawMarks) ? Math.min(5, Math.max(1, Math.round(rawMarks))) : 2;
      const options =
        format === 'mcq' && Array.isArray(q['options']) && q['options'].length >= 2
          ? (q['options'] as unknown[]).map(String).slice(0, 4)
          : undefined;
      return {
        id: `exq_${idx + 1}_${Math.random().toString(36).slice(2, 7)}`,
        order: idx + 1,
        format: options ? format : format === 'mcq' ? 'short_answer' : format,
        conceptTag: String(q['conceptTag'] ?? chapter.title).slice(0, 80),
        maxMarks,
        prompt: String(q['prompt'] ?? `Question ${idx + 1}`),
        ...(options ? { options } : {}),
        ...(q['hint'] ? { hint: String(q['hint']) } : {}),
        expectedAnswer: String(q['expectedAnswer'] ?? ''),
        rubric: String(q['rubric'] ?? 'Check conceptual accuracy and clear explanation.'),
      };
    });

    // Deterministic fallback if AI returned empty array
    if (sessionQuestions.length === 0) {
      const fallbackConcepts =
        chapter.keyDefinitions.length > 0
          ? chapter.keyDefinitions.slice(0, 3)
          : [{ term: chapter.title, definitionEn: chapter.summary, definitionMl: '' }];
      fallbackConcepts.forEach((def, idx) => {
        sessionQuestions.push({
          id: `exq_fb_${idx + 1}`,
          order: idx + 1,
          format: 'short_answer',
          conceptTag: def.term,
          maxMarks: 2,
          prompt: `Explain "${def.term}" in your own words and give one simple example.`,
          expectedAnswer: def.definitionEn,
          rubric: 'Must state the core idea accurately with a relevant example.',
        });
      });
    }

    const sessionId = `exam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    examSessions.set(sessionId, {
      sessionId,
      studentId,
      chapterId: chapter.id,
      chapterNumber: chapter.chapterNumber,
      chapterTitle: chapter.title,
      subject: subjectName,
      mode,
      questions: sessionQuestions,
      evaluations: new Map(),
      createdAt: Date.now(),
    });

    // Return questions WITHOUT expectedAnswer or rubric so answers are never revealed early
    res.json({
      sessionId,
      mode,
      passingScorePct: PASSING_EXAM_SCORE_PCT,
      questions: sessionQuestions.map(({ expectedAnswer: _ea, rubric: _rb, ...publicQ }) => publicQ),
    });
  } catch (error) {
    console.error('Chapter exam generation error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

const examAnswerSchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
  questionId: z.string().trim().min(1).max(128),
  studentAnswer: z.string().trim().min(1).max(2000),
});

app.post('/api/exam/answer', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = examAnswerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please write or choose an answer before submitting.' });
    return;
  }
  const studentId = req.studentProfileId;
  const session = examSessions.get(parsed.data.sessionId);
  if (!session || session.studentId !== studentId) {
    res.status(404).json({ error: 'Exam session expired or not found. Please start the examination again.' });
    return;
  }

  const question = session.questions.find((q) => q.id === parsed.data.questionId);
  if (!question) {
    res.status(404).json({ error: 'Question not found in this exam session.' });
    return;
  }

  try {
    const subjectLang = getSubjectLanguage(session.subject);
    const studentName = await getStudentNameCached(studentId);
    const studentAns = parsed.data.studentAnswer.trim();

    let evalResult: ServerExamEvaluation;

    if (question.format === 'mcq') {
      const exactMatch =
        studentAns.toLowerCase() === question.expectedAnswer.trim().toLowerCase();
      const ai = getGeminiClient();
      const explainRes = await ai.interactions
        .create({
          model: TUTOR_MODEL,
          generation_config: FAST_THINKING_CONFIG,
          store: false,
          system_instruction: `You are a kind, experienced Grade 5 ${session.subject} teacher evaluating ${studentName}'s answer. Never say just "Wrong" or embarrass the student. Do NOT start with any greeting ("Hello", "Hi", "Namaskaram", etc.); jump straight into evaluating the answer.${subjectLang ? ` Write strictly in ${subjectLang.englishName} (${subjectLang.scriptName} script).` : ''}`,
          input: `Question: ${question.prompt}
Expected Answer: ${question.expectedAnswer}
Student Selected: ${studentAns}
Is exact match: ${exactMatch ? 'yes' : 'no'}
Return JSON with feedback (warm praise if right, encouraging guidance if not), mistakeExplanation (empty if right, or why student's choice was off), and correctExplanation (clear reason why the expected answer is right).`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                feedback: { type: 'string' },
                mistakeExplanation: { type: 'string' },
                correctExplanation: { type: 'string' },
              },
              required: ['feedback', 'mistakeExplanation', 'correctExplanation'],
            },
          },
        })
        .catch(() => null);

      const parsedFb = safeJsonParse<{
        feedback?: string;
        mistakeExplanation?: string;
        correctExplanation?: string;
      }>(explainRes?.output_text?.trim() ?? '{}', {});

      evalResult = {
        questionId: question.id,
        order: question.order,
        format: question.format,
        conceptTag: question.conceptTag,
        prompt: question.prompt,
        studentAnswer: studentAns,
        expectedAnswer: question.expectedAnswer,
        marksAwarded: exactMatch ? question.maxMarks : 0,
        maxMarks: question.maxMarks,
        verdict: exactMatch ? 'correct' : 'incorrect',
        feedback:
          parsedFb.feedback ||
          (exactMatch
            ? `Well done! That is completely accurate.`
            : `Good try! Let's look closely at why another option fits better.`),
        mistakeExplanation: exactMatch
          ? ''
          : parsedFb.mistakeExplanation || `"${studentAns}" does not match the rule for ${question.conceptTag}.`,
        correctExplanation: parsedFb.correctExplanation || question.expectedAnswer,
      };
    } else {
      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: TUTOR_MODEL,
        generation_config: LOW_THINKING_CONFIG,
        store: false,
        system_instruction: `You are an experienced Grade 5 ${session.subject} human teacher grading ${studentName}'s written exam answer accurately and kindly.
NEVER embarrass the student or simply say "Wrong". Reward partial understanding fairly with partial marks! Do NOT start with any greeting ("Hello", "Hi", "Namaskaram", etc.); jump straight into feedback.
${subjectLang ? `Write feedback, mistakeExplanation, and correctExplanation strictly in ${subjectLang.englishName} (${subjectLang.scriptName} script).` : ''}`,
        input: `Question (${question.format}, max ${question.maxMarks} marks): ${question.prompt}
Concept tested: ${question.conceptTag}
Expected answer: ${question.expectedAnswer}
Grading rubric: ${question.rubric}
Student's answer: "${studentAns}"

Evaluate accurately and return JSON:
- verdict: "correct" (full understanding), "partial" (partially right), or "incorrect" (misunderstood)
- marksAwarded: number between 0 and ${question.maxMarks} (can use 0.5 increments)
- feedback: encouraging teacher note praising what is right and guiding improvement
- mistakeExplanation: specific explanation of any mistake or missing idea ("" if completely correct)
- correctExplanation: clear model explanation with reasoning (how & why)`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verdict: { type: 'string', enum: ['correct', 'partial', 'incorrect'] },
              marksAwarded: { type: 'number' },
              feedback: { type: 'string' },
              mistakeExplanation: { type: 'string' },
              correctExplanation: { type: 'string' },
            },
            required: ['verdict', 'marksAwarded', 'feedback', 'mistakeExplanation', 'correctExplanation'],
          },
        },
      });

      const graded = safeJsonParse<{
        verdict?: 'correct' | 'partial' | 'incorrect';
        marksAwarded?: number;
        feedback?: string;
        mistakeExplanation?: string;
        correctExplanation?: string;
      }>(interaction.output_text?.trim() ?? '{}', {});

      const clampedMarks = Math.min(
        question.maxMarks,
        Math.max(0, Math.round(Number(graded.marksAwarded ?? 0) * 2) / 2),
      );
      const verdict: ServerExamEvaluation['verdict'] =
        graded.verdict === 'correct' || graded.verdict === 'partial' || graded.verdict === 'incorrect'
          ? graded.verdict
          : clampedMarks >= question.maxMarks
            ? 'correct'
            : clampedMarks > 0
              ? 'partial'
              : 'incorrect';

      evalResult = {
        questionId: question.id,
        order: question.order,
        format: question.format,
        conceptTag: question.conceptTag,
        prompt: question.prompt,
        studentAnswer: studentAns,
        expectedAnswer: question.expectedAnswer,
        marksAwarded: clampedMarks,
        maxMarks: question.maxMarks,
        verdict,
        feedback: graded.feedback || `Thank you for answering thoughtfully, ${studentName}.`,
        mistakeExplanation: graded.mistakeExplanation ?? '',
        correctExplanation: graded.correctExplanation || question.expectedAnswer,
      };
    }

    session.evaluations.set(question.id, evalResult);
    const totalMarks = Array.from(session.evaluations.values()).reduce(
      (sum, e) => sum + e.marksAwarded,
      0,
    );
    const maxMarks = session.questions.reduce((sum, q) => sum + q.maxMarks, 0);

    res.json({
      evaluation: evalResult,
      answeredCount: session.evaluations.size,
      totalQuestions: session.questions.length,
      totalMarks,
      maxMarks,
    });
  } catch (error) {
    console.error('Chapter exam answer evaluation error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

const examCompleteSchema = z.object({
  sessionId: z.string().trim().min(1).max(128),
  durationSeconds: z.number().int().min(0).max(7200).default(120),
});

app.post('/api/exam/complete', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = examCompleteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam completion request.' });
    return;
  }
  const studentId = req.studentProfileId;
  const session = examSessions.get(parsed.data.sessionId);
  if (!session || !studentId || session.studentId !== studentId) {
    res.status(404).json({ error: 'Exam session expired or not found.' });
    return;
  }

  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const evaluations = session.questions
      .map((q) => session.evaluations.get(q.id))
      .filter((e): e is ServerExamEvaluation => Boolean(e));

    const maxMarks = session.questions.reduce((sum, q) => sum + q.maxMarks, 0) || 1;
    const totalMarks = Math.round(evaluations.reduce((sum, e) => sum + e.marksAwarded, 0) * 10) / 10;
    const scorePct = Math.min(100, Math.round((totalMarks / maxMarks) * 100));
    const passed = scorePct >= PASSING_EXAM_SCORE_PCT;

    const strongSet = new Set<string>();
    const weakSet = new Set<string>();
    for (const ev of evaluations) {
      if (ev.marksAwarded >= ev.maxMarks * 0.8) {
        strongSet.add(ev.conceptTag);
      } else {
        weakSet.add(ev.conceptTag);
      }
    }
    const weakAreas = Array.from(weakSet);
    const strongAreas = Array.from(strongSet).filter((s) => !weakSet.has(s));
    const revisionRecommendations = passed
      ? [`Great mastery of ${session.chapterTitle}! Keep practicing mental warm-ups occasionally.`]
      : weakAreas.length > 0
        ? weakAreas.map((w) => `Review "${w}" with fresh worked examples and retake the targeted check.`)
        : [`Revise the core concepts of ${session.chapterTitle} before attempting your retest.`];

    const correctCount = evaluations.filter((e) => e.verdict === 'correct').length;

    await tablesDB.createRow(databaseId, COLLECTIONS.quizResults, ID.unique(), {
      studentId,
      chapterId: session.chapterId,
      assessmentType: session.mode === 'retest' ? 'remedial_retest' : 'chapter_exam',
      totalQuestions: session.questions.length,
      correctAnswers: correctCount,
      scorePct,
      durationSeconds: parsed.data.durationSeconds,
      weakConcepts: JSON.stringify(weakAreas),
      detailedAnswers: JSON.stringify(
        evaluations.map((e) => ({
          questionId: e.questionId,
          prompt: e.prompt,
          selectedAnswer: e.studentAnswer,
          correctAnswer: e.expectedAnswer,
          isCorrect: e.verdict === 'correct',
          explanationEn: e.correctExplanation || e.feedback,
          explanationMl: '',
          pageRef: `${e.format} · ${e.marksAwarded}/${e.maxMarks}`,
        })),
      ),
      createdAt: new Date().toISOString(),
    });

    // Update studentProgress respecting the 80% chapter completion rule
    const existingProg = await tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [
      Query.equal('studentId', studentId),
      Query.equal('chapterId', session.chapterId),
      Query.limit(1),
    ]);
    const prevRow = existingProg.rows[0] as unknown as Record<string, unknown> | undefined;
    const addMinutes = Math.max(1, Math.round(parsed.data.durationSeconds / 60));

    if (prevRow) {
      const prevAccuracy = Number(prevRow['accuracyPct'] ?? 0);
      const bestAccuracy = Math.max(prevAccuracy, scorePct);
      const mastered = passed || (String(prevRow['status'] ?? '') === 'completed' && prevAccuracy >= 80);
      await tablesDB.updateRow(
        databaseId,
        COLLECTIONS.studentProgress,
        String(prevRow['$id']),
        {
          currentStep: 10,
          completionPct: mastered ? 100 : Math.max(Number(prevRow['completionPct'] ?? 0), 90),
          status: mastered ? 'completed' : 'in_progress',
          accuracyPct: bestAccuracy,
          correctCount: Number(prevRow['correctCount'] ?? 0) + correctCount,
          incorrectCount:
            Number(prevRow['incorrectCount'] ?? 0) + (session.questions.length - correctCount),
          timeSpentMinutes: Number(prevRow['timeSpentMinutes'] ?? 0) + addMinutes,
          lastAccessedAt: new Date().toISOString(),
        },
      );
    } else {
      await tablesDB.createRow(databaseId, COLLECTIONS.studentProgress, ID.unique(), {
        studentId,
        chapterId: session.chapterId,
        currentStep: 10,
        completionPct: passed ? 100 : 90,
        status: passed ? 'completed' : 'in_progress',
        accuracyPct: scorePct,
        correctCount,
        incorrectCount: session.questions.length - correctCount,
        timeSpentMinutes: addMinutes,
        adaptiveLevel: passed ? 2 : 1,
        lastAccessedAt: new Date().toISOString(),
      });
    }

    const pDoc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.studentProfiles,
      studentId,
    )) as unknown as Record<string, unknown>;
    await tablesDB.updateRow(databaseId, COLLECTIONS.studentProfiles, studentId, {
      weakTopics: JSON.stringify(weakAreas),
      strongTopics: JSON.stringify(strongAreas),
      totalMinutes: Number(pDoc['totalMinutes'] ?? 0) + addMinutes,
      updatedAt: new Date().toISOString(),
    });

    await tablesDB.createRow(databaseId, COLLECTIONS.learningHistory, ID.unique(), {
      studentId,
      chapterId: session.chapterId,
      activityType: session.mode === 'retest' ? 'remedial_retest' : 'chapter_exam',
      summary: `${session.mode === 'retest' ? 'Remedial Retest' : 'Chapter Exam'} on ${session.chapterTitle}: ${totalMarks}/${maxMarks} (${scorePct}%) — ${passed ? 'Passed (80%+)' : 'Needs Remedial Review'}`,
      durationMinutes: addMinutes,
      metadata: JSON.stringify({ scorePct, passed, weakAreas, strongAreas }),
      createdAt: new Date().toISOString(),
    });

    if (passed) {
      await unlockAchievement(
        studentId,
        `chapter_exam_pass_${session.chapterId}`,
        `Mastered ${session.chapterTitle} (${scorePct}%)`,
        `Passed the Chapter Examination for ${session.chapterTitle} with ${scorePct}%.`,
      );
    }

    await tablesDB.createRow(databaseId, COLLECTIONS.notifications, ID.unique(), {
      userId: req.appUser!.id,
      title: `Chapter Exam (${session.chapterTitle}): ${scorePct}%`,
      body: passed
        ? `Passed with ${totalMarks}/${maxMarks} (${scorePct}%). Next chapter unlocked!`
        : `Scored ${totalMarks}/${maxMarks} (${scorePct}%). Revise ${weakAreas.join(', ') || 'weak concepts'} and retake to reach 80%.`,
      category: 'report',
      isRead: false,
      createdAt: new Date().toISOString(),
    });

    res.json({
      summary: {
        sessionId: session.sessionId,
        chapterId: session.chapterId,
        mode: session.mode,
        passingScorePct: PASSING_EXAM_SCORE_PCT,
        totalMarks,
        maxMarks,
        scorePct,
        passed,
        strongAreas,
        weakAreas,
        revisionRecommendations,
        evaluations,
      },
    });
  } catch (error) {
    console.error('Chapter exam completion failed:', error);
    res.status(500).json({ error: 'Unable to save chapter examination result.' });
  }
});

// ---------------------------------------------------------------------------
// Textbook PDF / Image Uploads (Appwrite Storage + Gemini Multimodal Analysis)
// ---------------------------------------------------------------------------
app.get('/api/textbooks/uploads', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const list = await tablesDB.listRows(databaseId, COLLECTIONS.textbookUploads, [
      Query.orderDesc('$createdAt'),
      Query.limit(50),
    ]);
    res.json({
      uploads: list.rows.map((u) => {
        const d = u as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          title: String(d['title'] ?? ''),
          subject: normalizeSubjectName(d['subject'] ? String(d['subject']) : DEFAULT_SUBJECT),
          materialType: String(d['materialType'] ?? 'textbook'),
          chapterId: d['chapterId'] ? String(d['chapterId']) : null,
          fileName: String(d['fileName'] ?? ''),
          mimeType: String(d['mimeType'] ?? ''),
          fileSize: Number(d['fileSize'] ?? 0),
          aiAnalysisJson: safeJsonParse<Record<string, unknown>>(d['aiAnalysisJson'], {}),
          extractedPageRef: String(d['extractedPageRef'] ?? ''),
          unreadablePages: String(d['unreadablePages'] ?? ''),
          createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
    });
  } catch (error) {
    console.error('Uploads list error:', error);
    res.status(500).json({ error: 'Unable to load uploaded materials.' });
  }
});

app.delete(
  '/api/textbooks/uploads/:id',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const uploadId = String(req.params['id'] ?? '').trim();
    if (!uploadId) {
      res.status(400).json({ error: 'Upload ID is required.' });
      return;
    }
    try {
      const { tablesDB, storage, databaseId, bucketId } = getAdminAppwrite();
      const doc = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.textbookUploads,
        uploadId,
      )) as unknown as Record<string, unknown>;
      const storageFileId = String(doc['storageFileId'] ?? '').trim();
      if (storageFileId) {
        await storage.deleteFile(bucketId, storageFileId).catch(() => {});
      }
      await tablesDB.deleteRow(databaseId, COLLECTIONS.textbookUploads, uploadId);
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'textbook_upload_deleted',
        targetType: 'textbook_uploads',
        targetId: uploadId,
        details: { title: String(doc['title'] ?? ''), subject: String(doc['subject'] ?? '') },
      });
      res.json({ deleted: true, id: uploadId });
    } catch (error) {
      console.error('Delete textbook upload error:', error);
      res.status(500).json({ error: 'Unable to delete uploaded textbook file.' });
    }
  },
);

app.post(
  '/api/textbooks/upload',
  requireAuth,
  requireRole('super_admin', 'admin'),
  upload.single('file'),
  async (req: AuthRequest, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a PDF or image file.' });
      return;
    }

    const title = String(req.body?.title ?? file.originalname).trim().slice(0, 180);
    const subject = normalizeSubjectName(typeof req.body?.subject === 'string' ? req.body.subject : DEFAULT_SUBJECT);
    const materialType = ['textbook', 'worksheet', 'exam_paper', 'school_note'].includes(
      String(req.body?.materialType ?? ''),
    )
      ? String(req.body.materialType)
      : 'textbook';
    const chapterId = typeof req.body?.chapterId === 'string' ? req.body.chapterId.trim() : '';

    try {
      const { tablesDB, storage, databaseId, bucketId } = getAdminAppwrite();
      const inputFile = InputFile.fromBuffer(file.buffer, file.originalname);
      const uploadedFile = await storage.createFile(bucketId, ID.unique(), inputFile, [
        Permission.read(Role.users()),
      ]);

      let aiAnalysis: Record<string, unknown> = {};
      let extractedPageRef = '';
      let unreadablePages = '';

      if (file.size <= MAX_INLINE_AI_BYTES) {
        try {
          const ai = getGeminiClient();
          const blockType = file.mimetype === 'application/pdf' ? 'document' : 'image';
          const interaction = await ai.interactions.create({
            model: TUTOR_MODEL,
            generation_config: LOW_THINKING_CONFIG,
            store: false,
            system_instruction:
              `Extract real Grade 5 ${subject} chapter info from the uploaded textbook file. Never invent missing text. Report blurry or unreadable pages in unreadablePages.`,
            input: [
              { type: blockType, mime_type: file.mimetype, data: file.buffer.toString('base64') },
              {
                type: 'text',
                text: `Analyze this uploaded ${subject} ${materialType} and return JSON with detectedChapterTitle, printedPages, summary, and unreadablePages.`,
              },
            ],
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  detectedChapterTitle: { type: 'string' },
                  printedPages: { type: 'string' },
                  summary: { type: 'string' },
                  unreadablePages: { type: 'string' },
                },
                required: ['detectedChapterTitle', 'printedPages', 'summary', 'unreadablePages'],
              },
            },
          });
          aiAnalysis = safeJsonParse<Record<string, unknown>>(interaction.output_text?.trim() ?? '{}', {});
          extractedPageRef = String(aiAnalysis['printedPages'] ?? '');
          unreadablePages = String(aiAnalysis['unreadablePages'] ?? '');
        } catch (aiErr) {
          console.error('Gemini document analysis failed:', aiErr);
          aiAnalysis = { summary: 'File stored in Appwrite Storage; AI analysis could not run yet.' };
        }
      } else {
        aiAnalysis = {
          summary:
            'Large file stored safely in Appwrite Storage. Files over 12 MB skip automatic page scanning to stay fast — split by chapter PDF if you want AI page extraction.',
        };
      }

      const doc = await tablesDB.createRow(databaseId, COLLECTIONS.textbookUploads, ID.unique(), {
        uploadedByUserId: req.appUser!.id,
        title,
        subject,
        materialType,
        chapterId,
        fileName: file.originalname.slice(0, 200),
        mimeType: file.mimetype,
        fileSize: file.size,
        storageFileId: uploadedFile.$id,
        aiAnalysisJson: JSON.stringify(aiAnalysis),
        extractedPageRef,
        unreadablePages,
        createdAt: new Date().toISOString(),
      });

      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'textbook_uploaded',
        targetType: 'textbook_uploads',
        targetId: doc.$id,
        details: { title, subject, materialType, storageFileId: uploadedFile.$id },
      });

      res.status(201).json({
        upload: {
          id: doc.$id,
          title,
          subject,
          materialType,
          chapterId: chapterId || null,
          fileName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          aiAnalysisJson: aiAnalysis,
          extractedPageRef,
          unreadablePages,
          createdAt: doc.$createdAt,
        },
      });
    } catch (error) {
      console.error('Appwrite upload error:', error);
      res.status(500).json({ error: 'Unable to upload file to Appwrite Storage.' });
    }
  },
);

const registerUploadSchema = z.object({
  storageFileId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(180),
  subject: z.string().trim().max(64).optional().default(DEFAULT_SUBJECT),
  materialType: z.enum(['textbook', 'worksheet', 'exam_paper', 'school_note']).default('textbook'),
  chapterId: z.string().trim().max(128).optional().default(''),
});

// Registers a file uploaded directly from browser -> Appwrite Storage (bypasses Vercel 4.5 MB body limit)
app.post(
  '/api/textbooks/register',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = registerUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload metadata.' });
      return;
    }

    const { storageFileId, title, materialType, chapterId } = parsed.data;
    const subject = normalizeSubjectName(parsed.data.subject);
    try {
      const { tablesDB, storage, databaseId, bucketId } = getAdminAppwrite();
      const storedFile = await storage.getFile(bucketId, storageFileId);

      if (!ALLOWED_UPLOAD_MIMES.has(storedFile.mimeType)) {
        await storage.deleteFile(bucketId, storageFileId).catch(() => {});
        res.status(400).json({ error: 'Only PDF, PNG, JPEG, and WebP files are allowed.' });
        return;
      }
      if (storedFile.sizeOriginal > MAX_UPLOAD_BYTES) {
        await storage.deleteFile(bucketId, storageFileId).catch(() => {});
        res.status(400).json({ error: 'File exceeds the 50 MB upload limit.' });
        return;
      }

      let aiAnalysis: Record<string, unknown> = {};
      let extractedPageRef = '';
      let unreadablePages = '';

      if (storedFile.sizeOriginal <= MAX_INLINE_AI_BYTES) {
        try {
          const downloaded = await storage.getFileDownload(bucketId, storageFileId);
          const buffer = Buffer.from(downloaded);
          const ai = getGeminiClient();
          const blockType = storedFile.mimeType === 'application/pdf' ? 'document' : 'image';
          const interaction = await ai.interactions.create({
            model: TUTOR_MODEL,
            generation_config: LOW_THINKING_CONFIG,
            store: false,
            system_instruction:
              `Extract real Grade 5 ${subject} chapter info from the uploaded textbook file. Never invent missing text. Report blurry or unreadable pages in unreadablePages.`,
            input: [
              { type: blockType, mime_type: storedFile.mimeType, data: buffer.toString('base64') },
              {
                type: 'text',
                text: `Analyze this uploaded ${subject} ${materialType} and return JSON with detectedChapterTitle, printedPages, summary, and unreadablePages.`,
              },
            ],
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  detectedChapterTitle: { type: 'string' },
                  printedPages: { type: 'string' },
                  summary: { type: 'string' },
                  unreadablePages: { type: 'string' },
                },
                required: ['detectedChapterTitle', 'printedPages', 'summary', 'unreadablePages'],
              },
            },
          });
          aiAnalysis = safeJsonParse<Record<string, unknown>>(interaction.output_text?.trim() ?? '{}', {});
          extractedPageRef = String(aiAnalysis['printedPages'] ?? '');
          unreadablePages = String(aiAnalysis['unreadablePages'] ?? '');
        } catch (aiErr) {
          console.error('Gemini document analysis failed:', aiErr);
          aiAnalysis = { summary: 'File stored in Appwrite Storage; AI analysis could not run yet.' };
        }
      } else {
        aiAnalysis = {
          summary:
            'Large file stored safely in Appwrite Storage (direct chunked upload). Files over 12 MB skip automatic page scanning to stay fast — split by chapter PDF if you want AI page extraction.',
        };
      }

      const doc = await tablesDB.createRow(databaseId, COLLECTIONS.textbookUploads, ID.unique(), {
        uploadedByUserId: req.appUser!.id,
        title,
        subject,
        materialType,
        chapterId,
        fileName: storedFile.name.slice(0, 200),
        mimeType: storedFile.mimeType,
        fileSize: storedFile.sizeOriginal,
        storageFileId: storedFile.$id,
        aiAnalysisJson: JSON.stringify(aiAnalysis),
        extractedPageRef,
        unreadablePages,
        createdAt: new Date().toISOString(),
      });

      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'textbook_uploaded',
        targetType: 'textbook_uploads',
        targetId: doc.$id,
        details: { title, subject, materialType, storageFileId: storedFile.$id, direct: true },
      });

      res.status(201).json({
        upload: {
          id: doc.$id,
          title,
          subject,
          materialType,
          chapterId: chapterId || null,
          fileName: storedFile.name,
          mimeType: storedFile.mimeType,
          fileSize: storedFile.sizeOriginal,
          aiAnalysisJson: aiAnalysis,
          extractedPageRef,
          unreadablePages,
          createdAt: doc.$createdAt,
        },
      });
    } catch (error) {
      console.error('Register direct upload error:', error);
      res.status(500).json({ error: 'Unable to register uploaded file in Appwrite.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Reports, Homework, Admin & Super Admin RBAC
// ---------------------------------------------------------------------------
app.get('/api/reports/summary', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const user = req.appUser!;
    let accessibleRes;
    if (user.role === 'super_admin' || user.role === 'admin') {
      accessibleRes = await tablesDB.listRows(databaseId, COLLECTIONS.studentProfiles, [Query.limit(20)]);
    } else if (user.role === 'parent') {
      accessibleRes = await tablesDB.listRows(databaseId, COLLECTIONS.studentProfiles, [
        Query.equal('parentUserId', user.id),
      ]);
    } else if (req.studentProfileId) {
      const single = await tablesDB.getRow(databaseId, COLLECTIONS.studentProfiles, req.studentProfileId);
      accessibleRes = { rows: [single] };
    } else {
      accessibleRes = { rows: [] };
    }

    const students = accessibleRes.rows.map((s) => mapProfile(s as unknown as Record<string, unknown>));
    const reqSid = typeof req.query['studentId'] === 'string' ? req.query['studentId'].trim() : '';
    const activeStudent = reqSid ? students.find((s) => s.id === reqSid) ?? null : students[0] ?? null;

    if (!activeStudent) {
      res.json({ students, activeStudent: null, progress: [], results: [], history: [], chapters: [], homework: [], doubtAnalytics: null });
      return;
    }

    const [progRes, quizRes, histRes, chRes, hwRes] = await Promise.all([
      tablesDB.listRows(databaseId, COLLECTIONS.studentProgress, [Query.equal('studentId', activeStudent.id), Query.limit(50)]),
      tablesDB.listRows(databaseId, COLLECTIONS.quizResults, [Query.equal('studentId', activeStudent.id), Query.orderDesc('$createdAt'), Query.limit(20)]),
      tablesDB.listRows(databaseId, COLLECTIONS.learningHistory, [Query.equal('studentId', activeStudent.id), Query.orderDesc('$createdAt'), Query.limit(100)]),
      tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [Query.orderAsc('chapterNumber'), Query.limit(50)]),
      tablesDB.listRows(databaseId, COLLECTIONS.homework, [Query.equal('studentId', activeStudent.id), Query.orderDesc('$createdAt'), Query.limit(30)]),
    ]);

    const conceptCounts = new Map<string, number>();
    const understoodSet = new Set<string>();
    let questionsAsked = 0;
    let doubtsResolved = 0;
    let resolutionSecSum = 0;
    let resolutionCount = 0;

    for (const h of histRes.rows) {
      const d = h as unknown as Record<string, unknown>;
      const actType = String(d['activityType'] ?? '');
      const meta = safeJsonParse<Record<string, unknown>>(d['metadata'], {});
      if (actType === 'doubt_question') {
        questionsAsked += 1;
        const concept = String(meta['concept'] ?? '').trim();
        if (concept) {
          conceptCounts.set(concept, (conceptCounts.get(concept) ?? 0) + 1);
        }
      } else if (actType === 'doubt_resolved') {
        const understood = meta['understood'] !== false;
        const concept = String(meta['concept'] ?? '').trim();
        const secs = Number(meta['resolutionSeconds'] ?? 0);
        const repeatCount = Number(meta['repeatCount'] ?? 1);
        if (understood) {
          doubtsResolved += 1;
          if (concept) understoodSet.add(concept);
        }
        if (secs > 0) {
          resolutionSecSum += secs;
          resolutionCount += 1;
        }
        if (concept && repeatCount > 1 && !conceptCounts.has(concept)) {
          conceptCounts.set(concept, repeatCount);
        }
      }
    }

    const repeatedConcepts = [...conceptCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([concept, count]) => ({ concept, count }));

    res.json({
      students,
      activeStudent,
      progress: progRes.rows.map((p) => mapProgress(p as unknown as Record<string, unknown>)),
      results: quizRes.rows.map((r) => {
        const d = r as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          studentId: String(d['studentId'] ?? ''),
          chapterId: d['chapterId'] ? String(d['chapterId']) : null,
          assessmentType: String(d['assessmentType'] ?? 'chapter'),
          totalQuestions: Number(d['totalQuestions'] ?? 0),
          correctAnswers: Number(d['correctAnswers'] ?? 0),
          scorePct: Number(d['scorePct'] ?? 0),
          durationSeconds: Number(d['durationSeconds'] ?? 0),
          weakConcepts: safeJsonParse<string[]>(d['weakConcepts'], []),
          detailedAnswers: safeJsonParse<Array<Record<string, unknown>>>(d['detailedAnswers'], []),
          createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
      history: histRes.rows
        .filter((h) => String((h as unknown as Record<string, unknown>)['activityType'] ?? '') !== 'archived_chat')
        .slice(0, 50)
        .map((h) => {
          const d = h as unknown as Record<string, unknown>;
          return {
            id: String(d['$id']),
            studentId: String(d['studentId'] ?? ''),
            chapterId: d['chapterId'] ? String(d['chapterId']) : null,
            activityType: String(d['activityType'] ?? ''),
            summary: String(d['summary'] ?? ''),
            durationMinutes: Number(d['durationMinutes'] ?? 0),
            createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
          };
        }),
      chapters: chRes.rows.map((c) => mapChapterDoc(c as unknown as Record<string, unknown>)),
      homework: hwRes.rows.map((h) => {
        const d = h as unknown as Record<string, unknown>;
        return {
          id: String(d['$id']),
          studentId: String(d['studentId'] ?? ''),
          chapterId: String(d['chapterId'] ?? ''),
          title: String(d['title'] ?? ''),
          instructions: String(d['instructions'] ?? ''),
          pageRef: String(d['pageRef'] ?? ''),
          dueDate: String(d['dueDate'] ?? ''),
          status: (d['status'] as 'assigned' | 'completed' | 'reviewed') ?? 'assigned',
          scorePct: d['scorePct'] !== undefined && d['scorePct'] !== null ? Number(d['scorePct']) : null,
          createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
        };
      }),
      doubtAnalytics: {
        questionsAsked,
        doubtsResolved,
        avgResolutionSeconds: resolutionCount > 0 ? Math.round(resolutionSecSum / resolutionCount) : 0,
        repeatedConcepts,
        understoodConcepts: [...understoodSet].slice(0, 8),
      },
    });
  } catch (error) {
    console.error('Reports error:', error);
    res.status(500).json({ error: 'Unable to load reports.' });
  }
});

const createHomeworkSchema = z.object({
  studentId: z.string().trim().min(1).max(128),
  chapterId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(2).max(180),
  instructions: z.string().trim().min(2).max(1500),
  pageRef: z.string().trim().max(100).default(''),
  dueDate: z.string().trim().min(4).max(32),
});

app.post(
  '/api/homework',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = createHomeworkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid homework fields.' });
      return;
    }
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const doc = await tablesDB.createRow(databaseId, COLLECTIONS.homework, ID.unique(), {
        ...parsed.data,
        assignedByUserId: req.appUser!.id,
        status: 'assigned',
        scorePct: 0,
        createdAt: new Date().toISOString(),
      });
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'homework_assigned',
        targetType: 'homework',
        targetId: doc.$id,
      });
      res.status(201).json({ homework: doc });
    } catch (error) {
      console.error('Assign homework error:', error);
      res.status(500).json({ error: 'Unable to assign homework.' });
    }
  },
);

app.patch('/api/homework/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const hwId = String(req.params['id'] ?? '').trim();
  if (!hwId) {
    res.status(400).json({ error: 'Invalid homework ID.' });
    return;
  }
  try {
    const { tablesDB, databaseId } = getAdminAppwrite();
    const doc = (await tablesDB.getRow(
      databaseId,
      COLLECTIONS.homework,
      hwId,
    )) as unknown as Record<string, unknown>;
    if (!(await canAccessStudent(req.appUser!, String(doc['studentId'] ?? '')))) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const isAdmin = req.appUser!.role === 'super_admin' || req.appUser!.role === 'admin';
    const nextStatus =
      isAdmin && ['assigned', 'completed', 'reviewed'].includes(String(req.body?.status))
        ? String(req.body.status)
        : 'completed';
    const updated = await tablesDB.updateRow(databaseId, COLLECTIONS.homework, hwId, {
      status: nextStatus,
    });
    res.json({ homework: updated });
  } catch (error) {
    console.error('Homework update error:', error);
    res.status(500).json({ error: 'Unable to update homework.' });
  }
});

app.get(
  '/api/admin/overview',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const [usersRes, studentsRes, quizRes, uploadRes, histRes, settings, aiConfig] =
        await Promise.all([
          tablesDB.listRows(databaseId, COLLECTIONS.users, [Query.limit(100)]),
          tablesDB.listRows(databaseId, COLLECTIONS.studentProfiles, [Query.limit(50)]),
          tablesDB.listRows(databaseId, COLLECTIONS.quizResults, [Query.limit(100)]),
          tablesDB.listRows(databaseId, COLLECTIONS.textbookUploads, [Query.limit(100)]),
          tablesDB.listRows(databaseId, COLLECTIONS.learningHistory, [
            Query.orderDesc('$createdAt'),
            Query.limit(30),
          ]),
          getGlobalSettings(),
          getActiveAiConfig(),
        ]);

      const scores = quizRes.rows.map((q) =>
        Number((q as unknown as Record<string, unknown>)['scorePct'] ?? 0),
      );
      const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

      res.json({
        counts: {
          users: usersRes.total,
          students: studentsRes.total,
          quizzesCompleted: quizRes.total,
          uploads: uploadRes.total,
          averageAccuracyPct: avg,
        },
        students: studentsRes.rows.map((s) => mapProfile(s as unknown as Record<string, unknown>)),
        recentActivity: histRes.rows.map((h) => {
          const d = h as unknown as Record<string, unknown>;
          return {
            id: String(d['$id']),
            studentId: String(d['studentId'] ?? ''),
            chapterId: d['chapterId'] ? String(d['chapterId']) : null,
            activityType: String(d['activityType'] ?? ''),
            summary: String(d['summary'] ?? ''),
            durationMinutes: Number(d['durationMinutes'] ?? 0),
            createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
          };
        }),
        settings,
        aiConfig,
      });
    } catch (error) {
      console.error('Admin overview failed:', error);
      res.status(500).json({ error: 'Unable to load admin overview.' });
    }
  },
);

app.get(
  '/api/admin/users',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const queries =
        req.appUser!.role === 'super_admin'
          ? [Query.orderDesc('$createdAt'), Query.limit(100)]
          : [Query.equal('role', ['user', 'parent']), Query.orderDesc('$createdAt'), Query.limit(100)];
      const list = await tablesDB.listRows(databaseId, COLLECTIONS.users, queries);
      res.json({
        users: list.rows.map((u) => {
          const d = u as unknown as Record<string, unknown>;
          return {
            id: String(d['$id']),
            uid: String(d['uid'] ?? ''),
            email: String(d['email'] ?? ''),
            displayName: String(d['displayName'] ?? ''),
            role: (d['role'] as UserRole) ?? 'user',
            status: (d['status'] as 'active' | 'suspended') ?? 'active',
            preferredLanguage: String(d['preferredLanguage'] ?? 'en'),
          };
        }),
      });
    } catch (error) {
      console.error('Users list error:', error);
      res.status(500).json({ error: 'Unable to list users.' });
    }
  },
);

const roleSchema = z.object({
  role: z.enum(['super_admin', 'admin', 'parent', 'user']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const targetId = String(req.params['id'] ?? '').trim();
    const parsed = roleSchema.safeParse(req.body);
    if (!targetId || !parsed.success) {
      res.status(400).json({ error: 'Invalid role update request.' });
      return;
    }
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const target = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.users,
        targetId,
      )) as unknown as Record<string, unknown>;

      if (
        target['role'] === 'super_admin' &&
        ((parsed.data.role && parsed.data.role !== 'super_admin') ||
          parsed.data.status === 'suspended')
      ) {
        const superAdmins = await tablesDB.listRows(databaseId, COLLECTIONS.users, [
          Query.equal('role', 'super_admin'),
          Query.equal('status', 'active'),
          Query.limit(5),
        ]);
        if (superAdmins.total <= 1) {
          res.status(400).json({ error: 'Cannot demote or suspend the last active Super Admin.' });
          return;
        }
      }

      const updated = await tablesDB.updateRow(databaseId, COLLECTIONS.users, targetId, {
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
      });

      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'user_role_updated',
        targetType: 'users',
        targetId,
        details: { nextRole: parsed.data.role, status: parsed.data.status },
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Role update failed:', error);
      res.status(500).json({ error: 'Unable to update user role.' });
    }
  },
);

app.patch(
  '/api/admin/students/:id/assign',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const studentId = String(req.params['id'] ?? '').trim();
    if (!studentId) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const isSuper = req.appUser!.role === 'super_admin';
      const existing = (await tablesDB.getRow(
        databaseId,
        COLLECTIONS.studentProfiles,
        studentId,
      )) as unknown as Record<string, unknown>;

      const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length > 0) {
        updates['fullName'] = req.body.fullName.trim().slice(0, 80);
      }
      if (typeof req.body?.grade === 'string' && req.body.grade.trim().length > 0) {
        updates['grade'] = req.body.grade.trim().slice(0, 40);
      }
      if (typeof req.body?.school === 'string' && req.body.school.trim().length > 0) {
        updates['school'] = req.body.school.trim().slice(0, 200);
      }
      if (isSuper && typeof req.body?.monitoringEnabled === 'boolean') {
        updates['monitoringEnabled'] = req.body.monitoringEnabled;
      }
      if (isSuper && typeof req.body?.parentUserId === 'string') {
        updates['parentUserId'] = req.body.parentUserId;
      }
      if (isSuper && typeof req.body?.teacherUserId === 'string') {
        updates['teacherUserId'] = req.body.teacherUserId;
      }

      const updated = await tablesDB.updateRow(
        databaseId,
        COLLECTIONS.studentProfiles,
        studentId,
        updates,
      );
      studentNameCache.delete(studentId);

      // Sync linked user's displayName when renaming a student account
      const linkedUserId = String(existing['userId'] ?? '').trim();
      if (typeof updates['fullName'] === 'string' && linkedUserId) {
        try {
          const userDoc = (await tablesDB.getRow(
            databaseId,
            COLLECTIONS.users,
            linkedUserId,
          )) as unknown as Record<string, unknown>;
          if (String(userDoc['role'] ?? 'user') === 'user') {
            await tablesDB.updateRow(databaseId, COLLECTIONS.users, linkedUserId, {
              displayName: updates['fullName'],
            });
          }
        } catch {
          // Non-fatal if linked user record is missing
        }
      }

      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'student_profile_updated',
        targetType: 'student_profiles',
        targetId: studentId,
        details: {
          fullName: updates['fullName'],
          grade: updates['grade'],
        },
      });

      res.json({ student: mapProfile(updated as unknown as Record<string, unknown>) });
    } catch (error) {
      console.error('Student update error:', error);
      res.status(500).json({ error: 'Unable to update student settings.' });
    }
  },
);

const aiConfigSchema = z.object({
  teacherName: z.string().trim().min(2).max(80),
  avatarStyle: z.enum(['classic_teal', 'warm_amber', 'academic_slate']),
  voiceName: z.string().trim().min(2).max(40),
  personality: z.string().trim().min(2).max(1000),
  englishRatioPct: z.coerce.number().int().min(70).max(100),
  malayalamAssistEnabled: z.boolean(),
  systemPromptAddon: z.string().trim().max(2000).optional().default(''),
});

app.patch(
  '/api/admin/ai-config',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = aiConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue
          ? `Invalid AI teacher setting (${firstIssue.path.join('.') || 'field'}): ${firstIssue.message}`
          : 'Invalid AI teacher configuration.',
      });
      return;
    }
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const payload = {
        ...parsed.data,
        configKey: 'default',
        updatedByUserId: req.appUser!.id,
        updatedAt: new Date().toISOString(),
      };

      const existingRes = await tablesDB.listRows(databaseId, COLLECTIONS.aiConfigurations, [
        Query.equal('configKey', 'default'),
        Query.limit(1),
      ]);
      const existingRow = existingRes.rows[0] as Record<string, unknown> | undefined;

      let updated: unknown;
      if (existingRow?.['$id']) {
        updated = await tablesDB.updateRow(
          databaseId,
          COLLECTIONS.aiConfigurations,
          String(existingRow['$id']),
          payload,
        );
      } else {
        try {
          updated = await tablesDB.createRow(
            databaseId,
            COLLECTIONS.aiConfigurations,
            'default',
            payload,
          );
        } catch (createErr) {
          if ((createErr as { code?: number })?.code === 409) {
            updated = await tablesDB.updateRow(
              databaseId,
              COLLECTIONS.aiConfigurations,
              'default',
              payload,
            );
          } else {
            throw createErr;
          }
        }
      }

      invalidateConfigCaches();
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'ai_config_updated',
        targetType: 'ai_configurations',
        targetId: String((updated as Record<string, unknown>)?.['$id'] ?? 'default'),
      });
      res.json({ aiConfig: updated });
    } catch (error) {
      console.error('AI config update error:', error);
      const detail = error instanceof Error ? error.message : 'Unable to save AI teacher settings.';
      res.status(500).json({ error: detail });
    }
  },
);

app.patch(
  '/api/admin/settings',
  requireAuth,
  requireRole('super_admin', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const body = req.body ?? {};
      const current = await getGlobalSettings();
      const isSuper = req.appUser!.role === 'super_admin';
      const nextAppName =
        typeof body.appName === 'string' && body.appName.trim().length > 0
          ? body.appName.trim().slice(0, 120)
          : current.appName || DEFAULT_SETTINGS.appName;
      const nextSchoolName =
        typeof body.schoolName === 'string' && body.schoolName.trim().length > 0
          ? body.schoolName.trim().slice(0, 200)
          : current.schoolName || DEFAULT_SETTINGS.schoolName;

      const payload = {
        settingKey: 'global',
        appName: nextAppName,
        schoolName: nextSchoolName,
        defaultLanguage: isSuper
          ? body.defaultLanguage === 'ml'
            ? 'ml'
            : 'en'
          : current.defaultLanguage,
        monitoringGlobalEnabled: isSuper
          ? Boolean(body.monitoringGlobalEnabled ?? current.monitoringGlobalEnabled)
          : current.monitoringGlobalEnabled,
        notificationsEnabled: isSuper
          ? Boolean(body.notificationsEnabled ?? current.notificationsEnabled)
          : current.notificationsEnabled,
        maintenanceMode: isSuper
          ? Boolean(body.maintenanceMode ?? current.maintenanceMode)
          : current.maintenanceMode,
        dailyScheduleJson: JSON.stringify(
          isSuper && body.dailyScheduleJson ? body.dailyScheduleJson : current.dailyScheduleJson,
        ),
        enabledModulesJson: JSON.stringify(
          isSuper && body.enabledModulesJson ? body.enabledModulesJson : current.enabledModulesJson,
        ),
        updatedAt: new Date().toISOString(),
      };

      const existingRes = await tablesDB.listRows(databaseId, COLLECTIONS.applicationSettings, [
        Query.equal('settingKey', 'global'),
        Query.limit(1),
      ]);
      const existingRow = existingRes.rows[0] as Record<string, unknown> | undefined;

      let updated: unknown;
      if (existingRow?.['$id']) {
        updated = await tablesDB.updateRow(
          databaseId,
          COLLECTIONS.applicationSettings,
          String(existingRow['$id']),
          payload,
        );
      } else {
        try {
          updated = await tablesDB.createRow(
            databaseId,
            COLLECTIONS.applicationSettings,
            'global',
            payload,
          );
        } catch (createErr) {
          if ((createErr as { code?: number })?.code === 409) {
            updated = await tablesDB.updateRow(
              databaseId,
              COLLECTIONS.applicationSettings,
              'global',
              payload,
            );
          } else {
            throw createErr;
          }
        }
      }

      invalidateConfigCaches();
      await recordAuditLog({
        actorUserId: req.appUser!.id,
        actorEmail: req.appUser!.email,
        action: 'global_settings_updated',
        targetType: 'application_settings',
        targetId: String((updated as Record<string, unknown>)?.['$id'] ?? 'global'),
      });
      res.json({ settings: updated });
    } catch (error) {
      console.error('Settings update error:', error);
      const detail = error instanceof Error ? error.message : 'Unable to save global settings.';
      res.status(500).json({ error: detail });
    }
  },
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('super_admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const list = await tablesDB.listRows(databaseId, COLLECTIONS.auditLogs, [
        Query.orderDesc('$createdAt'),
        Query.limit(100),
      ]);
      res.json({
        logs: list.rows.map((l) => {
          const d = l as unknown as Record<string, unknown>;
          return {
            id: String(d['$id']),
            actorEmail: String(d['actorEmail'] ?? 'system'),
            action: String(d['action'] ?? ''),
            targetType: String(d['targetType'] ?? ''),
            targetId: String(d['targetId'] ?? ''),
            createdAt: String(d['createdAt'] ?? d['$createdAt'] ?? ''),
          };
        }),
      });
    } catch (error) {
      console.error('Audit logs error:', error);
      res.status(500).json({ error: 'Unable to load audit logs.' });
    }
  },
);

app.get(
  '/api/admin/export',
  requireAuth,
  requireRole('super_admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const { tablesDB, databaseId } = getAdminAppwrite();
      const [chapters, settings, aiConfig, results] = await Promise.all([
        tablesDB.listRows(databaseId, COLLECTIONS.textbookChapters, [Query.limit(200)]),
        getGlobalSettings(),
        getActiveAiConfig(),
        tablesDB.listRows(databaseId, COLLECTIONS.quizResults, [Query.limit(200)]),
      ]);
      res.setHeader('Content-Disposition', 'attachment; filename="aaliyas-math-buddy-appwrite-export.json"');
      res.json({
        exportedAt: new Date().toISOString(),
        backend: 'appwrite',
        chapters: chapters.rows,
        settings,
        aiConfig,
        quizResultsSummary: results.rows,
      });
    } catch (error) {
      console.error('Export failed:', error);
      res.status(500).json({ error: 'Unable to export backup.' });
    }
  },
);

app.use((err: Error, _req: Request, res: Response, _next: express.NextFunction) => {
  console.error('API error:', err);
  res.status(400).json({ error: err.message || 'Invalid request.' });
});
