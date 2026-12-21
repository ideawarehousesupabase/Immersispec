import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReceiptText, SearchX } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { Card, PageHeader } from '../../components/ui/Card';
import { Mono, Pill } from '../../components/ui/Badge';
import { SearchInput } from '../../components/ui/Field';
import { Segmented } from '../../components/ui/Data';
import { EmptyState } from '../../components/ui/Feedback';
import { CostDelta, ProjectScopeSelect, useProjectScope } from '../../components/app/shared';
import { formatDateTime, gbp } from '../../lib/format';

type View = 'all' | 'Valid' | 'Superseded';

export default function ReceiptsPage() {
  const data = useApp((s) => s.data);
  const { scope, value, setScope } = useProjectScope();
  const [view, setView] = useState<View>('all');
  const [query, setQuery] = useState('');

  const base = useMemo(
    () =>
      Object.values(data.receipts)
        .filter((r) => !scope || r.projectId === scope)
        .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt)),
    [data.receipts, scope],
  );
  const rows = base.filter((r) => {
    if (view !== 'all' && r.status !== view) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [r.id, r.decisionId, r.elementId, r.optionName, r.specRef, r.approverName].join(' ').toLowerCase().includes(q);
  });

  return (
    <>
      <PageHeader
        title="Signed decision receipts"
        description="Each approval issues a receipt that records what was approved, by whom, at what cost and against which model revision. Receipts are superseded when the Revision-Drift Guard re-opens a decision."
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'All', count: base.length },
            { value: 'Valid', label: 'Valid', count: base.filter((r) => r.status === 'Valid').length },
            { value: 'Superseded', label: 'Superseded', count: base.filter((r) => r.status === 'Superseded').length },
          ]}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="Search receipt, decision, element or approver" className="w-full sm:w-80" />
        <ProjectScopeSelect value={value} onChange={setScope} />
      </div>
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          base.length === 0 ? (
            <EmptyState icon={<ReceiptText className="size-5" />} title="No receipts yet" description="Receipts are issued when a Client Approver approves a decision." />
          ) : (
            <EmptyState icon={<SearchX className="size-5" />} title="No receipts match" />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-ink-50/80 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Receipt</th>
                  <th className="px-3 py-2.5 font-medium">Decision · element</th>
                  <th className="px-3 py-2.5 font-medium">Approved option</th>
                  <th className="px-3 py-2.5 text-right font-medium">Approved cost</th>
                  <th className="px-3 py-2.5 text-right font-medium">Difference</th>
                  <th className="px-3 py-2.5 font-medium">Approver</th>
                  <th className="px-3 py-2.5 font-medium">Rev</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-ink-100 hover:bg-ink-50/60">
                    <td className="px-5 py-3">
                      <Link to={`/app/receipts/${r.id}`} className="whitespace-nowrap font-mono text-[13px] font-medium text-ink-900 hover:text-brand-700">
                        {r.id}
                      </Link>
                      <p className="text-xs text-ink-500">{formatDateTime(r.approvedAt)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Link to={`/app/decisions/${r.decisionId}`} className="whitespace-nowrap font-mono text-xs text-ink-700 hover:text-brand-700">
                        {r.decisionId}
                      </Link>
                      <p className="text-xs text-ink-500">
                        <Mono>{r.elementId}</Mono> · {data.rooms[r.roomId]?.name}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-ink-900">{r.optionName}</p>
                      <p className="font-mono text-xs text-ink-500">{r.specRef}</p>
                    </td>
                    <td className="tabular px-3 py-3 text-right text-ink-900">{gbp(r.approvedCost)}</td>
                    <td className="px-3 py-3 text-right">
                      <CostDelta value={r.costDifference} />
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <p className="text-ink-900">{r.approverName}</p>
                      <p className="text-ink-500">{r.approverAuthority}</p>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs">{data.revisions[r.revisionId]?.code}</td>
                    <td className="px-5 py-3">
                      <Pill tone={r.status === 'Valid' ? 'success' : 'neutral'}>{r.status}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
