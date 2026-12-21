import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  ArrowRight,
  ArrowUpRight,
  Box,
  CalendarClock,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileSpreadsheet,
  FolderKanban,
  GitBranch,
  History,
  Inbox,
  ListChecks,
  PoundSterling,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useUi } from '../../store/uiStore';
import { useSession } from '../../store/sessionStore';
import {
  approvalInbox,
  decisionCost,
  escalatedDecisions,
  eventsForRole,
  isOverdue,
  lrmAlerts,
  procurementRows,
  projectDecisions,
  projectRooms,
  projectStats,
  recentOutcomes,
  recentSpecUpdates,
  roomStats,
} from '../../domain/selectors';
import { ROLE_LABEL } from '../../domain/types';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
import { Meter, StatTile, StatusBar } from '../../components/ui/Data';
import { Mono, Pill, StatusBadge } from '../../components/ui/Badge';
import { ButtonLink } from '../../components/ui/Button';
import { Callout, EmptyState } from '../../components/ui/Feedback';
import { CostDelta, EventList, LrmPill } from '../../components/app/shared';
import { formatDate, formatShortDate, gbp, plural } from '../../lib/format';

function useProjectContext() {
  const data = useApp((s) => s.data);
  const projectId = useUi((s) => s.activeProjectId);
  const project = data.projects[projectId] ?? Object.values(data.projects)[0];
  const stats = useMemo(() => projectStats(data, project.id), [data, project.id]);
  return { data, project, stats };
}

function IntegrityCard() {
  const { project, stats } = useProjectContext();
  const band = stats.integrity.band;
  return (
    <Card>
      <CardHeader title="Decision Integrity Index" description="Rule-based: age, dependencies, cost exposure, lead time and revision drift" />
      <CardBody>
        <div className="flex items-end gap-3">
          <p className="tabular text-5xl font-semibold tracking-tight text-ink-950">{stats.integrity.score}</p>
          <p className="mb-1.5 text-sm text-ink-500">/ 100 · {band}</p>
        </div>
        <div className="mt-4">
          <Meter value={stats.integrity.score} tone="auto" label="Decision Integrity Index" />
        </div>
        <Link to={`/app/projects/${project.id}/readiness`} className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
          See the factors <ArrowRight className="size-3.5" />
        </Link>
      </CardBody>
    </Card>
  );
}

function StatusCard() {
  const { project, stats } = useProjectContext();
  const c = stats.counts;
  return (
    <Card>
      <CardHeader
        title="Decision status"
        description={`${c.required} required decisions · ${c.approved} approved`}
        action={
          <ButtonLink to="/app/decisions" variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
            Register
          </ButtonLink>
        }
      />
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
        <p className="mt-4 text-xs text-ink-500">{project.name}</p>
      </CardBody>
    </Card>
  );
}

