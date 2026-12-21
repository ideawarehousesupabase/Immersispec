import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, CheckCircle2, Info } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { canRoleSeeDecision, lrmAlerts, type LrmItem } from '../../domain/selectors';
import { PROCUREMENT_BUFFER_DAYS, type LrmStatus } from '../../domain/lrm';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { Mono, StatusBadge, LRM_STYLE } from '../../components/ui/Badge';
import { Segmented, Tip } from '../../components/ui/Data';
import { EmptyState } from '../../components/ui/Feedback';
import { LrmPill, ProjectScopeSelect, useProjectScope } from '../../components/app/shared';
import { cn, formatDate, formatShortDate } from '../../lib/format';

const ORDER: LrmStatus[] = ['Missed', 'Critical', 'Approaching', 'On track'];
const RANGE = { min: -42, max: 126 };

function Timeline({ items }: { items: LrmItem[] }) {
  const span = RANGE.max - RANGE.min;
  const pos = (d: number) => ((Math.max(RANGE.min, Math.min(RANGE.max, d)) - RANGE.min) / span) * 100;
  const ticks = [-28, 0, 14, 35, 63, 91, 119];
  // Stack markers that fall close together so they never hide each other.
  const lanes: number[] = [];
  const placed = items
    .slice()
    .sort((a, b) => a.daysRemaining - b.daysRemaining)
    .map((item) => {
      const x = pos(item.daysRemaining);
      let lane = lanes.findIndex((last) => x - last > 1.6);
      if (lane === -1) lane = lanes.length;
      lanes[lane] = x;
      return { item, x, lane };
    });
  const height = Math.max(3, lanes.length) * 14 + 16;
  return (
    <div className="px-5 pb-4 pt-6">
      <div className="relative" style={{ height }}>
        {/* status bands */}
        <div className="absolute inset-x-0 bottom-0 top-0">
          {[
            { from: RANGE.min, to: 0, s: 'Missed' as LrmStatus },
            { from: 0, to: 14, s: 'Critical' as LrmStatus },
            { from: 14, to: 35, s: 'Approaching' as LrmStatus },
            { from: 35, to: RANGE.max, s: 'On track' as LrmStatus },
          ].map((b) => (
            <div key={b.s} className="absolute inset-y-0" style={{ left: `${pos(b.from)}%`, width: `${pos(b.to) - pos(b.from)}%`, background: `${LRM_STYLE[b.s].fill}12` }} />
          ))}
          <div className="absolute inset-y-0 w-px bg-ink-900" style={{ left: `${pos(0)}%` }} />
          <span className="absolute -top-5 -translate-x-1/2 text-[11px] font-medium text-ink-900" style={{ left: `${pos(0)}%` }}>
            Today
          </span>
        </div>
        {placed.map(({ item, x, lane }) => (
          <div key={item.element.id} className="absolute -translate-x-1/2" style={{ left: `${x}%`, top: lane * 14 + 8 }}>
          <Tip
            content={
              <>
                <span className="font-semibold">
                  {item.element.id} · {item.element.name}
                </span>
                <br />
                Decide by {formatDate(item.decideBy)} ({item.daysRemaining < 0 ? `${Math.abs(item.daysRemaining)} days ago` : `in ${item.daysRemaining} days`})
              </>
            }
          >
            <Link
              to={item.decision ? `/app/decisions/${item.decision.id}` : `/app/projects/${item.element.projectId}/review?element=${item.element.id}`}
              aria-label={`${item.element.name}: ${item.status}`}
              className="block size-2.5 rounded-full ring-2 ring-white transition-transform hover:scale-150 focus-visible:scale-150 focus-visible:outline-none"
              style={{ background: LRM_STYLE[item.status].fill }}
            />
          </Tip>
          </div>
        ))}
      </div>
      <div className="relative mt-1 h-4 border-t border-ink-200">
        {ticks.map((t) => (
          <span key={t} className="absolute top-1 -translate-x-1/2 text-[10px] text-ink-500" style={{ left: `${pos(t)}%` }}>
            {t === 0 ? '0' : t > 0 ? `+${t}d` : `${t}d`}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AlertsPage() {
  const data = useApp((s) => s.data);
  const role = useActor().role;
  const { scope, value, setScope } = useProjectScope();
  const [view, setView] = useState<'open' | LrmStatus>('open');
  const all = useMemo(() => lrmAlerts(data, scope), [data, scope]);
  const count = (s: LrmStatus) => all.filter((a) => a.status === s).length;
  const rows = all.filter((a) => (view === 'open' ? a.status !== 'On track' : a.status === view));

  return (
    <>
      <PageHeader
        title="Last-responsible-moment alerts"
        description={`Each open decision has a decide-by date: the date its element is needed on site, minus the supplier lead time, minus a ${PROCUREMENT_BUFFER_DAYS}-day procurement buffer. Alerts use fixed rules, not prediction.`}
        actions={<ProjectScopeSelect value={value} onChange={setScope} />}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ORDER.map((s) => (
          <button
            key={s}
            onClick={() => setView(s)}
            className={cn('rounded-xl border bg-white p-4 text-left shadow-card transition-colors hover:border-ink-300', view === s ? 'border-ink-900' : 'border-ink-200/80')}
          >
            <div className="flex items-center justify-between">
              <LrmPill status={s} />
              <span className="size-2.5 rounded-full" style={{ background: LRM_STYLE[s].fill }} aria-hidden />
            </div>
            <p className="tabular mt-3 text-[26px] font-semibold leading-none text-ink-950">{count(s)}</p>
            <p className="mt-1.5 text-xs text-ink-500">
              {s === 'Missed' && 'Decide-by date has passed'}
              {s === 'Critical' && 'Within 14 days of decide-by'}
              {s === 'Approaching' && 'Within 35 days of decide-by'}
              {s === 'On track' && 'More than 35 days remaining'}
            </p>
          </button>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Decide-by timeline"
          description="Open decisions by days until their decide-by date. Hover a marker for details."
          action={
            <ul className="hidden flex-wrap gap-x-3 gap-y-1 sm:flex">
              {ORDER.map((s) => (
                <li key={s} className="flex items-center gap-1.5 text-xs text-ink-600">
                  <span className="size-2.5 rounded-full" style={{ background: LRM_STYLE[s].fill }} aria-hidden />
                  {s}
                </li>
              ))}
            </ul>
          }
        />
        {all.length === 0 ? <EmptyState icon={<CheckCircle2 className="size-5" />} title="Every decision is approved" /> : <Timeline items={all} />}
      </Card>

      <Card className="mt-6">
        <CardHeader
          title="Alerts"
          icon={<AlarmClock className="size-4" />}
          action={
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[{ value: 'open' as const, label: 'Needs action', count: all.length - count('On track') }, ...ORDER.map((s) => ({ value: s, label: s, count: count(s) }))]}
            />
          }
        />
        {rows.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-5" />} title="No alerts in this view" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-ink-50/80 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Element</th>
                  <th className="px-3 py-2.5 font-medium">Decision</th>
                  <th className="px-3 py-2.5 font-medium">Option and lead time</th>
                  <th className="px-3 py-2.5 font-medium">Needed on site</th>
                  <th className="px-3 py-2.5 font-medium">Decide by</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const visible = a.decision && canRoleSeeDecision(a.decision, role);
                  return (
                    <tr key={a.element.id} className="border-t border-ink-100">
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink-900">{a.element.name}</p>
                        <p className="text-xs text-ink-500">
                          <Mono>{a.element.id}</Mono> · {a.room.name}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        {visible ? (
                          <Link to={`/app/decisions/${a.decision!.id}`} className="inline-flex items-center gap-2 hover:underline">
                            <Mono className="text-xs">{a.decision!.id}</Mono> <StatusBadge status={a.decision!.status} size="sm" />
                          </Link>
                        ) : a.decision ? (
                          <span className="text-xs text-ink-500">In preparation</span>
                        ) : (
                          <StatusBadge status="Not started" size="sm" />
                        )}
                      </td>
                      <td className="px-3 py-3 text-ink-700">
                        {a.provisional ? <span className="text-ink-500">Longest option: </span> : null}
                        {a.option.name}
                        <p className="text-xs text-ink-500">{a.leadTimeWeeks}-week lead time</p>
                      </td>
                      <td className="px-3 py-3 text-ink-700">
                        {formatShortDate(a.siteDate)}
                        <p className="text-xs text-ink-500">{a.activityName}</p>
                      </td>
                      <td className="tabular px-3 py-3 font-medium text-ink-900">{formatDate(a.decideBy)}</td>
                      <td className="px-5 py-3">
                        <LrmPill status={a.status} days={a.daysRemaining} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="flex items-start gap-2 border-t border-ink-100 px-5 py-3 text-xs text-ink-500">
          <Info className="mt-0.5 size-3.5 shrink-0" /> Where no option is chosen yet, the decide-by date uses the option with the longest lead time, so the alert is never later than it
          should be.
        </p>
      </Card>
    </>
  );
}
