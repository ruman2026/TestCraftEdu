import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests } from '@hsc/db';
import { loadAuthUser } from './user-context';
import { authorize } from './authorize';
import { makeUser, testPrisma, wipeUsers } from './test-helpers';

const prisma = testPrisma();
afterAll(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
  await prisma.$disconnect();
});
beforeEach(async () => {
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
});

describe('EditorSubjectAssignment loads into AuthUser.editorSubjectIds (PRD C.0)', () => {
  it('is empty without assignments (= all subjects) and lists assigned subjects otherwise', async () => {
    const level = await prisma.level.create({
      data: { id: uuidv7(), code: 'HSC', slug: 'hsc', nameBn: 'এ', nameEn: 'HSC' },
    });
    const cv = await prisma.curriculumVersion.create({
      data: {
        id: uuidv7(),
        levelId: level.id,
        code: 'CUR_TEST',
        effectiveFromYear: 2013,
        nameBn: 'ক',
        nameEn: 'C',
      },
    });
    const mk = (code: string, slug: string) =>
      prisma.subject.create({
        data: { id: uuidv7(), curriculumVersionId: cv.id, code, slug, nameBn: 'ক', nameEn: code },
      });
    const phy = await mk('PHY', 'physics');
    const chem = await mk('CHEM', 'chemistry');

    const editor = await makeUser(prisma, { roles: ['CONTENT_EDITOR'] });
    expect((await loadAuthUser(prisma, editor.id))?.editorSubjectIds).toEqual([]);

    await prisma.editorSubjectAssignment.create({ data: { userId: editor.id, subjectId: phy.id } });
    const loaded = await loadAuthUser(prisma, editor.id);
    expect(loaded?.editorSubjectIds).toEqual([phy.id]);
    // scoping now bites: allowed on the assigned subject, forbidden on another
    expect(authorize(loaded, 'question.edit', { subjectId: phy.id }).ok).toBe(true);
    expect(authorize(loaded, 'question.edit', { subjectId: chem.id })).toEqual({
      ok: false,
      reason: 'forbidden',
    });
  });
});
