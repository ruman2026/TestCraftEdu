import { ForbiddenView } from '@/components/system/system-views';
import { getDict } from '@/i18n';

// Static for the same reason as not-found.tsx. Staff screens use app/admin/forbidden.tsx, which names the needed role.
export default function Forbidden() {
  return <ForbiddenView t={getDict('bn')} />;
}
