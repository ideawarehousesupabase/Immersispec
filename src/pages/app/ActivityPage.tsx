import { useMemo, useState } from 'react';
import { Activity, CheckCheck } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useSession } from '../../store/sessionStore';
import { eventsForRole, isEventRead } from '../../domain/selectors';
import type { ActivityType } from '../../domain/types';
import { Card, PageHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Data';
import { EmptyState } from '../../components/ui/Feedback';
import { EventList, ProjectScopeSelect, useProjectScope } from '../../components/app/shared';

type Group = 'all' | 'unread' | 'approvals' | 'revisions' | 'decisions';

const GROUPS: Record<Exclude<Group, 'all' | 'unread'>, ActivityType[]> = {
  approvals: ['approved', 'rejected', 'changes-requested', 'escalated'],
  revisions: ['revision', 'reopened'],
  decisions: ['created', 'submitted', 'comment', 'procurement'],
};

export default function ActivityPage() {
  const data = useApp((s) => s.data);
  const markEventsRead = useApp((s) => s.markEventsRead);
  const user = useSession((s) => s.user)!;
  const { scope, value, setScope } = useProjectScope();
  const [group, setGroup] = useState<Group>('all');

  const base = useMemo(
    () =>
      eventsForRole(data, user.role)
        .filter((e) => !scope || e.projectId === scope)
        .sort((a, b) => b.at.localeCompare(a.at)),
    [data, user.role, scope],
  );
  const unread = base.filter((e) => !isEventRead(e, user.id));
  const events = base.filter((e) => (group === 'all' ? true : group === 'unread' ? !isEventRead(e, user.id) : GROUPS[group].includes(e.type)));

  return (
    <>
      <PageHeader
        title="Activity"
        description="The audit trail of decisions, approvals, model revisions and exports visible to your role."
        actions={
          <>
            <ProjectScopeSelect value={value} onChange={setScope} />
            <Button variant="secondary" icon={<CheckCheck className="size-4" />} onClick={() => markEventsRead('all', user.id, user.role)} disabled={unread.length === 0}>
              Mark all read
            </Button>
          </>
        }
      />
      <Segmented
        className="mb-4"
        value={group}
        onChange={setGroup}
        options={[
          { value: 'all', label: 'All', count: base.length },
          { value: 'unread', label: 'Unread', count: unread.length },
          { value: 'approvals', label: 'Approvals', count: base.filter((e) => GROUPS.approvals.includes(e.type)).length },
          { value: 'revisions', label: 'Revisions', count: base.filter((e) => GROUPS.revisions.includes(e.type)).length },
          { value: 'decisions', label: 'Decisions and exports', count: base.filter((e) => GROUPS.decisions.includes(e.type)).length },
        ]}
      />
      <Card className="p-5">
        {events.length === 0 ? (
          <EmptyState icon={<Activity className="size-5" />} title="No activity in this view" />
        ) : (
          <EventList events={events} unreadFor={user.id} />
        )}
      </Card>
    </>
  );
}
