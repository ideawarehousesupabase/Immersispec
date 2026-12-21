import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Info, Table2, BarChart3 } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { canRoleSeeDecision, projectRooms, projectStats, riskRanking, roomStats, type RiskItem } from '../../domain/selectors';
import { RISK_FACTOR_LABEL, RISK_RULES, RISK_WEIGHTS, type RiskFactor } from '../../domain/readiness';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
import { Meter, Segmented, StatusBar, Tip } from '../../components/ui/Data';
import { Mono, StatusBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/Feedback';
import { cn, gbp, signedGbp } from '../../lib/format';
import NotFoundPage from '../NotFoundPage';

const FACTORS: RiskFactor[] = ['age', 'dependencies', 'cost', 'leadTime', 'drift'];
/** Categorical order validated for adjacent-pair CVD separation (dataviz palette). */
const FACTOR_COLOR: Record<RiskFactor, string> = {
  age: '#257de0',
  dependencies: '#f47230',
  cost: '#00b894',
  leadTime: '#f2a600',
  drift: '#ee7fac',
};

function factorDetail(item: RiskItem, f: RiskFactor): string {
  const i = item.inputs;
  switch (f) {
    case 'age':
      return item.decision ? `${i.ageDays} days open` : 'No decision yet';
    case 'dependencies':
      return `${i.dependents} open dependents, ${i.openUpstream} open upstream`;
    case 'cost':
      return i.costDifference > 0 ? `${signedGbp(i.costDifference)} over allowance` : 'Within allowance';
    case 'leadTime':
      return i.daysToDecideBy < 0 ? `Decide-by date passed ${Math.abs(i.daysToDecideBy)} days ago` : `${i.daysToDecideBy} days to decide-by date`;
    case 'drift':
      return i.reopenedByRevision ? 'Re-opened by a model revision' : i.changedRecently ? 'Changed in the current revision' : 'No revision drift';
  }
}

function RiskBar({ item }: { item: RiskItem }) {
  const scale = 100;
  return (
    <div className="flex h-3 w-full items-stretch gap-[2px]" role="img" aria-label={`Risk ${item.risk.total} of 100`}>
      {FACTORS.filter((f) => item.risk.factors[f] > 0).map((f, idx, arr) => (
        <Tip
          key={f}
          content={
            <>
              <span className="font-semibold">{RISK_FACTOR_LABEL[f]}</span>: {item.risk.factors[f]} of {RISK_WEIGHTS[f]} points
              <br />
              <span className="text-ink-300">{factorDetail(item, f)}</span>
            </>
          }
          className="h-full"
        >
          <span
            tabIndex={0}
            className={cn('block h-full outline-none focus-visible:ring-2 focus-visible:ring-brand-500', idx === 0 && 'rounded-l-[3px]', idx === arr.length - 1 && 'rounded-r-[3px]')}
            style={{ width: `${(item.risk.factors[f] / scale) * 100}cqw`, minWidth: 3, background: FACTOR_COLOR[f] }}
          />
        </Tip>
      ))}
    </div>
  );
}

export default function ReadinessPage() {
  const { projectId = '' } = useParams();
  const data = useApp((s) => s.data);
  const role = useActor().role;
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const project = data.projects[projectId];
  const stats = useMemo(() => (project ? projectStats(data, project.id) : null), [data, project]);
  const ranking = useMemo(() => (project ? riskRanking(data, project.id) : []), [data, project]);

  if (!project || !stats) return <NotFoundPage inApp />;
  const rooms = projectRooms(data, project.id).map((room) => ({ room, s: roomStats(data, room.id) }));
  const attention = rooms.filter(({ s }) => s.percent < 60 || s.reopened > 0).sort((a, b) => a.s.percent - b.s.percent);
  const c = stats.counts;
  const avgFactor = (f: RiskFactor) => (ranking.length ? ranking.reduce((sum, r) => sum + r.risk.factors[f], 0) / c.required : 0);
  const totalAvgRisk = FACTORS.reduce((s, f) => s + avgFactor(f), 0);

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to={`/app/projects/${project.id}`} className="hover:text-ink-800">
            {project.name}
          </Link>
        }
        title="Readiness and decision integrity"
        description="Room completeness shows the share of required decisions that are approved. The Decision Integrity Index is calculated from five transparent rules; no AI or prediction is involved."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Decision Integrity Index" />
          <CardBody>
            <div className="flex items-end gap-2">
              <p className="tabular text-6xl font-semibold leading-none tracking-tight text-ink-950">{stats.integrity.score}</p>
              <p className="mb-1 text-sm text-ink-500">/ 100</p>
            </div>
            <p className={cn('mt-2 text-sm font-semibold', stats.integrity.band === 'Strong' ? 'text-[#0b5f37]' : stats.integrity.band === 'Moderate' ? 'text-[#7a5000]' : 'text-[#a84300]')}>
              {stats.integrity.band}
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-ink-600">
              100 minus the average risk of all {c.required} required decisions. Approved decisions carry zero risk. Bands: Strong 80 and above, Moderate 60 to 79, At risk below
              60.
            </p>
            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-ink-500">Where the {Math.round(totalAvgRisk)} points of average risk come from</p>
              <div className="flex h-3 w-full gap-[2px]">
                {FACTORS.filter((f) => avgFactor(f) > 0).map((f, i, arr) => (
                  <Tip
                    key={f}
                    content={`${RISK_FACTOR_LABEL[f]}: ${avgFactor(f).toFixed(1)} points on average`}
                    className="h-full"
                    style={{ flexGrow: avgFactor(f), flexBasis: 0, minWidth: 3 }}
                  >
                    <span
                      tabIndex={0}
                      className={cn('block h-full w-full', i === 0 && 'rounded-l-[3px]', i === arr.length - 1 && 'rounded-r-[3px]')}
                      style={{ background: FACTOR_COLOR[f] }}
                    />
                  </Tip>
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
                {FACTORS.map((f) => (
                  <li key={f} className="flex items-center gap-1.5 text-xs text-ink-600">
                    <span className="size-2.5 rounded-sm" style={{ background: FACTOR_COLOR[f] }} aria-hidden />
                    {RISK_FACTOR_LABEL[f]} <span className="tabular ml-auto font-medium text-ink-900">{avgFactor(f).toFixed(1)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={`Overall readiness ${stats.readiness}%`} description={`${c.approved} of ${c.required} required decisions approved`} />
          <CardBody>
            <StatusBar
              variant="tall"
              legend
              counts={{ Approved: c.approved, Pending: c.pending, Escalated: c.escalated, 'Re-opened': c.reopened, Rejected: c.rejected, Proposed: c.proposed, 'Not started': c.notStarted }}
            />
            <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
              {rooms.map(({ room, s }) => (
                <div key={room.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-ink-900">{room.name}</p>
                    <p className="tabular text-sm font-semibold text-ink-900">{s.percent}%</p>
                  </div>
                  <div className="mt-1.5">
                    <Meter value={s.percent} tone="auto" label={`${room.name} completeness`} />
                  </div>
                  <p className="mt-1 text-xs text-ink-500">
                    {s.approved}/{s.required} approved
                    {s.pending + s.escalated > 0 && ` · ${s.pending + s.escalated} awaiting`}
                    {s.reopened > 0 && ` · ${s.reopened} re-opened`}
                    {s.notStarted > 0 && ` · ${s.notStarted} not started`}
                  </p>
                </div>
              ))}
            </div>
            {attention.length > 0 && (
              <div className="mt-6 rounded-lg border border-[#f3d48a] bg-[#fffaeb] px-4 py-3">
                <p className="text-sm font-semibold text-[#6e4a00]">Rooms needing attention</p>
                <ul className="mt-1 space-y-0.5 text-[13px] text-[#6e4a00]">
                  {attention.map(({ room, s }) => (
                    <li key={room.id}>
                      {room.name}: {s.percent}% complete{s.reopened ? `, ${s.reopened} re-opened by revision` : ''}
                      {s.notStarted ? `, ${s.notStarted} without a decision` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Decision risk ranking"
          description="Open decisions ordered by risk score (0 to 100). Hover a segment for the rule that produced it."
          action={
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'chart', label: <span className="inline-flex items-center gap-1"><BarChart3 className="size-3.5" /> Chart</span> },
                { value: 'table', label: <span className="inline-flex items-center gap-1"><Table2 className="size-3.5" /> Table</span> },
              ]}
            />
          }
        />
        {ranking.length === 0 ? (
          <EmptyState title="Every decision is approved" description="There is no open decision risk on this project." />
        ) : view === 'chart' ? (
          <>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 border-b border-ink-100 px-5 py-2.5">
              {FACTORS.map((f) => (
                <li key={f} className="flex items-center gap-1.5 text-xs text-ink-600">
                  <span className="size-2.5 rounded-sm" style={{ background: FACTOR_COLOR[f] }} aria-hidden />
                  {RISK_FACTOR_LABEL[f]} (max {RISK_WEIGHTS[f]})
                </li>
              ))}
            </ul>
            <ul className="divide-y divide-ink-100">
              {ranking.map((item) => {
                const visible = item.decision && canRoleSeeDecision(item.decision, role);
                return (
                  <li key={item.element.id} className="grid grid-cols-1 items-center gap-x-4 gap-y-2 px-5 py-3 sm:grid-cols-[260px_minmax(0,1fr)_48px]">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink-900">
                        <Mono className="text-ink-500">{item.element.id}</Mono> {item.element.name}
                      </p>
                      <p className="flex items-center gap-2 text-xs text-ink-500">
                        {item.room.name} ·{' '}
                        {visible ? (
                          <Link to={`/app/decisions/${item.decision!.id}`} className="hover:underline">
                            <StatusBadge status={item.status} size="sm" />
                          </Link>
                        ) : (
                          <StatusBadge status={item.decision ? 'Proposed' : 'Not started'} size="sm" />
                        )}
                      </p>
                    </div>
                    <div className="[container-type:inline-size]">
                      <RiskBar item={item} />
                    </div>
                    <p className="tabular text-right text-sm font-semibold text-ink-900">{item.risk.total}</p>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-ink-50/80 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Element</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  {FACTORS.map((f) => (
                    <th key={f} className="px-3 py-2.5 text-right font-medium">
                      {RISK_FACTOR_LABEL[f]}
                    </th>
                  ))}
                  <th className="px-5 py-2.5 text-right font-medium">Risk</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((item) => (
                  <tr key={item.element.id} className="border-t border-ink-100">
                    <td className="px-5 py-2.5">
                      <Mono className="text-xs text-ink-500">{item.element.id}</Mono> {item.element.name}
                    </td>
                    <td className="px-3 py-2.5 text-xs">{item.status}</td>
                    {FACTORS.map((f) => (
                      <td key={f} className="tabular px-3 py-2.5 text-right text-ink-700" title={factorDetail(item, f)}>
                        {item.risk.factors[f]}
                      </td>
                    ))}
                    <td className="tabular px-5 py-2.5 text-right font-semibold text-ink-950">{item.risk.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="How the score is calculated" icon={<Info className="size-4" />} description="Fixed, explainable rules. Each open decision scores up to 100 points of risk." />
        <ul className="grid grid-cols-1 gap-px bg-ink-100 sm:grid-cols-2 lg:grid-cols-5">
          {FACTORS.map((f) => (
            <li key={f} className="bg-white p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                <span className="size-2.5 rounded-sm" style={{ background: FACTOR_COLOR[f] }} aria-hidden />
                {RISK_FACTOR_LABEL[f]}
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-600">{RISK_RULES[f]}</p>
            </li>
          ))}
        </ul>
        <p className="border-t border-ink-100 px-5 py-3 text-xs text-ink-500">
          Cost exposure uses the selected option against the element allowance ({gbp(8000)} over allowance scores the maximum). Lead time uses the decide-by date: site date
          minus supplier lead time minus a 14-day procurement buffer.
        </p>
      </Card>
    </>
  );
}
