import { z } from 'zod';
import type { QuestionContent } from '@hsc/content-format';

/**
 * ADM-09 editor payload (P2-S9a). Admin/staff only: `content` carries the correct option, explanations and CQ answers
 * because the editor must edit them. It is built in `lib/questions/editor-read.ts` and must never reach a student,
 * public or exam route. Strict at the top level so a stray Prisma relation fails loudly instead of being rendered.
 */
const statusEnum = z.enum(['DRAFT', 'PUBLISHED', 'HIDDEN_PENDING_REVIEW', 'ARCHIVED']);

export const editorSchema = z
  .object({
    publicCode: z.string(),
    type: z.enum(['MCQ', 'CQ']),
    status: statusEnum,
    examOnly: z.boolean(),
    isSample: z.boolean(),
    /** The live version the form was loaded from. */
    currentVersionNo: z.number().int().positive(),
    /** The newest version stored. The save sends it back as `expectedVersionNo` (someone else saved first = conflict). */
    latestVersionNo: z.number().int().positive(),
    content: z.custom<QuestionContent>((v) => typeof v === 'object' && v !== null),
    stimulus: z
      .object({
        titleBn: z.string().nullable(),
        bodyHtml: z.string(),
        order: z.number().int(),
        members: z.array(z.object({ publicCode: z.string(), order: z.number().int() }).strict()),
      })
      .strict()
      .nullable(),
    rights: z
      .object({
        status: z.string(),
        sourceType: z.string().nullable(),
        sourceNote: z.string().nullable(),
      })
      .strict(),
    versions: z.array(
      z
        .object({
          versionNo: z.number().int(),
          changeKind: z.string(),
          changeNote: z.string().nullable(),
          createdAt: z.string(),
          authorName: z.string(),
          isCurrent: z.boolean(),
        })
        .strict(),
    ),
    mappings: z.array(
      z
        .object({
          id: z.uuid(),
          chapterId: z.uuid(),
          topicId: z.uuid().nullable(),
          label: z.string(),
          isPrimary: z.boolean(),
        })
        .strict(),
    ),
    appearances: z.array(
      z
        .object({
          id: z.uuid(),
          examSourceId: z.uuid(),
          sourceLabel: z.string(),
          questionNumberLabel: z.string(),
          sortKey: z.number().int(),
          printedVersionNo: z.number().int(),
          citation: z.string().nullable(),
        })
        .strict(),
    ),
    family: z
      .object({
        familyId: z.uuid(),
        familyKey: z.string(),
        variantType: z.string(),
        representativeCode: z.string().nullable(),
        members: z.array(z.object({ publicCode: z.string(), isThis: z.boolean() }).strict()),
      })
      .strict()
      .nullable(),
    reports: z
      .array(
        z
          .object({
            id: z.uuid(),
            category: z.string(),
            status: z.string(),
            comment: z.string().nullable(),
            createdAt: z.string(),
            versionNo: z.number().int(),
          })
          .strict(),
      )
      .nullable(),
    audit: z.array(
      z
        .object({
          action: z.string(),
          actorName: z.string(),
          createdAt: z.string(),
        })
        .strict(),
    ),
  })
  .strict();

export type EditorDTO = z.infer<typeof editorSchema>;

/** One comparable block of a version in the OV-23 diff, with word-level changes marked on BOTH sides. */
export interface VersionDiffFieldDTO {
  label: string;
  a: Array<{ text: string; changed: boolean }>;
  b: Array<{ text: string; changed: boolean }>;
  /** True when the field is identical in both versions. */
  same: boolean;
}
export interface VersionDiffDTO {
  fromVersionNo: number;
  toVersionNo: number;
  fields: VersionDiffFieldDTO[];
  /** The correct answer differs: shown prominently, it is what triggers correction notices. */
  answerKeyChanged: boolean;
}

export interface SourceOptionDTO {
  id: string;
  label: string;
}
