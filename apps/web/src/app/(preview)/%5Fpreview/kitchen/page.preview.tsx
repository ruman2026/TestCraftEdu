import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { Skeleton } from '@/components/ui/states';

export const dynamic = 'force-dynamic';

function tokens(): Record<string, string> {
  const css = readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})/g))
    out[m[1] as string] = m[2] as string;
  return out;
}
function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

// [foreground, background, minimum] — text 4.5, UI/graphics 3 (WCAG 2.2 AA).
const PAIRS: [string, string, number][] = [
  ['ink', 'paper', 4.5],
  ['ink', 'surface', 4.5],
  ['ink-muted', 'paper', 4.5],
  ['ink-muted', 'surface', 4.5],
  ['ink-subtle', 'surface', 4.5],
  ['on-brand', 'brand', 4.5],
  ['brand', 'surface', 4.5],
  ['ink', 'brand-tint', 4.5],
  ['success-text', 'success-tint', 4.5],
  ['warning-text', 'warning-tint', 4.5],
  ['danger-text', 'danger-tint', 4.5],
  ['success-ui', 'surface', 3],
  ['warning-ui', 'surface', 3],
  ['danger-ui', 'surface', 3],
  ['border-control', 'surface', 3],
  ['border-control', 'paper', 3],
  ['focus', 'surface', 3],
];

export default function Kitchen() {
  const t = tokens();
  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-8 p-4">
      <h1 className="text-title">Kitchen sink</h1>
      <section>
        <h2 className="mb-2 text-section">Colour tokens and contrast</h2>
        <table className="w-full text-caption">
          <thead>
            <tr className="text-start">
              <th>Foreground</th>
              <th>Background</th>
              <th>Ratio</th>
              <th>Needs</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {PAIRS.map(([f, b, min]) => {
              const fg = t[f];
              const bg = t[b];
              if (!fg || !bg) return null;
              const r = ratio(fg, bg);
              return (
                <tr key={f + b} className="border-t border-hairline">
                  <td>
                    <span
                      className="me-2 inline-block size-3 border border-hairline align-middle"
                      style={{ background: fg }}
                    />
                    {f} {fg}
                  </td>
                  <td>
                    <span
                      className="me-2 inline-block size-3 border border-hairline align-middle"
                      style={{ background: bg }}
                    />
                    {b} {bg}
                  </td>
                  <td className="num">{r.toFixed(2)}</td>
                  <td>{min}</td>
                  <td>{r >= min ? 'pass' : 'FAIL'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="flex flex-col gap-1">
        <h2 className="mb-2 text-section">Type scale (Bengali / Latin)</h2>
        <p className="text-display">প্রশ্নব্যাংক · Display 30 · Question bank</p>
        <p className="text-title">প্রশ্নব্যাংক · Title 24 · Question bank</p>
        <p className="text-section">প্রশ্নব্যাংক · Section 20</p>
        <p className="text-body">প্রশ্নব্যাংক · Body 17 · ০১২৩৪৫৬৭৮৯ 0123456789</p>
        <p className="text-ui">প্রশ্নব্যাংক · UI 16</p>
        <p className="text-caption">প্রশ্নব্যাংক · Caption 14</p>
        <p className="text-dense">Dense 12 · admin Latin only</p>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-section">Primitives</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button disabled>Disabled</Button>
          <LinkButton href="#">Link button</LinkButton>
        </div>
        <TextField label="Label" name="a" defaultValue="Value" />
        <TextField label="With error" name="b" error="Error text" />
        <TextField label="Password" name="c" type="password" showLabel="Show" hideLabel="Hide" />
        {(['info', 'success', 'warning', 'error', 'offline'] as const).map((tone) => (
          <Banner key={tone} tone={tone}>
            Banner: {tone}
          </Banner>
        ))}
        <Skeleton className="h-12" />
        <EmptyState message="Empty state" />
        <ErrorState message="Error state" referenceLabel="Reference" referenceId="3817204956" />
      </section>
    </main>
  );
}
