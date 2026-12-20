import { asc, count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aiConfigurations,
  applicationSettings,
  auditLogs,
  learningLessons,
  quizQuestions,
  textbookChapters,
} from './schema.ts';
import {
  DEFAULT_DAILY_SCHEDULE,
  SUPPLEMENTARY_QUESTIONS_SEED,
  TEXTBOOK_CHAPTERS_SEED,
} from './curriculum.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const existingChapters = await db.select({ n: count() }).from(textbookChapters);
      if ((existingChapters[0]?.n ?? 0) === 0) {
        for (const ch of TEXTBOOK_CHAPTERS_SEED) {
          const inserted = await db
            .insert(textbookChapters)
            .values({
              chapterNumber: ch.chapterNumber,
              title: ch.title,
              startPage: ch.startPage,
              endPage: ch.endPage,
              visualMode: ch.visualMode,
              summary: ch.summary,
              malayalamSummary: ch.malayalamSummary,
              learningObjectives: ch.learningObjectives,
              keyDefinitions: ch.keyDefinitions,
              formulas: ch.formulas,
              workedExamples: ch.workedExamples,
            })
            .onConflictDoNothing()
            .returning({ id: textbookChapters.id });

          const chapterId = inserted[0]?.id;
          if (chapterId) {
            // Seed structured lessons following the 10-step methodology
            await db
              .insert(learningLessons)
              .values([
                {
                  chapterId,
                  lessonOrder: 1,
                  stepIndex: 1,
                  title: `Introducing ${ch.title}`,
                  pageRef: `pp. ${ch.startPage}–${ch.endPage}`,
                  objective: ch.learningObjectives[0] ?? `Understand ${ch.title}`,
                  contentEn: ch.summary,
                  contentMl: ch.malayalamSummary,
                  blackboardSteps: ch.learningObjectives.slice(0, 3),
                  realLifeContext: 'Kerala daily life examples (school, market in ₹, travel, and home).',
                  isAiSupplementary: true,
                },
                {
                  chapterId,
                  lessonOrder: 2,
                  stepIndex: 4,
                  title: ch.workedExamples[0]?.title ?? `Worked Walkthrough: ${ch.title}`,
                  pageRef: ch.workedExamples[0]?.pageRef ?? `pp. ${ch.startPage}–${ch.endPage}`,
                  objective: `Follow a step-by-step demonstration for ${ch.title}`,
                  contentEn: ch.workedExamples[0]?.problem ?? ch.summary,
                  contentMl: ch.malayalamSummary,
                  blackboardSteps: ch.workedExamples[0]?.steps ?? [],
                  realLifeContext: `Answer: ${ch.workedExamples[0]?.answer ?? ''}`,
                  isAiSupplementary: true,
                },
              ])
              .onConflictDoNothing();
          }
        }
      }

      const existingQuestions = await db.select({ n: count() }).from(quizQuestions);
      if ((existingQuestions[0]?.n ?? 0) === 0) {
        const chapterRows = await db
          .select({ id: textbookChapters.id, chapterNumber: textbookChapters.chapterNumber })
          .from(textbookChapters)
          .orderBy(asc(textbookChapters.chapterNumber));
        const byNum = new Map(chapterRows.map((c) => [c.chapterNumber, c.id]));

        for (const q of SUPPLEMENTARY_QUESTIONS_SEED) {
          const chId = byNum.get(q.chapterNumber);
          if (!chId) continue;
          await db.insert(quizQuestions).values({
            chapterId: chId,
            difficulty: q.difficulty,
            questionType: q.questionType,
            prompt: q.prompt,
            options: q.options,
            correctAnswer: q.correctAnswer,
            hint: q.hint,
            explanationEn: q.explanationEn,
            explanationMl: q.explanationMl,
            pageRef: q.pageRef,
            sourceType: 'ai_supplementary',
          });
        }
      }

      await db
        .insert(aiConfigurations)
        .values({
          configKey: 'default',
          teacherName: 'Meera Teacher',
          avatarStyle: 'classic_teal',
          voiceName: 'en-IN',
          personality:
            'Warm, patient, encouraging primary-school mathematics teacher who teaches step by step and never just hands out the final answer.',
          englishRatioPct: 92,
          malayalamAssistEnabled: true,
          systemPromptAddon:
            'Primary student is Aaliya in Grade 5 at The Oxford School, Trivandrum, Kerala, India. Use familiar Indian examples and INR (₹).',
        })
        .onConflictDoNothing();

      await db
        .insert(applicationSettings)
        .values({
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
        })
        .onConflictDoNothing();
    } catch (error) {
      seedPromise = null;
      console.error('Seed initialization failed:', error);
      throw new Error('Failed to initialize curriculum data.', { cause: error });
    }
  })();

  return seedPromise;
}

export async function recordAuditLog(params: {
  actorUserId?: number | null;
  actorEmail?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? 'system',
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? '',
      details: params.details ?? {},
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function getActiveAiConfig() {
  const rows = await db
    .select()
    .from(aiConfigurations)
    .where(eq(aiConfigurations.configKey, 'default'))
    .limit(1);
  return rows[0] ?? null;
}

export async function getGlobalSettings() {
  const rows = await db
    .select()
    .from(applicationSettings)
    .where(eq(applicationSettings.settingKey, 'global'))
    .limit(1);
  return rows[0] ?? null;
}
