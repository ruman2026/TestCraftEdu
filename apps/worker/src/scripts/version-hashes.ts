/**
 * Recomputes `versionHash` from the stored rows of random versions (PRD M.11 restore test), with the
 * same function the import uses. Selects answer tables, so it runs only off the VPS, against a
 * restored copy. Reports ids and counts, never content.
 */
import { computeVersionHash, type PreparedVersion } from '@hsc/content-format';
import type { PrismaClient } from '@hsc/db';

const rich = (source: string) => ({ source, html: '' });
const optional = (source: string | null) => (source === null ? null : rich(source));

export async function verifyVersionHashes(
  prisma: PrismaClient,
  sampleSize = 100,
): Promise<{ checked: number; mismatched: string[] }> {
  const picked = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "QuestionVersion" ORDER BY random() LIMIT ${sampleSize}`;
  const mismatched: string[] = [];
  for (const { id } of picked) {
    const v = await prisma.questionVersion.findUniqueOrThrow({
      where: { id },
      select: {
        versionHash: true,
        language: true,
        stemSource: true,
        mcqFormat: true,
        difficulty: true,
        defaultMarks: true,
        question: { select: { type: true } },
        stimulusGroup: { select: { contentHash: true } },
        options: { select: { id: true, position: true, bodySource: true } },
        answerKey: { select: { correctOptionId: true } },
        explanation: {
          select: {
            tier: true,
            conceptSource: true,
            reasoningSource: true,
            misconceptionSource: true,
          },
        },
        optionNotes: { select: { optionId: true, noteSource: true } },
        subQuestions: {
          select: {
            label: true,
            position: true,
            promptSource: true,
            marks: true,
            cognitiveLevel: true,
            answer: { select: { answerSource: true } },
          },
        },
        assets: { select: { asset: { select: { sha256: true } } } },
      },
    });
    const options = [...v.options].sort((a, b) => a.position - b.position);
    const positionOf = (optionId: string) => options.find((o) => o.id === optionId)?.position ?? 0;
    const e = v.explanation;
    const rebuilt = {
      type: v.question.type,
      language: v.language,
      stem: rich(v.stemSource),
      mcqFormat: v.mcqFormat,
      difficulty: v.difficulty,
      defaultMarks: v.defaultMarks.toFixed(2),
      options: options.map((o) => ({ position: o.position, ...rich(o.bodySource) })),
      correctPosition: v.answerKey ? positionOf(v.answerKey.correctOptionId) : null,
      explanation: e
        ? {
            tier: e.tier,
            concept: optional(e.conceptSource),
            reasoning: optional(e.reasoningSource),
            misconception: optional(e.misconceptionSource),
          }
        : null,
      optionNotes: v.optionNotes.map((n) => ({
        position: positionOf(n.optionId),
        note: rich(n.noteSource),
      })),
      subQuestions: [...v.subQuestions]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({
          label: s.label,
          position: s.position,
          prompt: rich(s.promptSource),
          marks: s.marks.toFixed(2),
          cognitiveLevel: s.cognitiveLevel,
          answer: s.answer ? { answer: rich(s.answer.answerSource) } : null,
        })),
      stimulusContentHash: v.stimulusGroup?.contentHash ?? null,
      assets: v.assets
        .map((a) => a.asset.sha256)
        .sort()
        .map((sha256) => ({ sha256 })),
    } as unknown as PreparedVersion;
    if (computeVersionHash(rebuilt) !== v.versionHash) mismatched.push(id);
  }
  return { checked: picked.length, mismatched };
}
