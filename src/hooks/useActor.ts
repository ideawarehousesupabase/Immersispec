import { useMemo } from 'react';
import { useSession } from '../store/sessionStore';
import { ROLE_LABEL, type Actor, type Role } from '../domain/types';
import { AUTHORITY_LABEL } from '../domain/approval';

/** The logged-in user as a workflow actor. Client Approvers act with Client Project Manager authority. */
export function useActor(): Actor & { role: Role } {
  const user = useSession((s) => s.user);
  return useMemo(() => {
    if (!user) return { id: 'anonymous', name: 'Guest', role: 'designer' as Role };
    const title =
      user.role === 'client' ? `${AUTHORITY_LABEL['client-pm']}, ${user.organisation}` : `${ROLE_LABEL[user.role]}, ${user.organisation}`;
    return { id: user.id, name: user.fullName, role: user.role, title };
  }, [user]);
}
