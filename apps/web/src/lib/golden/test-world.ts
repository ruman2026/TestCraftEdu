import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { uuidv7 } from '@hsc/db';
import { getAssetStore } from '@/lib/imports/asset-store';
import { createBatch, runValidation } from '@/lib/imports/batch';
import { readPackage, rewriteFileRefs } from '@/lib/imports/package';
import { admin, prisma } from '@/lib/imports/test-support';
import { openChapters } from '@/lib/public-test-world';
import { academicNeeds } from './academic-needs';
import { goldenZip, type GoldenSet } from './load';

// Test support: loads the Golden Dataset through the real import path (ZIP, same as the wizard).

/**
 * Creates (find-or-create) whatever academic rows the loaded dataset's codes need, on top of the tree from
 * `resetWorld()`: subjects, papers, chapters, topics, exam bodies and short-syllabus variants. Derived from the
 * records (academic-needs.ts), so the real set needs no edit here. Names are placeholders.
 */
export async function goldenAcademicWorld(set: GoldenSet) {
  // The golden leak tests reveal every answer, CQ ones included: chapters start fully open (P2-S10a gating has its own suite).
  await openChapters();
  const needs = academicNeeds(set.doc);
  const names = (n: string) => ({ nameBn: `বাংলা ${n}`, nameEn: n });
  const cv = await prisma.curriculumVersion.findFirstOrThrow({ select: { id: true } });

  for (const s of needs.subjects) {
    const subject =
      (await prisma.subject.findFirst({ where: { curriculumVersionId: cv.id, code: s.code } })) ??
      (await prisma.subject.create({
        data: {
          id: uuidv7(),
          curriculumVersionId: cv.id,
          code: s.code,
          slug: s.code.toLowerCase(),
          ...names(s.code),
        },
      }));
    for (const p of s.papers) {
      const paper =
        (await prisma.paper.findFirst({ where: { subjectId: subject.id, paperNo: p.paperNo } })) ??
        (await prisma.paper.create({
          data: {
            id: uuidv7(),
            subjectId: subject.id,
            paperNo: p.paperNo,
            slug: `p${p.paperNo}`,
            ...names(`P${p.paperNo}`),
          },
        }));
      for (const c of p.chapters) {
        const chapter =
          (await prisma.chapter.findFirst({
            where: { paperId: paper.id, chapterNo: c.chapterNo },
          })) ??
          (await prisma.chapter.create({
            data: {
              id: uuidv7(),
              paperId: paper.id,
              chapterNo: c.chapterNo,
              slug: `c${c.chapterNo}`,
              ...names(`C${c.chapterNo}`),
            },
          }));
        for (const slug of c.topics)
          if (!(await prisma.topic.findFirst({ where: { chapterId: chapter.id, slug } })))
            await prisma.topic.create({
              data: { id: uuidv7(), chapterId: chapter.id, slug, ...names(slug) },
            });
      }
    }
  }

  for (const code of needs.bodies)
    if (!(await prisma.examBody.findFirst({ where: { type: 'EDUCATION_BOARD', code } })))
      await prisma.examBody.create({
        data: {
          id: uuidv7(),
          type: 'EDUCATION_BOARD',
          code,
          slug: code.toLowerCase().replaceAll('_', '-'),
          ...names(code),
        },
      });

  for (const v of needs.variants)
    if (
      !(await prisma.syllabusVariant.findFirst({
        where: { curriculumVersionId: cv.id, code: v.code },
      }))
    )
      await prisma.syllabusVariant.create({
        data: {
          id: uuidv7(),
          curriculumVersionId: cv.id,
          code: v.code,
          appliesToExamYears: v.years,
          ...names(v.code),
        },
      });
}

export async function uploadGolden(
  set: GoldenSet,
  dir: string,
  doc: unknown = set.doc,
  name = 'golden.zip',
) {
  const zip = path.join(dir, `${Math.random().toString(36).slice(2)}-${name}`);
  const bytes = goldenZip(set, doc);
  await writeFile(zip, bytes);
  const batchId = uuidv7();
  const pkg = await readPackage(zip, getAssetStore(), batchId); // the store the commit reads
  const parsed = rewriteFileRefs(JSON.parse(pkg.recordsJson.toString('utf8')), pkg.assets);
  const r = await createBatch(prisma, admin, {
    fileName: name,
    bytes: Buffer.from(JSON.stringify(parsed)),
    assets: pkg.assets,
    batchId,
    fileSha256: createHash('sha256').update(bytes).digest('hex'),
  });
  if (!r.ok) throw new Error(`upload failed: ${r.error}`);
  await runValidation(prisma, r.batchId);
  return r.batchId;
}
