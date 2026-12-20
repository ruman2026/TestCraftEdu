import { NotFoundView } from '@/components/system/system-views';
import { getDict } from '@/i18n';

// Deliberately static: a dynamic API here would turn every route's tree dynamic and defeat ISR on the
// public pages. The session-aware staff variant lives in app/admin/not-found.tsx.
export default function NotFound() {
  return <NotFoundView t={getDict('bn')} />;
}
