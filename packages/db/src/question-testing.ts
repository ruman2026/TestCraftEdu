import { uuidv7 } from './uuid';
import type { PrismaClient } from './generated/prisma/client';

/**
 * Content rows are immutable, so tests clear them the way the import rollback function will: inside one
 * transaction with app.allow_version_delete = 'on', children before parents (PRD E.8 step 6).
 * Test support only: never call this from application code.
 */
export async function wipeQuestionsForTests(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    // Plans and payments (P2-S8a) pin users and plans; PaymentAuditLog is append-only, hence this transaction's GUC.
    await tx.paymentAuditLog.deleteMany();
    await tx.entitlement.deleteMany();
    await tx.payment.deleteMany();
    await tx.paymentReceivingAccount.deleteMany();
    await tx.featureUsage.deleteMany();
    await tx.planFeatureLimit.deleteMany();
    await tx.plan.deleteMany();
    // Student state (P2-S2) pins questions, versions, options and users.
    await tx.mistakeReport.deleteMany();
    await tx.userQuestionState.deleteMany();
    await tx.bookmark.deleteMany();
    await tx.mistakeEntry.deleteMany();
    await tx.dailyActivity.deleteMany();
    await tx.noticeRead.deleteMany(); // P2-S7: notices pin users
    await tx.notice.deleteMany();
    // Exam core (P2-S1a): attempts pin question versions and users, so they go first.
    await tx.attemptCorrectionNotice.deleteMany();
    await tx.attemptAnswer.deleteMany();
    await tx.attemptEvent.deleteMany();
    await tx.attemptItem.deleteMany();
    await tx.examAttempt.deleteMany();
    await tx.examQuestion.deleteMany();
    await tx.exam.deleteMany();
    await tx.guestRevealCounter.deleteMany();
    await tx.appSetting.deleteMany();
    await tx.questionSearch.deleteMany();
    await tx.duplicatePair.deleteMany(); // P2-S9a (cascades with questions anyway; explicit keeps the wipe order obvious)
    await tx.bulkAction.deleteMany(); // P2-S9a: no FK, so nothing else clears it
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
    await tx.importRow.deleteMany();
    await tx.importPayload.deleteMany();
    await tx.importBatch.deleteMany();
  });
}

/** Test support: a minimal ImportBatch (the importBatchId columns are real foreign keys since 0006). */
export async function createImportBatchForTests(
  prisma: PrismaClient,
  createdById: string,
  data: { status?: 'VALIDATING' | 'VALIDATED' | 'COMMITTING' | 'COMMITTED' | 'PARTIAL' } = {},
): Promise<string> {
  const id = uuidv7();
  await prisma.importBatch.create({
    data: {
      id,
      fileName: 'test.json',
      fileSha256: 'c'.repeat(64),
      schemaVersion: '1.0',
      mode: 'UPSERT',
      status: data.status ?? 'COMMITTED',
      createdById,
    },
  });
  return id;
}
