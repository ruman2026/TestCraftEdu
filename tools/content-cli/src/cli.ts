import { Command } from 'commander';
import { CliError } from './lib/batch';
import { normalizeCommand } from './commands/normalize';
import { sheet2jsonCommand } from './commands/sheet2json';
import { templateCommand } from './commands/template';
import { generateTemplateCommand } from './commands/generate-template';
import { validateCommand } from './commands/validate';
import { solveCommand } from './commands/solve';
import { compareCommand } from './commands/compare';
import { lintCommand } from './commands/lint';
import { reportCommand } from './commands/report';
import { applyReviewCommand } from './commands/apply-review';
import { explainCommand } from './commands/explain';
import { exportCommand } from './commands/export';
import { extractCommand } from './extract/extract';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const HANDLERS: Record<string, (...a: any[]) => Promise<void>> = {
  template: templateCommand,
  'generate-template': generateTemplateCommand,
  sheet2json: sheet2jsonCommand,
  normalize: normalizeCommand,
  validate: validateCommand,
  solve: solveCommand,
  compare: compareCommand,
  lint: lintCommand,
  report: reportCommand,
  'apply-review': applyReviewCommand,
  explain: explainCommand,
  export: exportCommand,
  extract: extractCommand,
};

import { CLI_VERSION } from './lib/version';
export { CLI_VERSION };

