import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, GitBranch, GitCompareArrows, Loader2, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { decisionForElement } from '../../domain/selectors';
import { compareRevisionStates } from '../../domain/drift';
import type { DriftSummary, ModelRevision } from '../../domain/types';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
import { Mono, Pill, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Callout, toast } from '../../components/ui/Feedback';
import { OptionSwatch } from '../../components/app/shared';
import { cn, formatDateTime, plural } from '../../lib/format';
import NotFoundPage from '../NotFoundPage';

const IN_APPROVAL = new Set(['Approved', 'Pending', 'Escalated']);
const STAGES = ['Reading element states from the incoming model', 'Matching elements by stable ID and comparing parameters', 'Checking decisions on changed elements', 'Updating the register, receipts and readiness'];

type Outcome = 'reopen' | 'retain' | 'relink' | 'none';

const OUTCOME: Record<Outcome, { label: string; done: string; tone: 'orange' | 'success' | 'neutral' | 'info' }> = {
  reopen: { label: 'Re-opens: needs re-approval', done: 'Approval re-opened', tone: 'orange' },
  retain: { label: 'Approval retained', done: 'Approval retained', tone: 'success' },
  relink: { label: 'Moved to new revision', done: 'Moved to new revision', tone: 'info' },
  none: { label: 'No change', done: 'No change', tone: 'neutral' },
};

/** Keyed by project so a run in progress or a result never carries over to another project. */
export default function RevisionsPageRoute() {
  const { projectId = '' } = useParams();
  return <RevisionsPage key={projectId} projectId={projectId} />;
}

function RevisionsPage({ projectId }: { projectId: string }) {
  const data = useApp((s) => s.data);
  const simulateRevision = useApp((s) => s.simulateRevision);
  const actor = useActor();
  const [stage, setStage] = useState(-1);
  const [result, setResult] = useState<DriftSummary | null>(null);
  const timers = useRef<number[]>([]);
  const project = data.projects[projectId];

  // Leaving the page cancels a run that has not been applied yet.
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const revisions = useMemo(
    () =>
      Object.values(data.revisions)
        .filter((r) => r.projectId === projectId)
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    [data.revisions, projectId],
  );

  if (!project) return <NotFoundPage inApp />;
  const current = data.revisions[project.currentRevisionId];
  const incoming = project.incomingRevisionId ? data.revisions[project.incomingRevisionId] : undefined;
  const running = stage >= 0 && stage < STAGES.length;

  const run = () => {
    if (!incoming) return;
    setResult(null);
    setStage(0);
    timers.current = STAGES.map((_, i) => window.setTimeout(() => setStage(i + 1), 550 * (i + 1)));
    timers.current.push(window.setTimeout(() => {
      try {
        const summary = simulateRevision(project.id, actor);
        setResult(summary);
        toast.warning(
          `${incoming.code} processed`,
          `${plural(summary.reopenedDecisionIds.length, 'decision')} re-opened, ${plural(summary.retainedDecisionIds.length, 'approval')} retained.`,
        );
      } catch (err) {
        toast.error('Could not process the revision', err instanceof Error ? err.message : undefined);
      }
      setStage(-1);
    }, 550 * STAGES.length + 250));
  };

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to={`/app/projects/${project.id}`} className="hover:text-ink-800">
            {project.name}
          </Link>
        }
        title="Model revisions"
        description="The Revision-Drift Guard compares each new model revision with the previous one, element by element. Decisions on changed elements are re-opened for approval; approvals on unchanged elements are kept."
        meta={<span className="text-xs text-ink-500">Current: {current?.code} · {current?.label}</span>}
      />

      {incoming && (
        <Card className="mb-6 overflow-hidden border-brand-200">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-100 bg-brand-50/50 px-5 py-4">
            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">
                <GitBranch className="size-4.5" />
              </span>
              <div>
                <p className="text-[15px] font-semibold text-ink-950">
                  Incoming: {incoming.code} · {incoming.label}
                </p>
                <p className="mt-0.5 text-[13px] text-ink-600">{incoming.notes}</p>
                <p className="mt-1 text-xs text-ink-500">
                  {incoming.source} · issued by {incoming.issuedBy} · {formatDateTime(incoming.issuedAt)}
                </p>
              </div>
            </div>
            {actor.role === 'designer' ? (
              <Button icon={<ShieldCheck className="size-4" />} onClick={run} loading={running}>
                Run Revision-Drift Guard
              </Button>
            ) : (
              <Pill tone="neutral">Processed by the design team</Pill>
            )}
          </div>
          {running ? (
            <ol className="space-y-2.5 px-5 py-5" aria-live="polite">
              {STAGES.map((s, i) => (
                <li key={s} className={cn('flex items-center gap-2.5 text-sm', i < stage ? 'text-ink-900' : i === stage ? 'text-ink-900' : 'text-ink-400')}>
                  {i < stage ? <Check className="size-4 text-brand-700" /> : i === stage ? <Loader2 className="size-4 animate-spin text-brand-700" /> : <span className="size-4 rounded-full border border-ink-300" />}
                  {s}
                </li>
              ))}
            </ol>
          ) : (
            current && <ComparisonTable from={current} to={incoming} />
          )}
        </Card>
      )}

      {result && (
        <Card className="mb-6">
          <CardHeader title="Drift check complete" description={`${data.revisions[result.fromRevisionId]?.code} → ${data.revisions[result.toRevisionId]?.code}`} icon={<CheckCircle2 className="size-4" />} />
          <CardBody>
            <DriftResultView summary={result} />
          </CardBody>
        </Card>
      )}

      <h2 className="mb-3 text-base font-semibold text-ink-950">Revision history</h2>
      <ol className="space-y-4">
        {revisions
          .filter((r) => r.status !== 'Incoming')
          .map((r) => (
            <li key={r.id}>
              <RevisionCard revision={r} />
            </li>
          ))}
      </ol>
    </>
  );
}

