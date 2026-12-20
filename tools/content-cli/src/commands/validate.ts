import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { validateImportDocument, type ImportMessage } from '@hsc/content-format';
import { CliError, readBatch, scratch, withoutScratch, writeBatch, type Batch } from '../lib/batch';
import { readStructure, type Structure } from '../lib/structure';
import { setOwnedCodes, VALIDATE_CODES } from '../lib/triage';

type Rec = Record<string, unknown>;
export interface ValidateOptions {
  out?: string;
  structure?: string;
  assets?: string;
}
export interface RecordReport {
  index: number;
  importKey: string;
  messages: ImportMessage[];
}
export interface ValidateReport {
  fileMessages: ImportMessage[];
  records: RecordReport[];
  stimuli: Array<{ stimulusKey: string; messages: ImportMessage[] }>;
  errors: number;
  warnings: number;
}

const err = (code: string, field: string, text: string): ImportMessage => ({
  level: 'ERROR',
  code,
  field,
  text,
});

function structureMessages(rec: Rec, st: Structure): ImportMessage[] {
  const m: ImportMessage[] = [];
  const bodies = new Set(['ALL_BOARDS', ...st.bodies]);
  ((rec['mappings'] as Rec[] | undefined) ?? []).forEach((mp, i) => {
    const f = `mappings[${i}]`;
    const subj = st.subjects.find((s) => s.code === mp['subject']);
    if (!subj)
      return void m.push(
        err(
          'UNKNOWN_SUBJECT',
          `${f}.subject`,
          `subject ${String(mp['subject'])} is not in the structure file`,
        ),
      );
    const paper = subj.papers.find((p) => p.paperNo === mp['paper']);
    if (!paper)
      return void m.push(
        err(
          'UNKNOWN_PAPER',
          `${f}.paper`,
          `paper ${String(mp['paper'])} is not listed for ${subj.code}`,
        ),
      );
    const ch = paper.chapters.find((c) => c.chapterNo === mp['chapter']);
    if (!ch)
      return void m.push(
        err(
          'UNKNOWN_CHAPTER',
          `${f}.chapter`,
          `chapter ${String(mp['chapter'])} is not listed for ${subj.code} paper ${paper.paperNo}`,
        ),
      );
    if (mp['topic'] && !ch.topics.includes(mp['topic'] as string))
      m.push(
        err(
          'UNKNOWN_TOPIC',
          `${f}.topic`,
          `topic ${String(mp['topic'])} is not listed for chapter ${ch.chapterNo}`,
        ),
      );
  });
  ((rec['appearances'] as Rec[] | undefined) ?? []).forEach((a, i) => {
    const f = `appearances[${i}]`;
    if (!bodies.has(a['body'] as string))
      m.push(
        err('UNKNOWN_BODY', `${f}.body`, `body ${String(a['body'])} is not in the structure file`),
      );
    if (!st.subjects.some((s) => s.code === a['subject']))
      m.push(
        err(
          'UNKNOWN_SUBJECT',
          `${f}.subject`,
          `subject ${String(a['subject'])} is not in the structure file`,
        ),
      );
    if (a['syllabusVariant'] && !st.syllabusVariants.includes(a['syllabusVariant'] as string))
      m.push(
        err(
          'UNKNOWN_SYLLABUS_VARIANT',
          `${f}.syllabusVariant`,
          `syllabus variant ${String(a['syllabusVariant'])} is not in the structure file`,
        ),
      );
  });
  return m;
}

/** Pure part of `validate`: mutates triage codes on the batch's records and returns the report. */
export function validateBatch(
  batch: Batch,
  o: { structure?: Structure | null; assetDir: string },
): ValidateReport {
  const exists = (rel: string) => existsSync(resolve(o.assetDir, rel));
  const res = validateImportDocument(withoutScratch(batch), {
    // `asset:file:<path>` and `assets[].ref` file refs must exist next to the batch; hash refs are checked by the server.
    resolveAsset: (ref) => {
      if (ref.startsWith('file:') && !exists(ref.slice(5))) return null;
      return { id: ref, sha256: '', url: ref };
    },
  });

  const records: RecordReport[] = [];
  const recs = batch.records as Rec[];
  for (const r of res.records) {
    let messages = r.messages
      .filter((x) => x.code !== 'TRIAGE_RED') // the CLI's own doing; `export` enforces RED
      .map((x) => (x.code === 'UNCONFIRMED_AI_KEY' ? { ...x, level: 'WARNING' as const } : x)); // blocked at `export`
    const rec = recs[r.index];
    if (rec) {
      const extra: ImportMessage[] = [];
      if (o.structure) extra.push(...structureMessages(rec, o.structure));
      ((rec['assets'] as Rec[] | undefined) ?? []).forEach((a, i) => {
        if (typeof a['file'] === 'string' && !exists(a['file']))
          extra.push(err('ASSET_MISSING', `assets[${i}].file`, `file ${a['file']} not found`));
      });
      if (rec['type'] === 'CQ')
        ((rec['subQuestions'] as Rec[] | undefined) ?? []).forEach((s, i) => {
          if (!s['answer'])
            extra.push(
              err(
                'CQ_SUBQ_MISSING_ANSWER',
                `subQuestions[${i}].answer`,
                'every sub-question needs an answer for import',
              ),
            );
        });
      messages = [...messages, ...extra];
      const codes = new Set<string>();
      for (const x of messages) {
        if (x.level !== 'ERROR') continue;
        if (VALIDATE_CODES.includes(x.code)) codes.add(x.code);
      }
      setOwnedCodes(rec, VALIDATE_CODES, codes);
      scratch(rec)['validation'] = messages.map((x) => `${x.level} ${x.code} ${x.field}`);
    }
    records.push({ index: r.index, importKey: r.importKey, messages });
  }
  const stimuli = res.stimuli.map((s) => ({ stimulusKey: s.stimulusKey, messages: s.messages }));
  const all = [
    ...res.fileMessages,
    ...records.flatMap((r) => r.messages),
    ...stimuli.flatMap((s) => s.messages),
  ];
  return {
    fileMessages: res.fileMessages,
    records,
    stimuli,
    errors: all.filter((x) => x.level === 'ERROR').length,
    warnings: all.filter((x) => x.level === 'WARNING').length,
  };
}

export async function validateCommand(file: string, o: ValidateOptions): Promise<void> {
  const batch = await readBatch(file);
  const structure = o.structure ? await readStructure(o.structure) : null;
  const report = validateBatch(batch, { structure, assetDir: o.assets ?? dirname(resolve(file)) });
  await writeBatch(o.out ?? file, batch);
  for (const m of report.fileMessages) console.log(`file: ${m.level} ${m.code} ${m.text}`);
  for (const s of report.stimuli)
    for (const m of s.messages)
      console.log(`stimulus ${s.stimulusKey}: ${m.level} ${m.code} ${m.field} ${m.text}`);
  for (const r of report.records)
    for (const m of r.messages)
      console.log(`#${r.index + 1} ${r.importKey}: ${m.level} ${m.code} ${m.field} ${m.text}`);
  console.log(
    `${report.errors} errors, ${report.warnings} warnings in ${batch.records.length} records`,
  );
  if (report.errors > 0) throw new CliError('validation failed', 1);
}
