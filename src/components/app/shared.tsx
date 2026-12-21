// Small app-level building blocks shared by several pages.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  FilePlus2,
  GitBranch,
  MessageSquare,
  PackageCheck,
  RotateCcw,
  Send,
  ShieldAlert,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useUi } from '../../store/uiStore';
import { useActor } from '../../hooks/useActor';
import { decisionCost } from '../../domain/selectors';
import { AUTHORITY_LABEL, CLIENT_PM_LIMIT, checkApprovalAuthority, requiresApprovalComment } from '../../domain/approval';
import type { ActivityEvent, ActivityType, Decision, DesignOption } from '../../domain/types';
import { cn, gbp, relativeTime, signedGbp } from '../../lib/format';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { Callout, toast } from '../ui/Feedback';
import { LRM_STYLE, Pill } from '../ui/Badge';
import type { LrmStatus } from '../../domain/lrm';

export function CostDelta({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('tabular font-medium', value > 0 ? 'text-[#a84300]' : value < 0 ? 'text-[#0b5f37]' : 'text-ink-600', className)}>
      {value === 0 ? '£0' : signedGbp(value)}
    </span>
  );
}

export function OptionSwatch({ option, size = 'md', className }: { option: DesignOption; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = size === 'sm' ? 'size-5 rounded' : size === 'lg' ? 'size-12 rounded-lg' : 'size-8 rounded-md';
  const accent = option.visual.accent;
  return (
    <span
      className={cn('relative inline-block shrink-0 overflow-hidden ring-1 ring-inset ring-ink-900/10', s, className)}
      style={{ background: option.visual.color }}
      aria-hidden
    >
      {accent && <span className="absolute bottom-0 right-0 h-1/3 w-1/3 rounded-tl-sm" style={{ background: accent }} />}
    </span>
  );
}

export function LrmPill({ status, days }: { status: LrmStatus; days?: number }) {
  const Icon = status === 'On track' ? CheckCircle2 : status === 'Approaching' ? CircleDot : AlertTriangle;
  return (
    <Pill tone={LRM_STYLE[status].tone} icon={<Icon className="size-3" aria-hidden />}>
      {status}
      {days !== undefined && <span className="tabular opacity-80">· {days < 0 ? `${Math.abs(days)}d late` : `${days}d`}</span>}
    </Pill>
  );
}

/** Project scope for list pages: follows the sidebar's active project unless "All projects" is chosen. */
export function useProjectScope() {
  const activeProjectId = useUi((s) => s.activeProjectId);
  const setActiveProject = useUi((s) => s.setActiveProject);
  const [all, setAll] = useState(false);
  const value = all ? 'all' : activeProjectId;
  const setScope = (v: string) => {
    setAll(v === 'all');
    if (v !== 'all') setActiveProject(v);
  };
  return { scope: all ? undefined : activeProjectId, value, setScope };
}

export function ProjectScopeSelect({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const projects = useApp((s) => s.data.projects);
  const setActiveProject = useUi((s) => s.setActiveProject);
  return (
    <select
      aria-label="Project"
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
        if (e.target.value !== 'all') setActiveProject(e.target.value);
      }}
      className={cn(
        'h-9 rounded-lg border border-ink-200 bg-white pl-3 pr-8 text-sm text-ink-800 shadow-card hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30',
        className,
      )}
    >
      {Object.values(projects).map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
      <option value="all">All projects</option>
    </select>
  );
}

const EVENT_ICON: Record<ActivityType, ReactNode> = {
  created: <FilePlus2 className="size-3.5" />,
  submitted: <Send className="size-3.5" />,
  approved: <CheckCircle2 className="size-3.5" />,
  rejected: <XCircle className="size-3.5" />,
  'changes-requested': <Undo2 className="size-3.5" />,
  escalated: <ArrowUpRight className="size-3.5" />,
  revision: <GitBranch className="size-3.5" />,
  reopened: <RotateCcw className="size-3.5" />,
  procurement: <PackageCheck className="size-3.5" />,
  comment: <MessageSquare className="size-3.5" />,
};

const EVENT_TONE: Partial<Record<ActivityType, string>> = {
  approved: 'bg-[#e6f5ed] text-[#0b5f37]',
  rejected: 'bg-[#fbe8ef] text-[#951c44]',
  escalated: 'bg-[#efebfd] text-[#4a2fb8]',
  reopened: 'bg-[#fff0e4] text-[#a84300]',
  revision: 'bg-ink-900 text-white',
  'changes-requested': 'bg-[#fdf4dc] text-[#7a5000]',
};

export function EventList({ events, compact = false, unreadFor }: { events: ActivityEvent[]; compact?: boolean; unreadFor?: string }) {
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const unread = unreadFor ? !e.readBy.includes(unreadFor) && !e.readBy.includes('*') : false;
        const body = (
          <div className="flex gap-3">
            <div className="relative flex flex-col items-center">
              <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', EVENT_TONE[e.type] ?? 'bg-ink-100 text-ink-600')}>
                {EVENT_ICON[e.type]}
              </span>
              {i < events.length - 1 && <span className="mt-1 w-px flex-1 bg-ink-200" aria-hidden />}
            </div>
            <div className={cn('min-w-0 flex-1', compact ? 'pb-4' : 'pb-5')}>
              <p className={cn('text-[13px] text-ink-900', unread && 'font-semibold')}>
                {e.title}
                {unread && <span className="ml-2 inline-block size-1.5 rounded-full bg-brand-600 align-middle" aria-label="Unread" />}
              </p>
              {!compact && <p className="mt-0.5 text-[13px] text-ink-600">{e.detail}</p>}
              <p className="mt-0.5 text-xs text-ink-500">
                {e.actor} · {relativeTime(e.at)}
              </p>
            </div>
          </div>
        );
        return (
          <li key={e.id}>
            {e.decisionId ? (
              <Link to={`/app/decisions/${e.decisionId}`} className="block rounded-lg hover:bg-ink-50/70">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ol>
  );
}

// ------------------------------------------------------------------------------------------------
// Approval actions (Client Approver) with authority checks and required comments.

type ApprovalMode = 'approve' | 'reject' | 'changes' | 'comment' | 'director';
type DirectorOutcome = 'approve' | 'reject';

const MODE_COPY: Record<ApprovalMode, { title: string; button: string; label: string; required: boolean; placeholder: string }> = {
  approve: { title: 'Approve decision', button: 'Approve and issue receipt', label: 'Approval note', required: false, placeholder: 'Optional note recorded with the approval.' },
  reject: { title: 'Reject decision', button: 'Reject decision', label: 'Reason for rejection', required: true, placeholder: 'Explain why this option cannot be approved.' },
  changes: { title: 'Request changes', button: 'Send back to designer', label: 'What needs to change?', required: true, placeholder: 'Describe the change you need before approval.' },
  comment: { title: 'Add a comment', button: 'Add comment', label: 'Comment', required: true, placeholder: 'Your comment is added to the decision history.' },
  director: { title: 'Record the Client Project Director’s decision', button: 'Record approval', label: 'Director’s cost note', required: true, placeholder: 'How the Director justified the additional cost, for example board approval or a funded change.' },
};

export function useApprovalDialog() {
  const actor = useActor();
  const data = useApp((s) => s.data);
  const store = useApp((s) => s);
  const [state, setState] = useState<{ decision: Decision; mode: ApprovalMode } | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<DirectorOutcome>('approve');

  const open = (decision: Decision, mode: ApprovalMode) => {
    setState({ decision, mode });
    setText('');
    setError('');
    setOutcome('approve');
  };
  const close = () => setState(null);

  const decision = state ? data.decisions[state.decision.id] ?? state.decision : null;
  const cost = decision ? decisionCost(data, decision) : null;
  const needsNote = !!cost && state?.mode === 'approve' && requiresApprovalComment(cost.difference);
  const baseCopy = state ? MODE_COPY[state.mode] : null;
  const copy =
    baseCopy && state?.mode === 'director' && outcome === 'reject'
      ? { ...baseCopy, button: 'Record rejection', label: 'Director’s reason', placeholder: 'Why the Director rejected this option.' }
      : baseCopy;
  const director = decision ? data.projects[decision.projectId]?.team.clientDirector : undefined;

  const submit = () => {
    if (!state || !decision || !copy) return;
    const note = text.trim();
    if ((copy.required || needsNote) && !note) {
      setError(needsNote ? 'A cost note is required when approving above the allowance.' : 'This field is required.');
      return;
    }
    try {
      switch (state.mode) {
        case 'approve': {
          const receipt = store.approveDecision(decision.id, actor, note || undefined);
          toast.success(`${decision.id} approved`, `Receipt ${receipt.id} issued.`);
          break;
        }
        case 'reject':
          store.rejectDecision(decision.id, actor, note);
          toast.info(`${decision.id} rejected`, 'The designer has been notified.');
          break;
        case 'changes':
          store.requestChanges(decision.id, actor, note);
          toast.info('Changes requested', `${decision.id} returned to the designer.`);
          break;
        case 'comment':
          store.addComment(decision.id, actor, note);
          toast.success('Comment added');
          break;
        case 'director': {
          const receipt = store.recordDirectorDecision(decision.id, outcome, note, actor);
          if (receipt) toast.success(`${decision.id} approved by ${director}`, `Receipt ${receipt.id} issued in the Director’s name.`);
          else toast.info(`${decision.id} rejected by ${director}`, 'The designer has been notified.');
          break;
        }
      }
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The action could not be completed.');
    }
  };

  const authority =
    decision && cost && actor.role === 'client'
      ? checkApprovalAuthority('client', { status: decision.status, authority: decision.authority, costDifference: cost.difference })
      : null;

  const dialog = (
    <Modal
      open={!!state}
      onClose={close}
      title={copy?.title ?? ''}
      description={decision ? `${decision.id} · ${decision.title}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button variant={state?.mode === 'reject' || (state?.mode === 'director' && outcome === 'reject') ? 'danger' : 'primary'} onClick={submit} disabled={state?.mode === 'approve' && authority?.allowed === false}>
            {copy?.button}
          </Button>
        </>
      }
    >
      {decision && cost && state && (
        <div className="space-y-4">
          {state.mode === 'director' && (
            <>
              <Callout tone="info" icon={<ArrowUpRight className="size-4" />} title="Simulated Director response">
                {director} (Client Project Director) has no login in this prototype. Record the Director’s decision here: it is saved in the Director’s name and
                authority, with a note that you recorded it.
              </Callout>
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-ink-800">Director’s decision</legend>
                <div className="flex gap-2">
                  {(['approve', 'reject'] as const).map((o) => (
                    <label
                      key={o}
                      className={cn(
                        'flex flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                        outcome === o ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-ink-200 hover:bg-ink-50',
                      )}
                    >
                      <input
                        type="radio"
                        name="director-outcome"
                        value={o}
                        checked={outcome === o}
                        onChange={() => {
                          setOutcome(o);
                          setError('');
                        }}
                        className="accent-brand-700"
                      />
                      {o === 'approve' ? 'Approve' : 'Reject'}
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          {(state.mode === 'approve' || state.mode === 'director') && (
            <div className="grid grid-cols-3 gap-3 rounded-lg bg-ink-50 p-3 text-sm">
              <div>
                <p className="text-xs text-ink-500">Allowance</p>
                <p className="tabular font-medium text-ink-900">{gbp(cost.allowance)}</p>
              </div>
              <div>
                <p className="text-xs text-ink-500">Selected</p>
                <p className="tabular font-medium text-ink-900">{gbp(cost.selected)}</p>
              </div>
              <div>
                <p className="text-xs text-ink-500">Difference</p>
                <CostDelta value={cost.difference} />
              </div>
            </div>
          )}
          {state.mode === 'approve' && authority && !authority.allowed && (
            <Callout tone="danger" icon={<ShieldAlert className="size-4" />} title="Outside your approval authority">
              {authority.reason}
            </Callout>
          )}
          {state.mode === 'approve' && needsNote && authority?.allowed !== false && (
            <Callout tone="warning" icon={<AlertTriangle className="size-4" />}>
              This option is {gbp(cost.difference)} over the allowance. As {AUTHORITY_LABEL['client-pm']} you can approve up to {gbp(CLIENT_PM_LIMIT)} over; a cost
              note is required.
            </Callout>
          )}
          <Textarea
            label={needsNote ? 'Cost note' : copy?.label}
            required={copy?.required || needsNote}
            placeholder={needsNote ? 'Explain how the additional cost is covered (for example contingency or a saving elsewhere).' : copy?.placeholder}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            error={error || undefined}
            rows={4}
          />
        </div>
      )}
    </Modal>
  );

  return { open, dialog };
}
