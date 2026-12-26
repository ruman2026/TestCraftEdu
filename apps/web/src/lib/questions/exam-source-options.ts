import type { PrismaClient } from '@hsc/db';
import type { SourceOptionsDTO } from '@/dto/admin/exam-sources';

/** Active exam bodies, subjects and papers for the ADM-11 filters and the OV-28 wizard. Bounded: academic trees are small. */
export async function loadSourceFilterOptions(prisma: PrismaClient): Promise<SourceOptionsDTO> {
  const [bodies, subjects] = await Promise.all([
    prisma.examBody.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: { id: true, code: true, nameBn: true, type: true },
      take: 200,
    }),
    prisma.subject.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        nameBn: true,
        papers: {
          where: { status: 'ACTIVE' },
          orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
          select: { id: true, nameBn: true },
        },
      },
      take: 200,
    }),
  ]);
  return {
    bodies: bodies.map((b) => ({
      id: b.id,
      code: b.code,
      nameBn: b.nameBn,
      isBoard: b.type === 'EDUCATION_BOARD' && b.code !== 'ALL_BOARDS',
    })),
    subjects: subjects.map((s) => ({ id: s.id, nameBn: s.nameBn })),
    papers: subjects.flatMap((s) =>
      s.papers.map((p) => ({
        id: p.id,
        subjectId: s.id,
        subjectNameBn: s.nameBn,
        nameBn: p.nameBn,
      })),
    ),
  };
}
