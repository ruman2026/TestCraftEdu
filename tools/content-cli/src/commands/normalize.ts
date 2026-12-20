import { detectBijoy, normalizeText, stripOptionLabel, toSearchText } from '@hsc/content-format';
import { readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { NORMALIZE_CODES, setOwnedCodes } from '../lib/triage';

type Rec = Record<string, unknown>;
type Visit = (path: string, value: string) => string;

/** Calls `fn` for every rich string of a record and writes back what it returns. */
export function mapRich(rec: Rec, fn: Visit): void {
  const str = (o: Rec, k: string, path: string) => {
    if (typeof o[k] === 'string') o[k] = fn(path, o[k] as string);
  };
  str(rec, 'stem', 'stem');
  (rec['options'] as Rec[] | undefined)?.forEach((o, i) => str(o, 'text', `options[${i}].text`));
  const ex = rec['explanation'] as Rec | undefined;
  if (ex) {
    for (const k of ['concept', 'reasoning', 'misconception']) str(ex, k, `explanation.${k}`);
    const notes = ex['optionNotes'] as Array<string | null> | undefined;
    notes?.forEach((n, i) => {
      if (typeof n === 'string') notes[i] = fn(`explanation.optionNotes[${i}]`, n);
    });
  }
  (rec['subQuestions'] as Rec[] | undefined)?.forEach((s, i) => {
    str(s, 'prompt', `subQuestions[${i}].prompt`);
    const a = s['answer'] as Rec | undefined;
    if (a) str(a, 'text', `subQuestions[${i}].answer.text`);
  });
}

export function normalizeBatch(batch: Batch): {
  changed: number;
  bijoy: number;
  suspected: number;
} {
  let changed = 0;
  let bijoy = 0;
  let suspected = 0;
  for (const rec of batch.records as Rec[]) {
    const touched: string[] = [];
    let labelStripped = false;
    const bn = rec['language'] !== 'EN';
    const found = new Set<string>();
    mapRich(rec, (path, v) => {
      let out = normalizeText(v);
      if (/^options\[\d+\]\.text$/.test(path)) {
        const s = stripOptionLabel(out);
        if (s !== out && s.length > 0) {
          labelStripped = true;
          out = s;
        }
      }
      if (out !== v) touched.push(path);
      if (bn) {
        const verdict = detectBijoy(out);
        if (verdict === 'DETECTED') found.add('BIJOY_DETECTED');
        if (verdict === 'SUSPECTED') suspected++;
      }
      return out;
    });
    if (labelStripped) found.add('LABEL_NORMALIZED');
    if (found.has('BIJOY_DETECTED')) bijoy++;
    setOwnedCodes(rec, NORMALIZE_CODES, found);
    const parts = [
      rec['stem'] as string,
      ...((rec['options'] as Array<{ text: string }> | undefined) ?? []).map((o) => o.text),
      ...((rec['subQuestions'] as Array<{ prompt: string }> | undefined) ?? []).map(
        (s) => s.prompt,
      ),
    ];
    scratch(rec)['normalize'] = { changedFields: touched, searchText: toSearchText(...parts) };
    changed += touched.length;
  }
  for (const s of batch.stimuli ?? []) {
    const st = s as Rec;
    for (const k of ['body', 'titleBn'])
      if (typeof st[k] === 'string') st[k] = normalizeText(st[k] as string);
  }
  return { changed, bijoy, suspected };
}

export async function normalizeCommand(file: string, o: { out?: string }): Promise<void> {
  const batch = await readBatch(file);
  const r = normalizeBatch(batch);
  await writeBatch(o.out ?? file, batch);
  console.log(
    `normalized ${batch.records.length} records: ${r.changed} fields changed, ${r.bijoy} Bijoy (Red), ${r.suspected} Bijoy suspected`,
  );
}
