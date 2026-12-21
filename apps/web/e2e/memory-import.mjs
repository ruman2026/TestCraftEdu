// Driven by scripts/memory-test.sh: signs in as a Content Admin and imports N placeholder MCQs
// through the real wizard (upload -> validate -> review -> commit). Not part of the e2e suite.
import { Buffer } from 'node:buffer';
import { chromium } from '@playwright/test';
import { bn } from '../src/i18n/bn.ts';

const [base, email, password, count] = process.argv.slice(2);

// Placeholder content only: never verified, never published (CLAUDE.md), generated per run.
const record = (n) => ({
  importKey: `memtest-mcq-${String(n).padStart(5, '0')}`,
  type: 'MCQ',
  language: 'BN',
  isSample: true,
  stem: `[নমুনা] প্রশ্ন ${n}: $m = ${n}\\,\\text{kg}$ ভরের বস্তুর $v = 4\\,\\text{ms}^{-1}$ বেগে গতিশক্তি $E_k = \\frac{1}{2}mv^2$ কত?`,
  options: [1, 2, 3, 4].map((i) => ({ text: `$${n * i}\\,\\text{J}$` })),
  answer: { correctOption: (n % 4) + 1, keySource: 'BOOK_KEY' },
  explanation: {
    tier: 1,
    concept: `[নমুনা] ধারণা ${n}: $\\ce{2H2 + O2 -> 2H2O}$`,
    reasoning: `[নমুনা] $E_k = \\int_0^{${n}} p\\,dv$`,
    origin: 'HUMAN',
  },
});

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ baseURL: base, locale: 'bn-BD' });
  page.setDefaultTimeout(20 * 60_000);
  await page.goto('/login');
  await page.getByLabel(bn.common.email).fill(email);
  await page.getByLabel(bn.common.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: bn.common.signInAction }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));

  await page.goto('/admin/imports/new');
  const records = Array.from({ length: Number(count) }, (_, i) => record(i + 1));
  const buffer = Buffer.from(
    JSON.stringify({ schemaVersion: '1.0', mode: 'CREATE_ONLY', records }),
  );
  console.log(`file: ${(buffer.length / 2 ** 20).toFixed(1)} MB, ${records.length} records`);
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'memtest.json', mimeType: 'application/json', buffer });
  let started = Date.now();
  await page.getByRole('button', { name: bn.imports.upload.validate }).click();
  await page.getByText(bn.imports.review.title).waitFor();
  console.log(`validated in ${Math.round((Date.now() - started) / 1000)} s`);
  started = Date.now();
  await page.getByRole('button', { name: bn.imports.review.commit }).click();
  await page.getByText(bn.imports.committed.title).waitFor();
  console.log(`committed in ${Math.round((Date.now() - started) / 1000)} s`);
} finally {
  await browser.close();
}
