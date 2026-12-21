/** Reads the host line protocol from stdin and stores it (see ../monitoring/host-input.ts). */
import pg from 'pg';
import { parseHostInput } from '../monitoring/host-input';
import { storeHostInput } from '../monitoring/store';

const MAX_INPUT = 256 * 1024;

async function main(): Promise<void> {
  let text = '';
  for await (const chunk of process.stdin) {
    text += String(chunk);
    if (text.length > MAX_INPUT) throw new Error('input too large');
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const input = parseHostInput(text);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await storeHostInput(client, input, new Date());
  } finally {
    await client.end();
  }
  if (input.rejected > 0) {
    process.stderr.write(`ingest: ${input.rejected} line(s) rejected\n`);
    process.exitCode = 2; // stored, but something was unreadable
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`ingest failed: ${err instanceof Error ? err.message : 'unknown'}\n`);
  process.exit(1);
});
