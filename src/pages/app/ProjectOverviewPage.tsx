import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Activity, Box, CalendarDays, Gauge, GitBranch, ListChecks, Users } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useSession } from '../../store/sessionStore';
import {
  canRoleSeeDecision,
  decisionCost,
  decisionForElement,
  eventsForRole,
  projectElements,
  projectRooms,
  projectStats,
  roomStats,
} from '../../domain/selectors';
import { Card, CardBody, CardHeader, DefinitionList, PageHeader } from '../../components/ui/Card';
import { Meter, StatTile, StatusBar } from '../../components/ui/Data';
import { Mono, StatusBadge } from '../../components/ui/Badge';
import { ButtonLink } from '../../components/ui/Button';
import { CostDelta, EventList } from '../../components/app/shared';
import { formatDate } from '../../lib/format';
import NotFoundPage from '../NotFoundPage';

export default function ProjectOverviewPage() {
  const { projectId = '' } = useParams();
  const data = useApp((s) => s.data);
  const user = useSession((s) => s.user!);
  const role = user.role;
  const { hash } = useLocation();
  const project = data.projects[projectId];

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash]);

  if (!project) return <NotFoundPage inApp />;
  const stats = projectStats(data, project.id);
  const rooms = projectRooms(data, project.id);
  const elements = projectElements(data, project.id);
  const revision = data.revisions[project.currentRevisionId];
  const today = new Date().toISOString().slice(0, 10);
  const c = stats.counts;
  const events = eventsForRole(data, role)
    .filter((e) => e.projectId === project.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to="/app/projects" className="hover:text-ink-800">
            Projects
          </Link>
        }
        title={project.name}
        description={project.description}
        meta={
          <span className="text-xs text-ink-500">
            <Mono>{project.code}</Mono> · {project.client} · {project.location} · {project.areaM2} m² · {project.stage}
          </span>
        }
        actions={
          <>
            {role !== 'contractor' && (
              <ButtonLink to={`/app/projects/${project.id}/review`} icon={<Box className="size-4" />}>
                3D option review
              </ButtonLink>
            )}
            <ButtonLink to="/app/decisions" variant="secondary" icon={<ListChecks className="size-4" />}>
              {role === 'contractor' ? 'Approved specifications' : 'Decision register'}
            </ButtonLink>
            <ButtonLink to={`/app/projects/${project.id}/revisions`} variant="secondary" icon={<GitBranch className="size-4" />}>
              Revisions
            </ButtonLink>
            {role !== 'contractor' && (
              <ButtonLink to={`/app/projects/${project.id}/readiness`} variant="secondary" icon={<Gauge className="size-4" />}>
                Readiness
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Overall readiness" value={`${stats.readiness}%`} hint={`${stats.counts.approved} of ${stats.counts.required} approved`} />
        <StatTile label="Decision Integrity Index" value={stats.integrity.score} hint={stats.integrity.band} />
        <StatTile label="Awaiting approval" value={stats.counts.pending + stats.counts.escalated} hint={`${stats.counts.overdue} overdue`} />
        <StatTile label="Current model revision" value={revision?.code ?? "—"} hint={`Issued ${formatDate(revision?.issuedAt)}`} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Approval progress" description={`${c.total} of ${c.required} required decisions recorded · ${c.approved} approved`} />
          <CardBody>
            <StatusBar
              variant="tall"
              legend
              counts={{
                Approved: c.approved,
                Pending: c.pending,
                Escalated: c.escalated,
                'Re-opened': c.reopened,
                Rejected: c.rejected,
                Proposed: c.proposed,
                'Not started': c.notStarted,
              }}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Recent activity"
            icon={<Activity className="size-4" />}
            action={
              <ButtonLink to="/app/activity" variant="ghost" size="sm">
                All activity
              </ButtonLink>
            }
          />
          <CardBody>{events.length ? <EventList events={events} compact unreadFor={user.id} /> : <p className="text-sm text-ink-500">No activity on this project yet.</p>}</CardBody>
        </Card>
      </div>

      <section id="rooms" className="mt-8 scroll-mt-24">
        <h2 className="mb-3 text-base font-semibold text-ink-950">Rooms and elements</h2>
        <div className="space-y-5">
          {rooms.map((room) => {
            const rs = roomStats(data, room.id);
            const roomElements = elements.filter((e) => e.roomId === room.id);
            return (
              <Card key={room.id}>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ink-100 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-semibold text-ink-950">{room.name}</h3>
                    <p className="text-xs text-ink-500">
                      {room.level} · {room.areaM2} m² · {rs.approved} of {rs.required} decisions approved
                    </p>
                  </div>
                  <div className="flex w-full items-center gap-3 sm:w-64">
                    <Meter value={rs.percent} tone="auto" size="sm" label={`${room.name} completeness`} />
                    <span className="tabular w-10 text-right text-sm font-semibold text-ink-900">{rs.percent}%</span>
                  </div>
                  <div className="w-full sm:w-48">
                    <StatusBar
                      counts={{
                        Approved: rs.approved,
                        Pending: rs.pending,
                        Escalated: rs.escalated,
                        'Re-opened': rs.reopened,
                        Rejected: rs.rejected,
                        Proposed: rs.proposed,
                        'Not started': rs.notStarted,
                      }}
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="text-xs text-ink-500">
                      <tr>
                        <th className="px-5 py-2 font-medium">Element</th>
                        <th className="px-3 py-2 font-medium">Category</th>
                        <th className="px-3 py-2 font-medium">Selected option</th>
                        <th className="px-3 py-2 text-right font-medium">Against allowance</th>
                        <th className="px-5 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roomElements.map((el) => {
                        const decision = decisionForElement(data, el.id);
                        const visible = decision && canRoleSeeDecision(decision, role);
                        const option = visible ? data.options[decision.selectedOptionId] : undefined;
                        return (
                          <tr key={el.id} className="border-t border-ink-50">
                            <td className="px-5 py-2.5">
                              <Mono className="text-xs text-ink-500">{el.id}</Mono>
                              <p className="font-medium text-ink-900">{el.name}</p>
                            </td>
                            <td className="px-3 py-2.5 text-ink-600">{el.category}</td>
                            <td className="px-3 py-2.5 text-ink-700">{option?.name ?? '—'}</td>
                            <td className="px-3 py-2.5 text-right">{visible ? <CostDelta value={decisionCost(data, decision).difference} /> : <span className="text-ink-400">—</span>}</td>
                            <td className="px-5 py-2.5">
                              {visible ? (
                                <Link to={`/app/decisions/${decision.id}`} className="inline-flex items-center gap-2 hover:underline">
                                  <StatusBadge status={decision.status} size="sm" />
                                  <Mono className="text-xs text-ink-500">{decision.id}</Mono>
                                </Link>
                              ) : decision ? (
                                <span className="text-xs text-ink-500">In progress</span>
                              ) : (
                                <StatusBadge status="Not started" size="sm" />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Project team" icon={<Users className="size-4" />} />
          <CardBody>
            <DefinitionList
              items={[
                { label: 'Design practice', value: project.designPractice },
                { label: 'Design lead', value: project.team.designLead },
                { label: 'Designer', value: project.team.designer },
                { label: 'Client Project Manager', value: project.team.clientPm },
                { label: 'Client Project Director', value: project.team.clientDirector },
                { label: 'Contractor', value: `${project.contractor} · ${project.team.contractorPm}` },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Programme" description="Site activities used for last-responsible-moment alerts" icon={<CalendarDays className="size-4" />} />
          <ol className="divide-y divide-ink-100">
            {project.programme.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <span className={a.date < today ? 'text-ink-500' : 'text-ink-900'}>{a.name}</span>
                <span className="tabular text-xs text-ink-500">
                  {formatDate(a.date)}
                  {a.date < today ? ' · started' : ''}
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 bg-ink-50/60 px-5 py-2.5 text-sm font-medium">
              <span>Practical completion</span>
              <span className="tabular text-xs">{formatDate(project.practicalCompletion)}</span>
            </li>
          </ol>
        </Card>
      </div>
    </>
  );
}
