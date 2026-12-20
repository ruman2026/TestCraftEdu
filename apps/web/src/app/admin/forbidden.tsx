import { isStaff } from '@hsc/db';
import { headers } from 'next/headers';
import { ForbiddenView } from '@/components/system/system-views';
import { getDict } from '@/i18n';
import { currentSession } from '@/lib/auth/guards';
import { neededRoleForPath } from '@/lib/auth/needed-role';

// Staff screens: tell staff which role the page needs; students just get the plain message (SYS-03).
export default async function AdminForbidden() {
  const path = (await headers()).get('x-pathname');
  const session = await currentSession();
  const needed =
    session && isStaff(session.user.roles) && path ? neededRoleForPath(path) : undefined;
  return <ForbiddenView t={getDict('bn')} neededRole={needed} />;
}
