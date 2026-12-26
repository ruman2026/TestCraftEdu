import type { PrismaClient } from '@hsc/db';
import type { AcademicNodeDTO, ExamBodyDTO, GroupOptionDTO, NodeKind } from '@/dto/admin/academic';
import { applyQuestionCounts, examBodyCounts, loadTreeQuestionCounts } from './question-counts';
import { PROTECTED_EXAM_BODY_CODE } from './service';

const order = [{ sortOrder: 'asc' }, { createdAt: 'asc' }] as const;
const names = { nameBn: true, nameEn: true, status: true, sortOrder: true } as const;

function node(
  kind: NodeKind,
  r: {
    id: string;
    nameBn: string;
    nameEn: string;
    status: AcademicNodeDTO['status'];
    sortOrder: number;
  },
  extra: Partial<AcademicNodeDTO>,
  children: AcademicNodeDTO[],
): AcademicNodeDTO {
  return {
    id: r.id,
    kind,
    nameBn: r.nameBn,
    nameEn: r.nameEn,
    slug: null,
    code: null,
    number: null,
    status: r.status,
    sortOrder: r.sortOrder,
    questionCount: 0, // filled by applyQuestionCounts() after the tree is built
    children,
    ...extra,
  };
}

/**
 * The whole tree for ADM-02: one nested query with an explicit `select` (never `include`), mapped to
 * DTOs. The academic structure is small (hundreds of rows), so loading it whole is bounded.
 */
export async function loadAcademicTree(prisma: PrismaClient): Promise<AcademicNodeDTO[]> {
  const levels = await prisma.level.findMany({
    orderBy: [...order],
    select: {
      id: true,
      code: true,
      slug: true,
      ...names,
      curricula: {
        // No sortOrder column (PRD D.2): curricula are chronological.
        orderBy: [{ effectiveFromYear: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          code: true,
          effectiveFromYear: true,
          effectiveToYear: true,
          nameBn: true,
          nameEn: true,
          status: true,
          subjects: {
            orderBy: [...order],
            select: {
              id: true,
              code: true,
              slug: true,
              ...names,
              groups: { select: { groupId: true, isCompulsory: true } },
              papers: {
                orderBy: [...order],
                select: {
                  id: true,
                  paperNo: true,
                  slug: true,
                  ...names,
                  chapters: {
                    orderBy: [...order],
                    select: {
                      id: true,
                      chapterNo: true,
                      slug: true,
                      freePreviewPercent: true,
                      ...names,
                      topics: { orderBy: [...order], select: { id: true, slug: true, ...names } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const tree = levels.map((l) =>
    node(
      'level',
      l,
      { code: l.code, slug: l.slug },
      l.curricula.map((c, ci) =>
        node(
          'curriculum',
          { ...c, sortOrder: ci + 1 },
          {
            code: c.code,
            effectiveFromYear: c.effectiveFromYear,
            effectiveToYear: c.effectiveToYear,
          },
          c.subjects.map((s) =>
            node(
              'subject',
              s,
              { code: s.code, slug: s.slug, groups: s.groups },
              s.papers.map((p) =>
                node(
                  'paper',
                  p,
                  { number: p.paperNo, slug: p.slug },
                  p.chapters.map((ch) =>
                    node(
                      'chapter',
                      ch,
                      {
                        number: ch.chapterNo,
                        slug: ch.slug,
                        freePreviewPercent: ch.freePreviewPercent,
                      },
                      ch.topics.map((t) => node('topic', t, { slug: t.slug }, [])),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  applyQuestionCounts(tree, await loadTreeQuestionCounts(prisma));
  return tree;
}

export async function loadGroupOptions(prisma: PrismaClient): Promise<GroupOptionDTO[]> {
  return prisma.studyGroup.findMany({
    orderBy: [...order],
    select: { id: true, code: true, nameBn: true, nameEn: true },
  });
}

export async function loadExamBodies(prisma: PrismaClient): Promise<ExamBodyDTO[]> {
  const rows = await prisma.examBody.findMany({
    orderBy: [...order],
    select: { id: true, type: true, code: true, slug: true, ...names },
  });
  return Promise.all(
    rows.map(async (r) => ({
      ...r,
      sourceCount: (await examBodyCounts(prisma, r.id)).sourceCount,
      archiveBlocked: r.code === PROTECTED_EXAM_BODY_CODE,
    })),
  );
}