/** Commands from PRD F.2 plus `template` (founder decision, P1-S7). Each is filled in by a later step. */
export const COMMANDS: ReadonlyArray<{
  name: string;
  args: string;
  summary: string;
  options?: ReadonlyArray<[flags: string, description: string]>;
}> = [
  {
    name: 'template',
    args: '',
    summary: 'Write a blank .xlsx template (MCQ, CQ, stimuli tabs; code dropdowns)',
    options: [
      ['-o, --out <file>', 'output .xlsx'],
      ['--structure <file>', 'academic-structure JSON for dropdowns'],
    ],
  },
  {
    name: 'generate-template',
    args: '',
    summary:
      'Write the team .xlsx (INSTRUCTIONS, MCQ, CQ, stimuli, _ref tabs) from structure.json, plus the Google Sheets cascading-dropdown .gs',
    options: [
      ['-s, --structure <file>', 'academic-structure JSON (required)'],
      ['-o, --out <file>', 'output .xlsx (required)'],
      ['--apps-script <file>', 'output .gs (default: next to the .xlsx)'],
    ],
  },
  {
    name: 'extract',
    args: '<pdf-or-image-folder>',
    summary:
      'Draft a sheet from a PDF or page images with a vision model; crops diagrams for review',
    options: [
      ['-o, --out <file>', 'draft .xlsx (default draft.xlsx)'],
      ['--board <b>', 'board code, e.g. DHAKA'],
      ['--year <y>', 'exam year'],
      ['--subject <s>', 'subject code, e.g. PHY'],
      ['--paper <n>', 'paper number'],
      ['--section <s>', 'MCQ | CQ | BOTH (default BOTH)'],
      ['--exam-kind <k>', 'HSC_BOARD, SSC_BOARD, ADMISSION, …'],
      ['--structure <file>', 'academic-structure JSON (dropdowns and code checks)'],
      ['--pages <spec>', 'e.g. 1-4,7 (1-based)'],
      ['--assets-dir <dir>', 'figure files (default: assets next to the output)'],
      ['--review-html <file>', 'contact sheet (default: figures-review.html next to the output)'],
      ['--dpi <n>', 'PDF render resolution (default 250)'],
      ['--vision-max-px <n>', 'longest side of the image sent to the model (default 2200)'],
      ['--provider <p>', 'openai-compat (AI_VISION_* or AI_*) | anthropic'],
      ['--concurrency <n>', 'parallel pages (default 1)'],
      ['--delay-ms <ms>', 'pause after each page (default 6000, for free tiers)'],
      ['--resume', 'reuse pages already extracted (checkpoint cache)'],
      ['--no-trim', 'keep the padded box, do not trim white space'],
      ['--overwrite-figures', 'replace figure files even if they were edited by hand'],
      [
        '--key-source <s>',
        'BOARD_OFFICIAL | BOOK_KEY | TEAM: fill keys the page prints (otherwise left blank)',
      ],
    ],
  },
  {
    name: 'sheet2json',
    args: '<sheet>',
    summary: 'Convert the team spreadsheet (.xlsx/.csv) to a batch JSON',
    options: [
      ['-o, --out <file>', 'batch.json'],
      ['--tab <tab>', 'csv only: mcq | cq | stimuli (default mcq)'],
      ['--language <BN|EN>', 'default BN'],
      ['--mode <mode>', 'CREATE_ONLY (default) | UPSERT'],
      ['--label <text>', 'batchLabel'],
    ],
  },
  {
    name: 'normalize',
    args: '<batch>',
    summary: 'Apply E.9 normalization, write searchText preview, flag Bijoy',
    options: [['-o, --out <file>', 'write here instead of in place']],
  },
  {
    name: 'validate',
    args: '<batch>',
    summary: 'Schema, code resolution, KaTeX/mhchem, asset checks',
    options: [
      ['--structure <file>', 'academic-structure JSON'],
      ['--assets <dir>', 'folder for file: refs (default: next to the batch)'],
      ['-o, --out <file>', 'write here instead of in place'],
    ],
  },
  {
    name: 'solve',
    args: '<batch>',
    summary: 'AI solves each MCQ (and CQ sub-question) without seeing the key',
    options: [
      [
        '--provider <p>',
        'openai-compat (AI_BASE_URL, AI_API_KEY, AI_MODEL) | anthropic (ANTHROPIC_API_KEY, AI_MODEL)',
      ],
      ['--double', 'second independent solve for calculation/chemistry (AI_DOUBLE_*)'],
      ['--double-provider <p>', 'provider for the second solve'],
      ['--concurrency <n>', 'parallel requests (default 1)'],
      ['--delay-ms <ms>', 'pause after each request (default 0)'],
      ['--force', 're-solve records that already have an answer'],
      ['-o, --out <file>', 'write here instead of in place'],
    ],
  },
  {
    name: 'compare',
    args: '<batch>',
    summary: 'Compare AI answers with book keys; compute triage',
    options: [['-o, --out <file>', 'write here instead of in place']],
  },
  {
    name: 'explain',
    args: '<batch>',
    summary: 'AI drafts explanations from supplied source text (human review required)',
    options: [
      ['--provider <p>', 'openai-compat | anthropic'],
      ['--tier <1|2>', 'Tier 2 (default) adds option notes and a misconception'],
      [
        '--source <file>',
        'JSON {importKey: source text}; the only place a sourceRef may come from',
      ],
      ['--style-guide <file>', 'style guide text appended to the prompt'],
      ['--concurrency <n>', 'parallel requests (default 1)'],
      ['--delay-ms <ms>', 'pause after each request (default 0)'],
      ['--force', 're-draft records that already have an AI draft'],
      ['-o, --out <file>', 'write here instead of in place'],
    ],
  },
  {
    name: 'lint',
    args: '<batch>',
    summary: 'Explanation quality lint',
    options: [['-o, --out <file>', 'write here instead of in place']],
  },
  {
    name: 'report',
    args: '<batch>',
    summary: 'Green/Yellow/Red triage report',
    options: [
      ['-o, --out <file>', 'triage.xlsx'],
      ['--seed <n>', 'sampling seed (kept in the batch after the first run)'],
      ['--calc-rate <r>', 'Green calculation/chemistry sample (default 0.10)'],
      ['--factual-rate <r>', 'Green factual sample (default 0.05)'],
      ['--full-check', 'sample every Green (first two batches per subject)'],
    ],
  },
  {
    name: 'apply-review',
    args: '<triage> <batch>',
    summary: 'Read team decisions back into the batch with humanCheckedBy',
    options: [['-o, --out <file>', 'write here instead of in place']],
  },
  {
    name: 'export',
    args: '<batch>',
    summary: 'Build import.zip; refuses while Red or unconfirmed keys remain',
    options: [
      ['-o, --out <file>', 'import.zip'],
      ['--structure <file>', 'academic-structure JSON (code resolution)'],
      ['--assets <dir>', 'folder for file: refs (default: next to the batch)'],
    ],
  },
];

export function buildProgram(): Command {
  const program = new Command('content-cli')
    .description('Offline content preparation CLI (PRD F). Not part of the production system.')
    .version(CLI_VERSION)
    .exitOverride();
  for (const c of COMMANDS) {
    const cmd = program.command(`${c.name} ${c.args}`.trim()).description(c.summary);
    for (const [flags, desc] of c.options ?? []) cmd.option(flags, desc);
    const handler = HANDLERS[c.name];
    cmd.action(async (...a: unknown[]) => {
      if (!handler)
        throw new CliError(`'${c.name}' is not implemented yet (P1-S7 is built in steps).`, 2);
      // commander passes (…positional args, options, command)
      const positional = a.slice(0, c.args.split(' ').filter(Boolean).length);
      const opts = a[positional.length];
      await handler(...positional, opts);
    });
  }
  return program;
}

export async function run(argv: string[]): Promise<number> {
  try {
    await buildProgram().parseAsync(argv, { from: 'user' });
    return 0;
  } catch (e) {
    if (e instanceof CliError) {
      console.error(`error: ${e.message}`);
      return e.exitCode;
    }
    const code = (e as { code?: string; exitCode?: number }).code;
    if (code?.startsWith('commander.')) return (e as { exitCode: number }).exitCode;
    throw e;
  }
}