/**
 * Element-by-element comparison of two revisions. Before processing it previews what the guard will do;
 * for a processed revision (summary given) it shows what the guard did and each decision's re-approval status.
 */
function ComparisonTable({ from, to, summary }: { from: ModelRevision; to: ModelRevision; summary?: DriftSummary }) {
  const data = useApp((s) => s.data);
  const role = useActor().role;
  const cmp = summary ?? compareRevisionStates(from.elementStates, to.elementStates);
  const rows = [...cmp.changed, ...cmp.unchanged]
    .filter((id) => from.elementStates[id] && to.elementStates[id])
    .map((id) => {
      const element = data.elements[id];
      const decision = decisionForElement(data, id);
      const changed = cmp.changed.includes(id);
      const outcome: Outcome = summary
        ? decision && summary.reopenedDecisionIds.includes(decision.id)
          ? 'reopen'
          : decision && summary.retainedDecisionIds.includes(decision.id)
            ? 'retain'
            : changed && decision
              ? 'relink'
              : 'none'
        : changed
          ? decision && IN_APPROVAL.has(decision.status)
            ? 'reopen'
            : decision
              ? 'relink'
              : 'none'
          : decision?.status === 'Approved'
            ? 'retain'
            : 'none';
      return { id, element, decision, changed, outcome, before: from.elementStates[id], after: to.elementStates[id] };
    });
  rows.sort((a, b) => Number(b.changed) - Number(a.changed) || Number(b.outcome === 'retain') - Number(a.outcome === 'retain') || a.id.localeCompare(b.id));
  const reopen = rows.filter((r) => r.outcome === 'reopen').length;
  const retain = rows.filter((r) => r.outcome === 'retain').length;

  return (
    <>
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-b border-ink-100 px-5 py-3 text-[13px]">
        <span className="inline-flex items-center gap-1.5 text-ink-700">
          <GitCompareArrows className="size-4 text-ink-400" /> {plural(rows.length, 'element')} compared
        </span>
        <span className="text-ink-700">
          <strong className="text-ink-950">{cmp.changed.length}</strong> changed
        </span>
        <span className="text-ink-700">
          <strong className="text-[#a84300]">{reopen}</strong> {reopen === 1 ? 'decision' : 'decisions'} {summary ? 're-opened' : 'will re-open'}
        </span>
        <span className="text-ink-700">
          <strong className="text-[#0b5f37]">{retain}</strong> approvals retained
        </span>
      </div>
      <div className="max-h-[440px] overflow-auto scrollbar-thin">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="sticky top-0 bg-white text-xs text-ink-500 shadow-[0_1px_0_var(--color-ink-100)]">
            <tr>
              <th className="px-5 py-2.5 font-medium">Element</th>
              <th className="px-3 py-2.5 font-medium">{from.code}</th>
              <th className="px-3 py-2.5 font-medium">{to.code}</th>
              <th className="px-3 py-2.5 font-medium">{summary ? 'Decision · re-approval status' : 'Decision'}</th>
              <th className="px-5 py-2.5 font-medium">{summary ? 'Drift Guard outcome' : 'Outcome'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const a = data.options[r.before.optionId];
              const b = data.options[r.after.optionId];
              const sameOption = r.before.optionId === r.after.optionId;
              return (
                <tr key={r.id} className={cn('border-t border-ink-100', r.changed && 'bg-[#fff8f1]')}>
                  <td className="px-5 py-2.5">
                    <Mono className="text-xs text-ink-500">{r.id}</Mono>
                    <p className="font-medium text-ink-900">{r.element.name}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2 text-ink-700">
                      <OptionSwatch option={a} size="sm" /> {a.name}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={cn('flex items-center gap-2', r.changed ? 'font-medium text-ink-950' : 'text-ink-700')}>
                      <OptionSwatch option={b} size="sm" /> {b.name}
                    </span>
                    {r.changed && sameOption && <p className="text-[11px] text-[#a84300]">Geometry or type parameters changed</p>}
                  </td>
                  <td className="px-3 py-2.5">
                    {r.decision && (role !== 'contractor' || ['Approved', 'Re-opened'].includes(r.decision.status)) ? (
                      <Link to={`/app/decisions/${r.decision.id}`} className="inline-flex items-center gap-2 hover:underline">
                        <Mono className="text-xs">{r.decision.id}</Mono>
                        <StatusBadge status={r.decision.status} size="sm" />
                      </Link>
                    ) : (
                      <span className="text-xs text-ink-400">—</span>
                    )}
                  </td>
                  <td className="px-5 py-2.5">
                    <Pill tone={OUTCOME[r.outcome].tone} icon={r.outcome === 'reopen' ? <RotateCcw className="size-3" /> : r.outcome === 'retain' ? <Lock className="size-3" /> : undefined}>
                      {summary ? OUTCOME[r.outcome].done : OUTCOME[r.outcome].label}
                    </Pill>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DriftResultView({ summary }: { summary: DriftSummary }) {
  const data = useApp((s) => s.data);
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#a84300]">
          <RotateCcw className="size-4" /> Re-opened ({summary.reopenedDecisionIds.length})
        </p>
        {summary.reopenedDecisionIds.length === 0 ? (
          <p className="text-sm text-ink-500">No approvals were affected.</p>
        ) : (
          <ul className="space-y-2">
            {summary.reopenedDecisionIds.map((id) => {
              const d = data.decisions[id];
              return (
                <li key={id}>
                  <Link to={`/app/decisions/${id}`} className="block rounded-lg border border-[#f7c09a]/70 bg-[#fff8f1] px-3 py-2 hover:bg-[#fff0e4]">
                    <p className="text-sm font-medium text-ink-900">
                      <Mono className="text-ink-500">{d.elementId}</Mono> {d.title}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-600">
                      {d.reopen && (
                        <span className="inline-flex items-center gap-1.5">
                          {data.options[d.reopen.fromOptionId]?.name} <ArrowRight className="size-3" /> {data.options[d.reopen.toOptionId]?.name}
                        </span>
                      )}
                      <StatusBadge status={d.status} size="sm" />
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#0b5f37]">
          <Lock className="size-4" /> Approvals retained ({summary.retainedDecisionIds.length})
        </p>
        {summary.retainedDecisionIds.length === 0 ? (
          <p className="text-sm text-ink-500">No approved decisions on unchanged elements.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {summary.retainedDecisionIds.map((id) => {
              const d = data.decisions[id];
              return (
                <li key={id}>
                  <Link to={`/app/decisions/${id}`} className="inline-flex items-center gap-1.5 rounded-md bg-[#e6f5ed] px-2 py-1 text-xs text-[#0b5f37] hover:bg-[#d4eedf]">
                    <Mono>{d.elementId}</Mono> {d.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {summary.reopenedDecisionIds.length > 0 && (
          <Callout tone="neutral" className="mt-4">
            Re-opened decisions are back with the design team, their receipts are superseded and they are excluded from procurement until re-approved.
          </Callout>
        )}
      </div>
    </div>
  );
}

function RevisionCard({ revision }: { revision: ModelRevision }) {
  const data = useApp((s) => s.data);
  const [open, setOpen] = useState(revision.status === 'Current');
  const drift = revision.drift;
  return (
    <Card>
      <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-semibold', revision.status === 'Current' ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-600')}>
          {revision.code.replace('Rev ', '')}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink-950">
            {revision.code} · {revision.label}
          </span>
          <span className="text-xs text-ink-500">
            {formatDateTime(revision.issuedAt)} · {revision.issuedBy} · {revision.source}
          </span>
        </span>
        {drift && (
          <span className="flex flex-wrap gap-1.5">
            <Pill tone="neutral">{plural(drift.changed.length, 'change')}</Pill>
            {drift.reopenedDecisionIds.length > 0 && <Pill tone="orange">{drift.reopenedDecisionIds.length} re-opened</Pill>}
            {drift.retainedDecisionIds.length > 0 && <Pill tone="success">{drift.retainedDecisionIds.length} retained</Pill>}
          </span>
        )}
        <Pill tone={revision.status === 'Current' ? 'dark' : 'neutral'}>{revision.status}</Pill>
      </button>
      {open && (
        <div className="border-t border-ink-100 px-5 py-4">
          <p className="text-sm text-ink-700">{revision.notes}</p>
          {drift ? (
            <>
              <p className="mt-3 text-xs text-ink-500">
                Compared with {data.revisions[drift.fromRevisionId]?.code} (previous revision): {drift.changed.length} changed, {drift.unchanged.length} unchanged. Processed{' '}
                {formatDateTime(drift.processedAt)}.
              </p>
              {data.revisions[drift.fromRevisionId] && (
                <div className="-mx-5 mt-4 border-t border-ink-100">
                  <ComparisonTable from={data.revisions[drift.fromRevisionId]} to={revision} summary={drift} />
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-ink-500">First revision recorded for this project.</p>
          )}
        </div>
      )}
    </Card>
  );
}
