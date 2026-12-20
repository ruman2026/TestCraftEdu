import type { PrismaClient } from './generated/prisma/client';

/**
 * Integration tests share one database (fileParallelism is off), so every academic test starts from a
 * clean slate. Deletes run child to parent because every foreign key is ON DELETE RESTRICT.
 * Test support only: never call this from application code.
 */
export async function wipeAcademicForTests(prisma: PrismaClient): Promise<void> {
  await prisma.user.updateMany({ where: { groupId: { not: null } }, data: { groupId: null } });
  await prisma.syllabusVariantItem.deleteMany();
  await prisma.syllabusVariant.deleteMany();
  await prisma.editorSubjectAssignment.deleteMany();
  await prisma.subjectGroup.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.chapter.deleteMany();
  await prisma.paper.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.studyGroup.deleteMany();
  await prisma.curriculumVersion.deleteMany();
  await prisma.level.deleteMany();
  await prisma.examBody.deleteMany();
}
