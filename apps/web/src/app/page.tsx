import { bn } from '@/i18n/bn';

// ISR placeholder (revalidate) so the read-only container smoke test exercises the cache. No answers or question data here.
export const revalidate = 10;

export default function HomePage() {
  return (
    <main style={{ padding: 16, maxWidth: 640, margin: '0 auto' }}>
      <h1>{bn.app.name}</h1>
      <p>{bn.app.placeholder}</p>
    </main>
  );
}
