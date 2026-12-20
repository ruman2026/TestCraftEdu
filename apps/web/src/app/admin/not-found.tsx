import { NotFoundView } from '@/components/system/system-views';
import { getDict } from '@/i18n';

// Only reachable after the catch-all page has authorized the user as staff (see [...rest]/page.tsx).
export default function AdminNotFound() {
  return <NotFoundView t={getDict('bn')} staff />;
}
