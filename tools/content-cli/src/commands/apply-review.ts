import ExcelJS from 'exceljs';
import { CliError, readBatch, scratch, writeBatch, type Batch } from '../lib/batch';
import { digitsToAscii } from '@hsc/content-format';
import { compareBatch, type Review } from './compare';

type Rec = Record<string, unknown>;
const BN = ['ক', 'খ', 'গ', 'ঘ'];

function text(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (typeof v === 'object' && 'richText' in v)
    return v.richText
      .map((t) => t.text)
      .join('')
      .trim();
  if (typeof v === 'object' && 'result' in v) return String(v.result ?? '').trim();
  return String(v).trim();
}

export interface ReviewRow {
  importKey: string;
  decision: string;
  fixedKey: string;
  checkedBy: string;
  rowNo: number;
}

/**
 * Applies the team's decisions. A record counts as human-checked only through a named `checked_by` (F.8).
 *  confirm: keep as is (a keyless record needs `fixed_key`: the owner states the answer)
 *  fix:     set the key from `fixed_key`, keySource becomes TEAM
 *  reject:  remove the record from the batch
 * Throws before changing anything if any row is invalid.
 */
export function applyReviewRows(
  batch: Batch,
  rows: ReviewRow[],
  now = new Date(),
): { confirmed: number; fixed: number; rejected: string[] } {
  const byKey = new Map((batch.records as Rec[]).map((r) => [String(r['importKey']), r]));
  const problems: string[] = [];
  const plan: Array<{ rec: Rec; row: ReviewRow; key: number | null }> = [];
  for (const row of rows) {
    const d = row.decision.toLowerCase();
    if (!d) continue;
    const where = `row ${row.rowNo} (${row.importKey})`;
    const rec = byKey.get(row.importKey);
    if (!rec) {
      problems.push(`${where}: no such record in the batch`);
      continue;
    }
    if (!['confirm', 'fix', 'reject'].includes(d)) {
      problems.push(`${where}: decision must be confirm, fix or reject`);
      continue;
    }
    if (d !== 'reject' && (!row.checkedBy || row.checkedBy.length > 40)) {
      problems.push(`${where}: checked_by must name the person (1–40 characters)`);
      continue;
    }
    let key: number | null = null;
    if (row.fixedKey) {
      const t = digitsToAscii(row.fixedKey);
      const n = BN.includes(t) ? BN.indexOf(t) + 1 : Number(t);
      const max = ((rec['options'] as unknown[] | undefined) ?? []).length;
      if (rec['type'] !== 'MCQ' || !Number.isInteger(n) || n < 1 || n > max) {
        problems.push(`${where}: fixed_key "${row.fixedKey}" is not a valid option`);
        continue;
      }
      key = n;
    }
    const answer = rec['answer'] as { keySource?: string } | undefined;
    if (d === 'fix' && key == null) problems.push(`${where}: fix needs fixed_key`);
    else if (d === 'confirm' && answer?.keySource === 'NONE' && key == null)
      problems.push(`${where}: no book key, so the owner must give the answer in fixed_key`);
    else plan.push({ rec, row, key });
  }
  if (problems.length) throw new CliError(`review sheet not applied:\n  ${problems.join('\n  ')}`);

  let confirmed = 0;
  let fixed = 0;
  const rejected: string[] = [];
  for (const { rec, row, key } of plan) {
    const d = row.decision.toLowerCase();
    if (d === 'reject') {
      rejected.push(row.importKey);
      continue;
    }
    if (key != null) {
      rec['answer'] = { correctOption: key, keySource: 'TEAM' };
      fixed++;
    } else confirmed++;
    const triage = (rec['triage'] as Record<string, unknown> | undefined) ?? { status: 'NOT_RUN' };
    rec['triage'] = { ...triage, humanCheckedBy: row.checkedBy, humanCheckedAt: now.toISOString() };
    const review: Review = {
      decision: key != null ? 'FIX' : 'CONFIRM',
      by: row.checkedBy,
      at: now.toISOString(),
    };
    scratch(rec)['review'] = review;
  }
  if (rejected.length)
    batch.records = batch.records.filter(
      (r) => !rejected.includes(String((r as Rec)['importKey'])),
    );
  return { confirmed, fixed, rejected };
}

export async function readReviewSheet(path: string): Promise<ReviewRow[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.readFile(path);
  } catch {
    throw new CliError(`Cannot read ${path} as .xlsx`);
  }
  const ws = wb.getWorksheet('triage');
  if (!ws) throw new CliError(`${path} has no "triage" sheet (use the file written by \`report\`)`);
  const col = new Map<string, number>();
  ws.getRow(1).eachCell((c, n) => col.set(text(c.value), n));
  for (const need of ['importKey', 'decision', 'fixed_key', 'checked_by'])
    if (!col.has(need)) throw new CliError(`${path}: column "${need}" is missing`);
  const rows: ReviewRow[] = [];
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const g = (k: string) => text(r.getCell(col.get(k)!).value);
    rows.push({
      importKey: g('importKey'),
      decision: g('decision'),
      fixedKey: g('fixed_key'),
      checkedBy: g('checked_by'),
      rowNo: n,
    });
  });
  return rows;
}

export async function applyReviewCommand(
  sheet: string,
  file: string,
  o: { out?: string },
): Promise<void> {
  const batch = await readBatch(file);
  const r = applyReviewRows(batch, await readReviewSheet(sheet));
  const c = compareBatch(batch); // statuses follow the new keys and reviews
  await writeBatch(o.out ?? file, batch);
  console.log(
    `confirmed ${r.confirmed}, key set ${r.fixed}, rejected ${r.rejected.length}. Now GREEN ${c['GREEN']} YELLOW ${c['YELLOW']} RED ${c['RED']}`,
  );
}
