import { ENTRIES } from '@/preview/registry';
import { Viewer } from './viewer';

export const dynamic = 'force-dynamic';

export default function PreviewIndex() {
  const entries = ENTRIES.map(({ id, title, route, states, usesRole }) => ({
    id,
    title,
    route,
    states: [...states],
    usesRole: !!usesRole,
  }));
  return <Viewer entries={entries} />;
}
