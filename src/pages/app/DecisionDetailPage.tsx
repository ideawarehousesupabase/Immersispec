import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Box,
  CheckCircle2,
  Lock,
  MessageSquare,
  Pencil,
  ReceiptText,
  RotateCcw,
  Send,
  ShieldAlert,
  Undo2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { useUi } from '../../store/uiStore';
import { useViewerModel } from '../../hooks/useViewerModel';
import { canRoleSeeDecision, decisionCost, isOverdue, lrmForElement, optionCost } from '../../domain/selectors';
import { AUTHORITY_LABEL, checkApprovalAuthority } from '../../domain/approval';
import type { Decision, HistoryAction } from '../../domain/types';
import { Card, CardBody, CardHeader, DefinitionList, PageHeader } from '../../components/ui/Card';
import { Mono, Pill, StatusBadge } from '../../components/ui/Badge';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Callout, EmptyState, toast } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Select, Textarea } from '../../components/ui/Field';
import { CostDelta, LrmPill, OptionSwatch, useApprovalDialog } from '../../components/app/shared';
import { OptionSnapshot } from '../../components/three/OptionSnapshot';
import { cn, formatDate, formatDateTime, gbp } from '../../lib/format';

const ACTION_LABEL: Record<HistoryAction, string> = {
  created: 'Decision created',
  updated: 'Decision updated',
  submitted: 'Submitted for approval',
  resubmitted: 'Resubmitted for approval',
  escalated: 'Escalated',
  approved: 'Approved',
  rejected: 'Rejected',
  'changes-requested': 'Changes requested',
  reopened: 'Re-opened by Revision-Drift Guard',
  retained: 'Approval retained after revision',
  'revision-linked': 'Linked to new model revision',
  comment: 'Comment',
};

const ACTION_TONE: Partial<Record<HistoryAction, string>> = {
  approved: 'bg-st-approved',
  rejected: 'bg-st-rejected',
  escalated: 'bg-st-escalated',
  reopened: 'bg-st-reopened',
  'changes-requested': 'bg-st-pending',
  retained: 'bg-st-approved',
};

const EDITABLE = new Set(['Proposed', 'Rejected', 'Re-opened']);

