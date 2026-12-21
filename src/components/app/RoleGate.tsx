import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useSession } from '../../store/sessionStore';
import { ROLE_LABEL, type Role } from '../../domain/types';
import { EmptyState } from '../ui/Feedback';
import { ButtonLink } from '../ui/Button';
import { Card } from '../ui/Card';

export function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const role = useSession((s) => s.user?.role);
  if (role && roles.includes(role)) return <>{children}</>;
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <EmptyState
        icon={<ShieldAlert className="size-5" />}
        title="Not available for your role"
        description={`This area is for ${roles.map((r) => ROLE_LABEL[r]).join(' and ')} accounts. You are signed in as ${role ? ROLE_LABEL[role] : 'a guest'}.`}
        action={<ButtonLink to="/app" variant="secondary">Back to dashboard</ButtonLink>}
      />
    </Card>
  );
}
