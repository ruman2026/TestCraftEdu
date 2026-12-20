import { notFound } from 'next/navigation';
import { requirePageAccess } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

/**
 * Unknown /admin paths: authorize first, so a guest goes to /login and a non-staff user gets the 403,
 * and neither learns which admin screens exist. Staff get the admin-flavoured 404.
 */
export default async function AdminUnknown() {
  await requirePageAccess('admin.access');
  notFound();
}
