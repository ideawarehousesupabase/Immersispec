import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Inbox, MessageSquare, Scale, Undo2, UserCheck, XCircle } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { approvalInbox, decisionCost, escalatedDecisions, isOverdue } from '../../domain/selectors';
import { APPROVAL_MATRIX, AUTHORITY_LABEL, checkApprovalAuthority } from '../../domain/approval';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { Mono, Pill } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/Feedback';
import { CostDelta, OptionSwatch, ProjectScopeSelect, useApprovalDialog, useProjectScope } from '../../components/app/shared';
import { formatShortDate, gbp, relativeTime } from '../../lib/format';

export default function ApprovalInboxPage() {
  const data = useApp((s) => s.data);
  const actor = useActor();
  const approvals = useApprovalDialog();
  const { scope, value, setScope } = useProjectScope();
  const inbox = approvalInbox(data, scope);
  const escalated = escalatedDecisions(data, scope);

  return (
    <>
      <PageHeader
        title="Approval inbox"
        description="Decisions submitted by the design team for your approval. Your authority as Client Project Manager covers selections up to £5,000 over allowance; anything above is escalated to the Client Project Director."
        actions={<ProjectScopeSelect value={value} onChange={setScope} />}
      />

      <Card>
        <CardHeader title={`Pending your approval (${inbox.length})`} description="Ordered by due date" icon={<Inbox className="size-4" />} />
        {inbox.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-5" />} title="You are up to date" description="There are no decisions waiting for your approval in this scope." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {inbox.map((d) => {
              const option = data.options[d.selectedOptionId];
              const el = data.elements[d.elementId];
              const cost = decisionCost(data, d);
              const authority = checkApprovalAuthority(actor.role, { status: d.status, authority: d.authority, costDifference: cost.difference });
              const overdue = isOverdue(d);
              return (
                <li key={d.id} className="px-5 py-4">
                  <div className="flex min-w-0 flex-1 gap-3">
                    <OptionSwatch option={option} size="lg" />
                    <div className="min-w-0">
                      <Link to={`/app/decisions/${d.id}`} className="block text-sm font-semibold text-ink-950 hover:text-brand-800">
                        <Mono className="font-medium text-ink-500">{d.id}</Mono> {d.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-ink-600">
                        {data.rooms[d.roomId]?.name} · <Mono>{el.id}</Mono> · {option.name} · <Mono>{option.specRef}</Mono>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                        <span>
                          Submitted by {d.createdBy.name} {relativeTime(d.submittedAt ?? d.createdAt)}
                        </span>
                        <span>· {data.revisions[d.revisionId]?.code}</span>
                        {overdue ? <Pill tone="danger">Overdue · due {formatShortDate(d.dueAt)}</Pill> : <span>· Due {formatShortDate(d.dueAt)}</span>}
                        {d.reopen && <Pill tone="orange">Resubmitted after revision</Pill>}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 sm:pl-[60px]">
                  <div className="grid w-full max-w-72 grid-cols-3 gap-4 text-xs">
                    <div>
                      <p className="text-ink-500">Allowance</p>
                      <p className="tabular font-medium text-ink-900">{gbp(cost.allowance)}</p>
                    </div>
                    <div>
                      <p className="text-ink-500">Selected</p>
                      <p className="tabular font-medium text-ink-900">{gbp(cost.selected)}</p>
                    </div>
                    <div>
                      <p className="text-ink-500">Difference</p>
                      <CostDelta value={cost.difference} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" icon={<MessageSquare className="size-3.5" />} onClick={() => approvals.open(d, 'comment')} aria-label={`Comment on ${d.id}`}>
                      Comment
                    </Button>
                    <Button size="sm" variant="secondary" icon={<Undo2 className="size-3.5" />} onClick={() => approvals.open(d, 'changes')}>
                      Changes
                    </Button>
                    <Button size="sm" variant="secondary" icon={<XCircle className="size-3.5" />} onClick={() => approvals.open(d, 'reject')}>
                      Reject
                    </Button>
                    <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => approvals.open(d, 'approve')} disabled={!authority.allowed}>
                      Approve
                    </Button>
                  </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Approval matrix" description="Authority by cost difference against allowance" icon={<Scale className="size-4" />} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-ink-50/80 text-xs text-ink-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Cost band</th>
                  <th className="px-3 py-2.5 font-medium">Approver</th>
                  <th className="px-5 py-2.5 font-medium">Rule</th>
                </tr>
              </thead>
              <tbody>
                {APPROVAL_MATRIX.map((row) => (
                  <tr key={row.band} className="border-t border-ink-100">
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink-900">{row.band}</p>
                      <p className="text-xs text-ink-500">{row.range}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Pill tone={row.tier === 'client-director' ? 'violet' : 'brand'}>{AUTHORITY_LABEL[row.tier]}</Pill>
                      {row.tier === 'client-pm' && <p className="mt-1 text-[11px] text-ink-500">Your authority</p>}
                    </td>
                    <td className="px-5 py-3 text-ink-700">{row.rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title={`Escalated to the Client Project Director (${escalated.length})`}
            description="Above your authority. The Director has no login in this prototype: record the Director’s decision when it is received."
            icon={<ArrowUpRight className="size-4" />}
          />
          {escalated.length === 0 ? (
            <EmptyState title="Nothing escalated" description="Decisions more than £5,000 over allowance appear here." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {escalated.map((d) => {
                const cost = decisionCost(data, d);
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-end gap-3 px-5 py-3">
                    <Link to={`/app/decisions/${d.id}`} className="flex min-w-0 flex-1 basis-64 items-center justify-between gap-3 rounded-md hover:text-brand-800">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink-900">
                          <Mono className="text-ink-500">{d.id}</Mono> {d.title}
                        </span>
                        <span className="text-xs text-ink-500">
                          {data.options[d.selectedOptionId]?.name} · {data.projects[d.projectId]?.name} · {data.projects[d.projectId]?.team.clientDirector}
                        </span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-right">
                        <CostDelta value={cost.difference} className="block text-sm" />
                        <span className="text-[11px] text-ink-500">over allowance</span>
                      </span>
                    </Link>
                    <Button size="sm" variant="secondary" icon={<UserCheck className="size-3.5" />} onClick={() => approvals.open(d, 'director')} aria-label={`Record Director’s decision on ${d.id}`}>
                      Record decision
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      {approvals.dialog}
    </>
  );
}