function RoomsCard() {
  const { data, project } = useProjectContext();
  const rooms = projectRooms(data, project.id)
    .map((room) => ({ room, stats: roomStats(data, room.id) }))
    .sort((a, b) => a.stats.percent - b.stats.percent);
  return (
    <Card>
      <CardHeader title="Room completeness" description="Approved decisions as a share of required decisions" />
      <ul className="divide-y divide-ink-100">
        {rooms.map(({ room, stats }) => (
          <li key={room.id}>
            <Link to={`/app/projects/${project.id}#rooms`} className="flex items-center gap-4 px-5 py-3 hover:bg-ink-50/60">
              <div className="w-36 min-w-0 shrink-0">
                <p className="truncate text-sm font-medium text-ink-900">{room.name}</p>
                <p className="text-xs text-ink-500">
                  {stats.approved} of {stats.required} approved
                </p>
              </div>
              <div className="flex-1">
                <Meter value={stats.percent} tone="auto" size="sm" label={`${room.name} completeness`} />
              </div>
              <span className="tabular w-10 text-right text-sm font-semibold text-ink-900">{stats.percent}%</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AlertsCard({ limit = 5 }: { limit?: number }) {
  const { data, project } = useProjectContext();
  const alerts = lrmAlerts(data, project.id).filter((a) => a.status !== 'On track').slice(0, limit);
  return (
    <Card>
      <CardHeader
        title="Last-responsible-moment alerts"
        description="Decide-by dates from lead times and the programme"
        icon={<AlarmClock className="size-4" />}
        action={
          <ButtonLink to="/app/alerts" variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
            All
          </ButtonLink>
        }
      />
      {alerts.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="size-5" />} title="No decisions at risk" description="Every open decision is on track against its order window." />
      ) : (
        <ul className="divide-y divide-ink-100">
          {alerts.map((a) => (
            <li key={a.element.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink-900">
                  <Mono className="text-ink-500">{a.element.id}</Mono> {a.element.name}
                </p>
                <p className="text-xs text-ink-500">
                  Decide by {formatDate(a.decideBy)} · {a.leadTimeWeeks}-week lead time{a.provisional ? ' (longest option)' : ''}
                </p>
              </div>
              <LrmPill status={a.status} days={a.daysRemaining} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AssignedProjectsCard() {
  const data = useApp((s) => s.data);
  const activeProjectId = useUi((s) => s.activeProjectId);
  const projects = Object.values(data.projects);
  return (
    <Card>
      <CardHeader
        title="Assigned projects"
        icon={<FolderKanban className="size-4" />}
        action={
          <ButtonLink to="/app/projects" variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
            All
          </ButtonLink>
        }
      />
      <ul className="divide-y divide-ink-100">
        {projects.map((p) => {
          const stats = projectStats(data, p.id);
          return (
            <li key={p.id}>
              <Link to={`/app/projects/${p.id}`} className="block px-5 py-3 hover:bg-ink-50/60">
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-medium text-ink-900">{p.name}</span>
                  {p.id === activeProjectId ? <Pill tone="brand">Active</Pill> : <span className="tabular text-sm font-semibold text-ink-900">{stats.readiness}%</span>}
                </span>
                <span className="mt-0.5 block text-xs text-ink-500">
                  {p.client} · {data.revisions[p.currentRevisionId]?.code} · {stats.readiness}% ready
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ActivityCard() {
  const data = useApp((s) => s.data);
  const user = useSession((s) => s.user)!;
  const events = eventsForRole(data, user.role)
    .slice()
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);
  return (
    <Card>
      <CardHeader
        title="Recent activity"
        action={
          <ButtonLink to="/app/activity" variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
            All
          </ButtonLink>
        }
      />
      <CardBody>{events.length ? <EventList events={events} compact unreadFor={user.id} /> : <p className="text-sm text-ink-500">No activity yet.</p>}</CardBody>
    </Card>
  );
}

function DesignerDashboard() {
  const { data, project, stats } = useProjectContext();
  const c = stats.counts;
  const incoming = project.incomingRevisionId ? data.revisions[project.incomingRevisionId] : undefined;
  const reopened = projectDecisions(data, project.id).filter((d) => d.status === 'Re-opened');
  return (
    <>
      {incoming && (
        <Callout
          tone="info"
          icon={<GitBranch className="size-4" />}
          title={`Model revision ${incoming.code} is ready to process`}
          className="mb-6"
        >
          {incoming.notes}{' '}
          <Link to={`/app/projects/${project.id}/revisions`} className="font-semibold underline underline-offset-2">
            Run the Revision-Drift Guard
          </Link>
        </Callout>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Overall readiness" value={`${stats.readiness}%`} hint={`${c.approved} of ${c.required} decisions approved`} icon={<CheckCircle2 className="size-4" />} tone="success" to={`/app/projects/${project.id}/readiness`} />
        <StatTile label="Awaiting approval" value={c.pending + c.escalated} hint={`${c.escalated} escalated · ${c.overdue} overdue`} icon={<Clock className="size-4" />} tone="warning" to="/app/decisions?status=Pending" />
        <StatTile label="Re-opened by revision" value={c.reopened} hint="Need re-approval" icon={<RotateCcw className="size-4" />} tone="orange" to="/app/decisions?status=Re-opened" />
        <StatTile label="Decisions recorded" value={c.total} hint={`${c.notStarted} of ${c.required} elements not started`} icon={<ListChecks className="size-4" />} to="/app/decisions" />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <StatusCard />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <RoomsCard />
            <AlertsCard />
          </div>
          {reopened.length > 0 && (
            <Card>
              <CardHeader title="Re-opened decisions" description="Changed in a later model revision; resubmit for approval" icon={<RotateCcw className="size-4" />} />
              <ul className="divide-y divide-ink-100">
                {reopened.map((d) => (
                  <li key={d.id}>
                    <Link to={`/app/decisions/${d.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50/60">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink-900">
                          <Mono className="text-ink-500">{d.id}</Mono> {d.title}
                        </span>
                        {d.reopen && (
                          <span className="text-xs text-ink-500">
                            {data.options[d.reopen.fromOptionId]?.name} → {data.options[d.reopen.toOptionId]?.name} in{' '}
                            {data.revisions[d.reopen.revisionId]?.code}
                          </span>
                        )}
                      </span>
                      <StatusBadge status={d.status} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <IntegrityCard />
          <AssignedProjectsCard />
          <Card>
            <CardHeader title="Quick actions" />
            <CardBody className="grid gap-2">
              <ButtonLink to={`/app/projects/${project.id}/review`} variant="secondary" icon={<Box className="size-4" />} className="justify-start">
                Open 3D option review
              </ButtonLink>
              <ButtonLink to="/app/decisions/new" variant="secondary" icon={<FilePlus2 className="size-4" />} className="justify-start">
                Create a decision
              </ButtonLink>
              <ButtonLink to={`/app/projects/${project.id}/revisions`} variant="secondary" icon={<GitBranch className="size-4" />} className="justify-start">
                Model revisions
              </ButtonLink>
            </CardBody>
          </Card>
          <ActivityCard />
        </div>
      </div>
    </>
  );
}

function ClientDashboard() {
  const { data, project, stats } = useProjectContext();
  const inbox = approvalInbox(data, project.id);
  const escalated = escalatedDecisions(data, project.id);
  const exposure = [...inbox, ...escalated].reduce((sum, d) => sum + Math.max(0, decisionCost(data, d).difference), 0);
  const overdue = inbox.filter((d) => isOverdue(d)).length;
  const outcomes = recentOutcomes(data, project.id, 5);
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Awaiting your approval" value={inbox.length} hint={overdue ? `${overdue} past due date` : 'None past due'} icon={<Inbox className="size-4" />} tone={overdue ? 'danger' : 'warning'} to="/app/approvals" />
        <StatTile label="Escalated to Project Director" value={escalated.length} hint="Above your £5,000 authority" icon={<ArrowUpRight className="size-4" />} tone="violet" to="/app/decisions?status=Escalated" />
        <StatTile label="Cost exposure awaiting decision" value={gbp(exposure)} hint="Over allowance, pending and escalated" icon={<PoundSterling className="size-4" />} tone="orange" />
        <StatTile label="Overall readiness" value={`${stats.readiness}%`} hint={`${stats.counts.approved} of ${stats.counts.required} approved`} icon={<CheckCircle2 className="size-4" />} tone="success" to={`/app/projects/${project.id}/readiness`} />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader
              title="Approval inbox"
              description="Pending decisions within Client Project Manager authority, by due date"
              action={
                <ButtonLink to="/app/approvals" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
                  Open inbox
                </ButtonLink>
              }
            />
            {inbox.length === 0 ? (
              <EmptyState icon={<Inbox className="size-5" />} title="Nothing waiting for you" description="New submissions from the design team will appear here." />
            ) : (
              <ul className="divide-y divide-ink-100">
                {inbox.slice(0, 5).map((d) => {
                  const cost = decisionCost(data, d);
                  return (
                    <li key={d.id}>
                      <Link to={`/app/decisions/${d.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-ink-50/60">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink-900">
                            <Mono className="text-ink-500">{d.id}</Mono> {d.title}
                          </span>
                          <span className="text-xs text-ink-500">
                            {data.rooms[d.roomId]?.name} · {data.options[d.selectedOptionId]?.name}
                          </span>
                        </span>
                        <CostDelta value={cost.difference} className="text-sm" />
                        <span className={isOverdue(d) ? 'text-xs font-medium text-[#951c44]' : 'text-xs text-ink-500'}>Due {formatShortDate(d.dueAt)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <StatusCard />
            <Card>
              <CardHeader title="Escalated" description="Routed to the Client Project Director" icon={<ArrowUpRight className="size-4" />} />
              {escalated.length === 0 ? (
                <EmptyState title="No escalated decisions" />
              ) : (
                <ul className="divide-y divide-ink-100">
                  {escalated.map((d) => (
                    <li key={d.id}>
                      <Link to={`/app/decisions/${d.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50/60">
                        <span className="min-w-0 truncate text-sm text-ink-900">
                          <Mono className="text-ink-500">{d.id}</Mono> {d.title}
                        </span>
                        <CostDelta value={decisionCost(data, d).difference} className="text-sm" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <RoomsCard />
        </div>
        <div className="space-y-6">
          <IntegrityCard />
          <Card>
            <CardHeader
              title="Recently approved or rejected"
              icon={<History className="size-4" />}
              action={
                <ButtonLink to="/app/receipts" variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
                  Receipts
                </ButtonLink>
              }
            />
            {outcomes.length === 0 ? (
              <EmptyState title="No approvals or rejections yet" />
            ) : (
              <ul className="divide-y divide-ink-100">
                {outcomes.map(({ decision: d, outcome, at, by }) => (
                  <li key={d.id}>
                    <Link to={`/app/decisions/${d.id}`} className="block px-5 py-3 hover:bg-ink-50/60">
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-medium text-ink-900">
                          <Mono className="text-ink-500">{d.id}</Mono> {d.title}
                        </span>
                        <StatusBadge status={outcome} size="sm" />
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-500">
                        {by} · {formatShortDate(at)}
                        {outcome === 'Approved' && d.receiptIds.length > 0 && ` · receipt ${d.receiptIds.at(-1)}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <ActivityCard />
        </div>
      </div>
    </>
  );
}

function ContractorDashboard() {
  const { data, project } = useProjectContext();
  const rows = procurementRows(data, project.id);
  const approved = rows.filter((r) => !r.excluded);
  const excluded = rows.filter((r) => r.excluded);
  const value = approved.reduce((s, r) => s + r.approvedCost, 0);
  const upcoming = approved.slice().sort((a, b) => a.orderBy.localeCompare(b.orderBy));
  const next = upcoming.find((r) => r.orderBy >= new Date().toISOString().slice(0, 10)) ?? upcoming[0];
  const exports = data.exports.slice(0, 4);
  const updates = recentSpecUpdates(data, project.id, 6);
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Approved specifications" value={approved.length} hint="Ready for procurement" icon={<CheckCircle2 className="size-4" />} tone="success" to="/app/decisions" />
        <StatTile label="Approved value" value={gbp(value)} hint="Sum of approved costs" icon={<PoundSterling className="size-4" />} />
        <StatTile label="Re-opened, do not order" value={excluded.length} hint="Excluded from procurement" icon={<RotateCcw className="size-4" />} tone="orange" to="/app/decisions?status=Re-opened" />
        <StatTile label="Next order-by date" value={next ? formatShortDate(next.orderBy) : '—'} hint={next ? `${next.element.id} · ${next.option.leadTimeWeeks}-week lead time` : 'No approved items'} icon={<CalendarClock className="size-4" />} />
      </div>
      {excluded.length > 0 && (
        <Callout tone="warning" icon={<RotateCcw className="size-4" />} title={`${plural(excluded.length, 'decision')} re-opened by a model revision`} className="mt-6">
          {excluded.map((r) => `${r.decision.id} (${r.element.name})`).join(', ')}. The previous approval is superseded: do not order until re-approved.
        </Callout>
      )}
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Procurement schedule"
            description="Approved decisions by order-by date (site date minus lead time)"
            action={
              <ButtonLink to="/app/procurement" size="sm" icon={<FileSpreadsheet className="size-3.5" />}>
                Export
              </ButtonLink>
            }
          />
          {upcoming.length === 0 ? (
            <EmptyState title="No approved decisions yet" description="Approved specifications appear here once the client signs them off." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-ink-500">
                  <tr className="border-b border-ink-100">
                    <th className="px-5 py-2.5 font-medium">Element</th>
                    <th className="px-3 py-2.5 font-medium">Specification</th>
                    <th className="px-3 py-2.5 text-right font-medium">Approved cost</th>
                    <th className="px-5 py-2.5 text-right font-medium">Order by</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.slice(0, 7).map((r) => (
                    <tr key={r.decision.id} className="border-b border-ink-50 last:border-0">
                      <td className="px-5 py-2.5">
                        <Link to={`/app/decisions/${r.decision.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {r.element.name}
                        </Link>
                        <p className="text-xs text-ink-500">
                          <Mono>{r.element.id}</Mono> · {r.room.name}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-ink-700">
                        {r.option.name}
                        <p className="text-xs text-ink-500">{r.option.specRef}</p>
                      </td>
                      <td className="tabular px-3 py-2.5 text-right text-ink-900">{gbp(r.approvedCost)}</td>
                      <td className="tabular px-5 py-2.5 text-right text-ink-700">{formatShortDate(r.orderBy)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="space-y-6 xl:row-span-2">
          <AssignedProjectsCard />
          <Card>
            <CardHeader title="Recent exports" />
            {exports.length === 0 ? (
              <EmptyState icon={<FileSpreadsheet className="size-5" />} title="No exports yet" description="CSV and PDF exports you create are listed here." />
            ) : (
              <ul className="divide-y divide-ink-100">
                {exports.map((e) => (
                  <li key={e.id} className="px-5 py-3">
                    <p className="text-sm font-medium text-ink-900">
                      {e.format} · {plural(e.count, 'item')}
                    </p>
                    <p className="text-xs text-ink-500">
                      {e.projectLabel} · {gbp(e.totalCost)} · {formatShortDate(e.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <ActivityCard />
        </div>
        <Card className="xl:col-span-2 xl:row-start-2">
          <CardHeader
            title="Recently updated specifications"
            description="Approvals and re-openings, newest first"
            icon={<History className="size-4" />}
            action={
              <ButtonLink to="/app/decisions" variant="ghost" size="sm" iconRight={<ArrowRight className="size-3.5" />}>
                All specifications
              </ButtonLink>
            }
          />
          {updates.length === 0 ? (
            <EmptyState title="No approved specifications yet" />
          ) : (
            <ul className="divide-y divide-ink-100">
              {updates.map(({ decision: d, change, at }) => {
                const option = data.options[d.selectedOptionId];
                return (
                  <li key={d.id}>
                    <Link to={`/app/decisions/${d.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-ink-50/60">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink-900">
                          <Mono className="text-ink-500">{d.id}</Mono> {d.title}
                        </span>
                        <span className="text-xs text-ink-500">
                          {change === 'Re-opened' ? 'Do not order: re-opened in ' + (data.revisions[d.revisionId]?.code ?? 'a later revision') : `${option?.name} · ${option?.specRef}`}
                        </span>
                      </span>
                      <span className="text-xs text-ink-500">{formatShortDate(at)}</span>
                      <StatusBadge status={change} size="sm" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

export default function DashboardPage() {
  const user = useSession((s) => s.user)!;
  const { project } = useProjectContext();
  const first = user.fullName.split(' ')[0];
  const descriptions = {
    designer: 'Readiness, approvals and revision changes across your project.',
    client: 'Decisions waiting for your approval and the cost consequences.',
    contractor: 'Approved specifications, costs and anything re-opened since approval.',
  } as const;
  return (
    <>
      <PageHeader
        eyebrow={`${ROLE_LABEL[user.role]} dashboard`}
        title={`Good to see you, ${first}`}
        description={descriptions[user.role]}
        meta={
          <span className="text-xs text-ink-500">
            {project.name} · {project.stage} · Practical completion {formatDate(project.practicalCompletion)}
          </span>
        }
      />
      {user.role === 'designer' && <DesignerDashboard />}
      {user.role === 'client' && <ClientDashboard />}
      {user.role === 'contractor' && <ContractorDashboard />}
    </>
  );
}