export default function DecisionDetailPage() {
  const { decisionId = '' } = useParams();
  const data = useApp((s) => s.data);
  const submitDecision = useApp((s) => s.submitDecision);
  const actor = useActor();
  const approvals = useApprovalDialog();
  const [editing, setEditing] = useState(false);
  const decision = data.decisions[decisionId];
  const model = useViewerModel(decision?.projectId ?? '');
  const activeProjectId = useUi((s) => s.activeProjectId);
  const setActiveProject = useUi((s) => s.setActiveProject);

  // Keep the sidebar's project in step with the decision being viewed.
  useEffect(() => {
    if (decision && decision.projectId !== activeProjectId) setActiveProject(decision.projectId);
  }, [decision, activeProjectId, setActiveProject]);

  if (!decision || !canRoleSeeDecision(decision, actor.role)) {
    return (
      <Card className="mx-auto mt-10 max-w-lg">
        <EmptyState
          icon={<ShieldAlert className="size-5" />}
          title={decision ? 'This decision is not shared with your role yet' : 'Decision not found'}
          description={decision ? 'Draft decisions are visible to the design team until they are submitted.' : `There is no decision with the ID ${decisionId}.`}
          action={<ButtonLink to="/app/decisions" variant="secondary">Back to decisions</ButtonLink>}
        />
      </Card>
    );
  }

  const el = data.elements[decision.elementId];
  const room = data.rooms[decision.roomId];
  const project = data.projects[decision.projectId];
  const option = data.options[decision.selectedOptionId];
  const cost = decisionCost(data, decision);
  const revision = data.revisions[decision.revisionId];
  const lrm = lrmForElement(data, el.id);
  const receipts = decision.receiptIds.map((id) => data.receipts[id]).filter(Boolean).reverse();
  const authority = actor.role === 'client' ? checkApprovalAuthority('client', { status: decision.status, authority: decision.authority, costDifference: cost.difference }) : null;
  const overdue = isOverdue(decision);

  const submit = () => {
    try {
      const d = submitDecision(decision.id, actor);
      toast.success(
        `${d.id} ${d.status === 'Escalated' ? 'escalated' : 'submitted'}`,
        d.status === 'Escalated' ? 'Above the £5,000 threshold: routed to the Client Project Director.' : 'Sent to the Client Project Manager for approval.',
      );
    } catch (err) {
      toast.error('Could not submit', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="flex flex-wrap items-center gap-1.5">
            <Link to="/app/decisions" className="hover:text-ink-800">
              Decisions
            </Link>
            <span>/</span>
            <Mono>{decision.id}</Mono>
          </span>
        }
        title={decision.title}
        meta={
          <>
            <StatusBadge status={decision.status} />
            {decision.changesRequested && <Pill tone="warning">Changes requested</Pill>}
            {overdue && <Pill tone="danger">Overdue</Pill>}
            <span className="text-xs text-ink-500">
              {project.name} · {room?.name} · <Mono>{el.id}</Mono> · {revision?.code}
            </span>
          </>
        }
        actions={
          <>
            {actor.role !== 'contractor' && (
              <ButtonLink to={`/app/projects/${project.id}/review?element=${el.id}`} variant="secondary" icon={<Box className="size-4" />}>
                View in 3D
              </ButtonLink>
            )}
            {actor.role === 'designer' && EDITABLE.has(decision.status) && (
              <>
                <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button icon={<Send className="size-4" />} onClick={submit}>
                  {decision.submittedAt ? 'Resubmit for approval' : 'Submit for approval'}
                </Button>
              </>
            )}
            {actor.role === 'client' && decision.status === 'Pending' && (
              <>
                <Button variant="secondary" icon={<Undo2 className="size-4" />} onClick={() => approvals.open(decision, 'changes')}>
                  Request changes
                </Button>
                <Button variant="secondary" icon={<XCircle className="size-4" />} onClick={() => approvals.open(decision, 'reject')}>
                  Reject
                </Button>
                <Button icon={<CheckCircle2 className="size-4" />} onClick={() => approvals.open(decision, 'approve')} disabled={authority?.allowed === false}>
                  Approve
                </Button>
              </>
            )}
            {actor.role === 'client' && decision.status === 'Escalated' && (
              <Button icon={<UserCheck className="size-4" />} onClick={() => approvals.open(decision, 'director')}>
                Record Director’s decision
              </Button>
            )}
            {(actor.role === 'designer' || actor.role === 'client') && (
              <Button variant="ghost" icon={<MessageSquare className="size-4" />} onClick={() => approvals.open(decision, 'comment')}>
                Comment
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-3">
        {decision.status === 'Re-opened' && decision.reopen && (
          <Callout tone="warning" icon={<RotateCcw className="size-4" />} title={`Re-opened by model revision ${data.revisions[decision.reopen.revisionId]?.code}`}>
            The element changed from {data.options[decision.reopen.fromOptionId]?.name} to {data.options[decision.reopen.toOptionId]?.name}. The previous approval and its receipt are
            superseded{actor.role === 'contractor' ? ': do not order until it is re-approved.' : '. Review the option and resubmit for approval.'}
          </Callout>
        )}
        {decision.status === 'Escalated' && (
          <Callout tone="info" icon={<ArrowUpRight className="size-4" />} title="Escalated to the Client Project Director">
            The selected option is {gbp(cost.difference)} over the allowance, above the Client Project Manager limit, so only the Client Project Director (
            {project.team.clientDirector}) can approve it. The Director has no login in this prototype
            {actor.role === 'client' ? ': record the Director’s decision when it is received.' : '; a Client Approver records the Director’s response.'}
          </Callout>
        )}
        {actor.role === 'client' && decision.status === 'Pending' && authority && (
          <Callout tone={authority.allowed ? (cost.difference > 0 ? 'warning' : 'success') : 'danger'} icon={authority.allowed ? <CheckCircle2 className="size-4" /> : <ShieldAlert className="size-4" />}>
            {authority.reason}
          </Callout>
        )}
        {decision.status === 'Approved' && (
          <Callout tone="success" icon={<Lock className="size-4" />}>
            Approved by {decision.approvedBy?.name} ({decision.approvedBy?.title}) on {formatDateTime(decision.approvedAt)}. The decision is locked
            {decision.verifiedRevisionId && decision.verifiedRevisionId !== decision.revisionId ? ` and was verified unchanged in ${data.revisions[decision.verifiedRevisionId]?.code}` : ''}.
          </Callout>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px]">
              {model && <OptionSnapshot model={model} elementId={el.id} optionId={option.id} alt={`${option.name} on ${el.name}`} className="aspect-[56/38] md:aspect-auto md:min-h-[260px]" />}
              <div className="p-5">
                <div className="flex items-center gap-3">
                  <OptionSwatch option={option} />
                  <div className="min-w-0">
                    <p className="text-xs text-ink-500">Selected option {option.code}</p>
                    <p className="font-semibold text-ink-950">{option.name}</p>
                  </div>
                </div>
                <dl className="mt-4 space-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-ink-500">Specification reference</dt>
                    <dd className="font-mono text-ink-900">{option.specRef}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-500">Product</dt>
                    <dd className="text-ink-900">
                      {option.product} · {option.manufacturer}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-500">Finish</dt>
                    <dd className="text-ink-900">{option.finish}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-500">Dimensions</dt>
                    <dd className="text-ink-900">{option.dimensions}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-500">Lead time</dt>
                    <dd className="text-ink-900">{option.leadTimeWeeks} weeks</dd>
                  </div>
                </dl>
              </div>
            </div>
            <div className="border-t border-ink-100 px-5 py-4">
              <p className="text-xs font-medium text-ink-500">Specification</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-700">{option.specification}</p>
              <p className="mt-3 text-xs font-medium text-ink-500">Compliance</p>
              <p className="mt-1 text-sm text-ink-700">{decision.complianceNotes || option.compliance}</p>
              {decision.notes && (
                <>
                  <p className="mt-3 text-xs font-medium text-ink-500">Design notes</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{decision.notes}</p>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Cost and approval authority" />
            <CardBody>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-ink-500">Cost allowance</p>
                  <p className="tabular mt-0.5 text-lg font-semibold text-ink-950">{gbp(cost.allowance)}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-500">Selected cost</p>
                  <p className="tabular mt-0.5 text-lg font-semibold text-ink-950">{gbp(cost.selected)}</p>
                  <p className="text-xs text-ink-500">
                    {el.quantity} {el.unit} × {gbp(option.unitCost)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-500">Difference</p>
                  <p className="mt-0.5 text-lg">
                    <CostDelta value={cost.difference} className="font-semibold" />
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-500">Approval authority</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink-950">{AUTHORITY_LABEL[decision.authority]}</p>
                  <p className="text-xs text-ink-500">{decision.authority === 'client-director' ? 'Above £5,000 over allowance' : 'Up to £5,000 over allowance'}</p>
                </div>
              </div>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="text-xs text-ink-500">
                    <tr className="border-b border-ink-100">
                      <th className="py-2 pr-3 font-medium">Options considered</th>
                      <th className="px-3 py-2 text-right font-medium">Cost</th>
                      <th className="px-3 py-2 text-right font-medium">Difference</th>
                      <th className="py-2 pl-3 text-right font-medium">Lead time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decision.optionIds.map((id) => {
                      const o = data.options[id];
                      const c = optionCost(data, id);
                      const selected = id === decision.selectedOptionId;
                      return (
                        <tr key={id} className={cn('border-b border-ink-50 last:border-0', selected && 'bg-brand-50/50')}>
                          <td className="py-2 pr-3">
                            <span className="flex items-center gap-2">
                              <OptionSwatch option={o} size="sm" />
                              <span className={selected ? 'font-medium text-ink-950' : 'text-ink-700'}>
                                {o.code} · {o.name}
                              </span>
                              {selected && <Pill tone="brand">Selected</Pill>}
                            </span>
                          </td>
                          <td className="tabular px-3 py-2 text-right">{gbp(c)}</td>
                          <td className="px-3 py-2 text-right">
                            <CostDelta value={c - decision.costAllowance} />
                          </td>
                          <td className="py-2 pl-3 text-right text-ink-700">{o.leadTimeWeeks} wks</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="History" description="Every change to this decision, in order" />
            <CardBody>
              <ol>
                {decision.history
                  .slice()
                  .reverse()
                  .map((h, i, all) => (
                    <li key={h.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', ACTION_TONE[h.action] ?? 'bg-ink-300')} aria-hidden />
                        {i < all.length - 1 && <span className="mt-1 w-px flex-1 bg-ink-200" aria-hidden />}
                      </div>
                      <div className="min-w-0 pb-5">
                        <p className="text-sm font-medium text-ink-900">
                          {ACTION_LABEL[h.action]}
                          {h.fromStatus && h.toStatus && h.fromStatus !== h.toStatus && (
                            <span className="ml-2 text-xs font-normal text-ink-500">
                              {h.fromStatus} → {h.toStatus}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-ink-500">
                          {h.actor.name}
                          {h.actor.title ? ` · ${h.actor.title}` : ''} · {formatDateTime(h.at)}
                          {h.revisionId ? ` · ${data.revisions[h.revisionId]?.code}` : ''}
                        </p>
                        {h.note && <p className="mt-1.5 rounded-lg bg-ink-50 px-3 py-2 text-[13px] text-ink-700">{h.note}</p>}
                      </div>
                    </li>
                  ))}
              </ol>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Record" />
            <CardBody>
              <DefinitionList
                columns={1}
                items={[
                  { label: 'Project', value: project.name },
                  { label: 'Room', value: `${room?.name} · ${room?.level}` },
                  {
                    label: 'BIM element',
                    value: (
                      <>
                        <Mono>{el.id}</Mono> · {el.ifcClass}
                        <br />
                        <span className="font-mono text-xs text-ink-500">GUID {el.ifcGuid}</span>
                      </>
                    ),
                  },
                  { label: 'Category · quantity', value: `${el.category} · ${el.quantity} ${el.unit}` },
                  {
                    label: 'Model revision',
                    value: `Recorded against ${revision?.code} (${revision?.label})${decision.verifiedRevisionId && decision.verifiedRevisionId !== decision.revisionId ? `; verified in ${data.revisions[decision.verifiedRevisionId]?.code}` : ''}`,
                  },
                  { label: 'Created', value: `${decision.createdBy.name} · ${formatDateTime(decision.createdAt)}` },
                  { label: 'Submitted', value: decision.submittedAt ? formatDateTime(decision.submittedAt) : 'Not yet submitted' },
                  { label: 'Approval due', value: decision.dueAt ? `${formatDate(decision.dueAt)}${overdue ? ' (overdue)' : ''}` : '—' },
                  { label: 'Approved', value: decision.approvedBy ? `${decision.approvedBy.name} · ${formatDateTime(decision.approvedAt)}` : '—' },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Last responsible moment" />
            <CardBody>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink-900">Decide by {formatDate(lrm.decideBy)}</p>
                  <p className="text-xs text-ink-500">
                    {lrm.activityName} on site {formatDate(lrm.siteDate)} · {lrm.leadTimeWeeks}-week lead time · 14-day buffer
                  </p>
                </div>
                {decision.status !== 'Approved' ? <LrmPill status={lrm.status} days={lrm.daysRemaining} /> : <Pill tone="success">Secured</Pill>}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Receipts" icon={<ReceiptText className="size-4" />} />
            {receipts.length === 0 ? (
              <EmptyState title="No receipt yet" description="A receipt is issued when the decision is approved." />
            ) : (
              <ul className="divide-y divide-ink-100">
                {receipts.map((r) => (
                  <li key={r.id}>
                    <Link to={`/app/receipts/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50/60">
                      <span>
                        <Mono className="text-sm font-medium text-ink-900">{r.id}</Mono>
                        <span className="block text-xs text-ink-500">
                          {r.optionName} · {data.revisions[r.revisionId]?.code} · {formatDate(r.approvedAt)}
                        </span>
                      </span>
                      <Pill tone={r.status === 'Valid' ? 'success' : 'neutral'}>{r.status}</Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {decision.dependsOn.length > 0 && (
            <Card>
              <CardHeader title="Depends on" description="Upstream decisions that affect this one" />
              <ul className="divide-y divide-ink-100">
                {decision.dependsOn.map((id) => {
                  const dep = data.decisions[id];
                  if (!dep) return null;
                  return (
                    <li key={id}>
                      {canRoleSeeDecision(dep, actor.role) ? (
                        <Link to={`/app/decisions/${id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-50/60">
                          <span className="min-w-0 truncate text-sm text-ink-900">
                            <Mono className="text-ink-500">{id}</Mono> {dep.title}
                          </span>
                          <StatusBadge status={dep.status} size="sm" />
                        </Link>
                      ) : (
                        <p className="px-5 py-3 text-sm text-ink-500">
                          <Mono>{id}</Mono> (in preparation)
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {approvals.dialog}
      {editing && <EditDecisionModal decision={decision} onClose={() => setEditing(false)} />}
    </>
  );
}

function EditDecisionModal({ decision, onClose }: { decision: Decision; onClose: () => void }) {
  const data = useApp((s) => s.data);
  const updateDecision = useApp((s) => s.updateDecision);
  const actor = useActor();
  const [optionId, setOptionId] = useState(decision.selectedOptionId);
  const [notes, setNotes] = useState(decision.notes ?? '');
  const [compliance, setCompliance] = useState(decision.complianceNotes ?? '');
  const [error, setError] = useState('');
  const diff = optionCost(data, optionId) - decision.costAllowance;

  const save = () => {
    try {
      updateDecision(decision.id, { optionId, notes, complianceNotes: compliance }, actor);
      toast.success(`${decision.id} updated`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The decision could not be updated.');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${decision.id}`}
      description={decision.title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save changes</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Callout tone="danger">{error}</Callout>}
        <Select label="Selected option" value={optionId} onChange={(e) => setOptionId(e.target.value)} hint={<>Difference against allowance: <CostDelta value={diff} /></>}>
          {decision.optionIds.map((id) => (
            <option key={id} value={id}>
              {data.options[id].code} · {data.options[id].name} ({gbp(optionCost(data, id))})
            </option>
          ))}
        </Select>
        <Textarea label="Design notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        <Textarea label="Compliance notes" value={compliance} onChange={(e) => setCompliance(e.target.value)} rows={2} />
      </div>
    </Modal>
  );
}
