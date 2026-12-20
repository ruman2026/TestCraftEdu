import type { PrismaClient } from './generated/prisma/client';

/**
 * Content rows are immutable, so tests clear them the way the import rollback function will: inside one
 * transaction with app.allow_version_delete = 'on', children before parents (PRD E.8 step 6).
 * Test support only: never call this from application code.
 */
export async function wipeQuestionsForTests(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    await tx.questionSearch.deleteMany();
    await tx.questionAppearance.deleteMany();
    await tx.questionFamily.updateMany({ data: { representativeQuestionId: null } });
    await tx.familyMember.deleteMany();
    await tx.questionFamily.deleteMany();
    await tx.questionAcademicMapping.deleteMany();
    await tx.examSource.deleteMany();
    await tx.question.updateMany({ data: { currentVersionId: null, status: 'DRAFT' } });
    await tx.mcqAnswerKey.deleteMany();
    await tx.optionExplanation.deleteMany();
    await tx.mcqOption.deleteMany();
    await tx.questionExplanation.deleteMany();
    await tx.cqSubQuestionAnswer.deleteMany();
    await tx.cqSubQuestion.deleteMany();
    await tx.questionVersionAsset.deleteMany();
    await tx.questionVersion.deleteMany();
    await tx.question.deleteMany();
    await tx.stimulusGroup.deleteMany();
    await tx.mediaAsset.deleteMany();
  });
}
