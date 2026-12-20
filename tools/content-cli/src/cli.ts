import { Command } from 'commander';
import { CliError } from './lib/batch';
import { normalizeCommand } from './commands/normalize';
import { sheet2jsonCommand } from './commands/sheet2json';
import { templateCommand } from './commands/template';
import { validateCommand } from './commands/validate';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const HANDLERS: Record<string, (...a: any[]) => Promise<void>> = {
  template: templateCommand,
  sheet2json: sheet2jsonCommand,
  normalize: normalizeCommand,
  validate: validateCommand,
};

export const CLI_VERSION = '0.1.0';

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
    name: 'sheet2json',
    args: '<sheet>',
    summary: 'Convert the team spreadsheet (.xlsx/.csv) to a batch JSON',
    options: [['-o, --out <file>', 'batch.json']],
  },
  {
    name: 'normalize',
    args: '<batch>',
    summary: 'Apply E.9 normalization, write searchText preview, flag Bijoy',
  },
  {
    name: 'validate',
    args: '<batch>',
    summary: 'Schema, code resolution, KaTeX/mhchem, asset checks',
    options: [['--structure <file>', 'academic-structure JSON']],
  },
  {
    name: 'solve',
    args: '<batch>',
    summary: 'AI solves each MCQ (and CQ sub-question) without seeing the key',
    options: [['--double', 'second independent solve for calculation/chemistry']],
  },
  {
    name: 'compare',
    args: '<batch>',
    summary: 'Compare AI answers with book keys; compute triage',
  },
  {
    name: 'explain',
    args: '<batch>',
    summary: 'AI drafts explanations from supplied source text (human review required)',
  },
  { name: 'lint', args: '<batch>', summary: 'Explanation quality lint' },
  {
    name: 'report',
    args: '<batch>',
    summary: 'Green/Yellow/Red triage report',
    options: [['-o, --out <file>', 'triage.xlsx']],
  },
  {
    name: 'apply-review',
    args: '<triage> <batch>',
    summary: 'Read team decisions back into the batch with humanCheckedBy',
  },
  {
    name: 'export',
    args: '<batch>',
    summary: 'Build import.zip; refuses while Red or unconfirmed keys remain',
    options: [['-o, --out <file>', 'import.zip']],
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
