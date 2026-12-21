import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilePlus2, ListChecks, SearchX } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { decisionCost, isOverdue, projectDecisions, visibleDecisions } from '../../domain/selectors';
import { AUTHORITY_LABEL } from '../../domain/approval';
import { DECISION_STATUSES, ELEMENT_CATEGORIES, type DecisionStatus } from '../../domain/types';
import { Card, PageHeader } from '../../components/ui/Card';
import { Mono, StatusBadge } from '../../components/ui/Badge';
import { ButtonLink, Button } from '../../components/ui/Button';
import { SearchInput } from '../../components/ui/Field';
import { Segmented } from '../../components/ui/Data';
import { EmptyState } from '../../components/ui/Feedback';
import { CostDelta, ProjectScopeSelect, useProjectScope } from '../../components/app/shared';
import { cn, formatShortDate, gbp } from '../../lib/format';

type View = 'all' | DecisionStatus;
type Sort = 'id' | 'updated' | 'difference' | 'due';

const selectCls =
  'h-9 rounded-lg border border-ink-200 bg-white pl-3 pr-8 text-sm text-ink-800 shadow-card hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30';

export default function DecisionRegisterPage() {
  const data = useApp((s) => s.data);
  const actor = useActor();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { scope, value: scopeValue, setScope } = useProjectScope();
  // The status view lives in the URL so dashboard links and the browser history select it.
  const statusParam = params.get('status');
  const view: View = DECISION_STATUSES.includes(statusParam as DecisionStatus) ? (statusParam as DecisionStatus) : 'all';
  const [query, setQuery] = useState('');
  const [room, setRoom] = useState('all');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<Sort>('id');

  const base = useMemo(() => visibleDecisions(projectDecisions(data, scope), actor.role), [data, scope, actor.role]);
  const statuses = actor.role === 'contractor' ? (['Approved', 'Re-opened'] as DecisionStatus[]) : DECISION_STATUSES;
  const rooms = Object.values(data.rooms).filter((r) => !scope || r.projectId === scope);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = base.filter((d) => {
      if (view !== 'all' && d.status !== view) return false;
      if (room !== 'all' && d.roomId !== room) return false;
      const el = data.elements[d.elementId];
      if (category !== 'all' && el.category !== category) return false;
      if (!q) return true;
      const option = data.options[d.selectedOptionId];
      return [d.id, d.title, el.id, el.name, option.name, option.specRef, option.manufacturer, data.rooms[d.roomId]?.name]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    const cost = (id: string) => decisionCost(data, data.decisions[id]).difference;
    return filtered.sort((a, b) => {
      switch (sort) {
        case 'updated':
          return b.updatedAt.localeCompare(a.updatedAt);
        case 'difference':
          return cost(b.id) - cost(a.id);
        case 'due':
          return (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999');
        default:
          return a.id.localeCompare(b.id);
      }
    });
  }, [base, view, room, category, query, sort, data]);

  const countFor = (s: DecisionStatus) => base.filter((d) => d.status === s).length;
  const changeView = (v: View) => {
    const next = new URLSearchParams(params);
    if (v === 'all') next.delete('status');
    else next.set('status', v);
    setParams(next, { replace: true });
  };
  const filtersActive = query || room !== 'all' || category !== 'all' || view !== 'all';

  const title = actor.role === 'contractor' ? 'Approved specifications' : actor.role === 'client' ? 'Decisions' : 'Decision register';
  const description =
    actor.role === 'contractor'
      ? 'Approved decisions with finalised specifications and costs, and decisions re-opened since approval.'
      : 'Every design decision, linked to its room, BIM element, selected option, cost, approver and model revision.';

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          actor.role === 'designer' && (
            <ButtonLink to="/app/decisions/new" icon={<FilePlus2 className="size-4" />}>
              New decision
            </ButtonLink>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3">
        <Segmented
          value={view}
          onChange={changeView}
          options={[{ value: 'all' as View, label: 'All', count: base.length }, ...statuses.map((s) => ({ value: s as View, label: s, count: countFor(s) }))]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search ID, element, option or spec ref" className="w-full sm:w-72" />
          <ProjectScopeSelect
            value={scopeValue}
            onChange={(v) => {
              setScope(v);
              setRoom('all');
            }}
          />
          <select aria-label="Room" value={room} onChange={(e) => setRoom(e.target.value)} className={selectCls}>
            <option value="all">All rooms</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
            <option value="all">All categories</option>
            {ELEMENT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={selectCls}>
            <option value="id">Sort: ID</option>
            <option value="updated">Sort: last updated</option>
            <option value="difference">Sort: cost difference</option>
            <option value="due">Sort: due date</option>
          </select>
          {filtersActive && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery('');
                setRoom('all');
                setCategory('all');
                changeView('all');
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          base.length === 0 ? (
            <EmptyState
              icon={<ListChecks className="size-5" />}
              title="No decisions yet"
              description={actor.role === 'designer' ? 'Create a decision from the 3D option review or with New decision.' : 'Decisions appear here once they are shared with you.'}
            />
          ) : (
            <EmptyState icon={<SearchX className="size-5" />} title="No decisions match these filters" description="Try a different search or clear the filters." />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1220px] text-left text-sm">
              <thead className="bg-ink-50/80 text-xs text-ink-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Decision</th>
                  <th className="px-3 py-2.5 font-medium">Project · room</th>
                  <th className="px-3 py-2.5 font-medium">Element</th>
                  <th className="px-3 py-2.5 font-medium">Selected option · spec</th>
                  <th className="px-3 py-2.5 text-right font-medium">Allowance</th>
                  <th className="px-3 py-2.5 text-right font-medium">Selected</th>
                  <th className="px-3 py-2.5 text-right font-medium">Difference</th>
                  <th className="px-3 py-2.5 font-medium">Approver</th>
                  <th className="px-3 py-2.5 font-medium">Rev</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Due · updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const el = data.elements[d.elementId];
                  const option = data.options[d.selectedOptionId];
                  const cost = decisionCost(data, d);
                  const overdue = isOverdue(d);
                  return (
                    <tr
                      key={d.id}
                      className="cursor-pointer border-t border-ink-100 hover:bg-ink-50/60"
                      onClick={() => navigate(`/app/decisions/${d.id}`)}
                    >
                      <td className="px-4 py-3">
                        <Link to={`/app/decisions/${d.id}`} className="whitespace-nowrap font-mono text-[13px] font-medium text-ink-900 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                          {d.id}
                        </Link>
                        {d.changesRequested && <p className="text-[11px] font-medium text-[#7a5000]">Changes requested</p>}
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-ink-800">{data.rooms[d.roomId]?.name}</p>
                        <p className="text-xs text-ink-500">{data.projects[d.projectId]?.name}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-ink-900">{el.name}</p>
                        <p className="text-xs text-ink-500">
                          <Mono>{el.id}</Mono> · {el.category}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-ink-800">{option.name}</p>
                        <p className="text-xs text-ink-500">
                          <Mono>{option.specRef}</Mono>
                        </p>
                      </td>
                      <td className="tabular px-3 py-3 text-right text-ink-700">{gbp(cost.allowance)}</td>
                      <td className="tabular px-3 py-3 text-right text-ink-900">{gbp(cost.selected)}</td>
                      <td className="px-3 py-3 text-right">
                        <CostDelta value={cost.difference} />
                      </td>
                      <td className="px-3 py-3 text-xs text-ink-700">
                        {d.approvedBy ? (
                          <>
                            <p className="text-ink-900">{d.approvedBy.name}</p>
                            <p className="text-ink-500">{d.approvedBy.title?.split(',')[0]}</p>
                          </>
                        ) : (
                          <p>{AUTHORITY_LABEL[d.authority]}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-ink-700">{data.revisions[d.revisionId]?.code}</td>
                      <td className="px-3 py-3">
                        <StatusBadge status={d.status} size="sm" />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className={cn(overdue ? 'font-medium text-[#951c44]' : 'text-ink-700')}>{d.dueAt ? `Due ${formatShortDate(d.dueAt)}${overdue ? ' · overdue' : ''}` : '—'}</p>
                        <p className="text-ink-500">Updated {formatShortDate(d.updatedAt)}</p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && (
          <div className="border-t border-ink-100 px-4 py-2.5 text-xs text-ink-500">
            Showing {rows.length} of {base.length} decisions
          </div>
        )}
      </Card>
    </>
  );
}
