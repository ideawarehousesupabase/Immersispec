import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Fingerprint, Printer, ReceiptText, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useViewerModel } from '../../hooks/useViewerModel';
import { useUi } from '../../store/uiStore';
import { verifyReceipt } from '../../domain/receipt';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
import { Mono, Pill, StatusBadge } from '../../components/ui/Badge';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Callout, EmptyState } from '../../components/ui/Feedback';
import { CostDelta } from '../../components/app/shared';
import { OptionSnapshot } from '../../components/three/OptionSnapshot';
import { cn, formatDateTime, gbp } from '../../lib/format';

type Check = 'idle' | 'checking' | 'match' | 'mismatch';

export default function ReceiptDetailPage() {
  const { receiptId = '' } = useParams();
  const data = useApp((s) => s.data);
  const receipt = data.receipts[receiptId];
  const model = useViewerModel(receipt?.projectId ?? '');
  const [check, setCheck] = useState<Check>('idle');
  const activeProjectId = useUi((s) => s.activeProjectId);
  const setActiveProject = useUi((s) => s.setActiveProject);

  // Keep the sidebar's project in step with the receipt being viewed.
  useEffect(() => {
    if (receipt && receipt.projectId !== activeProjectId) setActiveProject(receipt.projectId);
  }, [receipt, activeProjectId, setActiveProject]);

  if (!receipt) {
    return (
      <Card className="mx-auto mt-10 max-w-lg">
        <EmptyState
          icon={<ReceiptText className="size-5" />}
          title="Receipt not found"
          description={`There is no receipt with the reference ${receiptId}.`}
          action={<ButtonLink to="/app/receipts" variant="secondary">All receipts</ButtonLink>}
        />
      </Card>
    );
  }

  const project = data.projects[receipt.projectId];
  const room = data.rooms[receipt.roomId];
  const element = data.elements[receipt.elementId];
  const revision = data.revisions[receipt.revisionId];
  const decision = data.decisions[receipt.decisionId];

  const runCheck = () => {
    setCheck('checking');
    window.setTimeout(() => setCheck(verifyReceipt(receipt) ? 'match' : 'mismatch'), 650);
  };

  const fields: [string, ReactNode][] = [
    ['Project', `${project.name} (${project.code})`],
    ['Room', room?.name],
    ['BIM element', <><Mono>{receipt.elementId}</Mono> · {element?.name}</>],
    ['IFC GUID', <Mono>{element?.ifcGuid}</Mono>],
    ['Approved option', `${receipt.optionName}`],
    ['Product', `${receipt.product} · ${receipt.manufacturer}`],
    ['Specification reference', <Mono>{receipt.specRef}</Mono>],
    ['Quantity', `${receipt.quantity} ${receipt.unit}`],
    ['Cost allowance', gbp(receipt.costAllowance)],
    ['Approved cost', gbp(receipt.approvedCost)],
    ['Difference', <CostDelta value={receipt.costDifference} />],
    ['Approver', `${receipt.approverName}, ${receipt.approverAuthority}`],
    ['Approved at', formatDateTime(receipt.approvedAt)],
    ['Model revision', `${revision?.code} · ${revision?.label}`],
    [
      'Decision status',
      decision ? (
        <span className="inline-flex flex-wrap items-center gap-2">
          <StatusBadge status="Approved" size="sm" />
          {receipt.status === 'Superseded' && <span className="text-xs text-ink-500">Receipt superseded · decision now {decision.status}</span>}
        </span>
      ) : (
        '—'
      ),
    ],
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to="/app/receipts" className="hover:text-ink-800">
            Receipts
          </Link>
        }
        title={`Receipt ${receipt.id}`}
        meta={
          <>
            <Pill tone={receipt.status === 'Valid' ? 'success' : 'neutral'}>{receipt.status}</Pill>
            <span className="text-xs text-ink-500">
              for decision{' '}
              <Link to={`/app/decisions/${receipt.decisionId}`} className="font-mono text-ink-700 underline-offset-2 hover:underline">
                {receipt.decisionId}
              </Link>
            </span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()} className="print:hidden">
              Print
            </Button>
            <Button icon={<ShieldCheck className="size-4" />} onClick={runCheck} loading={check === 'checking'} className="print:hidden">
              Verify receipt
            </Button>
          </>
        }
      />

      {receipt.status === 'Superseded' && (
        <Callout tone="warning" icon={<AlertTriangle className="size-4" />} title="This receipt is superseded" className="mb-6">
          {receipt.supersededReason} {receipt.supersededAt && `(${formatDateTime(receipt.supersededAt)})`}
          {decision && (
            <>
              {' '}
              The decision is now <strong>{decision.status}</strong>.
            </>
          )}
        </Callout>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-ink-100 bg-ink-950 px-6 py-4 text-white">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-brand-300">ImmersiSpec Twin · Decision receipt</p>
              <p className="mt-1 font-mono text-lg">{receipt.id}</p>
            </div>
            <ReceiptText className="size-7 text-white/50" />
          </div>
          {model && (
            <div className="border-b border-ink-100">
              <OptionSnapshot model={model} elementId={receipt.elementId} optionId={receipt.optionId} alt={`Approved option ${receipt.optionName}`} className="aspect-[56/26]" />
              <p className="bg-ink-50 px-6 py-2 text-[11px] text-ink-500">Visual snapshot of the approved option rendered from the demonstration model.</p>
            </div>
          )}
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 px-6 py-5 sm:grid-cols-2">
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-ink-500">{label}</dt>
                <dd className="mt-0.5 text-sm text-ink-900">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t border-ink-100 px-6 py-5">
            <p className="text-xs text-ink-500">Specification</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-700">{receipt.specification}</p>
          </div>
          <div className="border-t border-dashed border-ink-200 bg-ink-50/70 px-6 py-4">
            <p className="flex items-center gap-1.5 text-xs text-ink-500">
              <Fingerprint className="size-3.5" /> Prototype fingerprint (simulated)
            </p>
            <p className="mt-1 break-all font-mono text-sm text-ink-900">{receipt.fingerprint}</p>
          </div>
        </Card>

        <div className="space-y-6 print:hidden">
          <Card>
            <CardHeader title="Verification" description="Simulated check for this prototype" />
            <CardBody>
              <div
                className={cn(
                  'flex items-start gap-3 rounded-lg p-4',
                  check === 'match' && 'bg-[#f0faf4] text-[#0b5f37]',
                  check === 'mismatch' && 'bg-[#fdf3f6] text-[#8e1b3d]',
                  (check === 'idle' || check === 'checking') && 'bg-ink-50 text-ink-700',
                )}
                aria-live="polite"
              >
                {check === 'match' ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                ) : check === 'mismatch' ? (
                  <XCircle className="mt-0.5 size-5 shrink-0" />
                ) : (
                  <ShieldCheck className="mt-0.5 size-5 shrink-0 text-ink-400" />
                )}
                <div className="text-sm">
                  {check === 'idle' && <p>Select Verify receipt to recompute the fingerprint from the recorded evidence.</p>}
                  {check === 'checking' && <p>Recomputing fingerprint…</p>}
                  {check === 'match' && (
                    <>
                      <p className="font-semibold">Evidence matches the fingerprint</p>
                      <p className="mt-0.5 text-[13px]">
                        The recorded fields have not been altered since the receipt was issued.
                        {receipt.status === 'Superseded' ? ' The receipt is authentic but superseded.' : ''}
                      </p>
                    </>
                  )}
                  {check === 'mismatch' && (
                    <>
                      <p className="font-semibold">Evidence does not match</p>
                      <p className="mt-0.5 text-[13px]">The stored fields differ from those the fingerprint was computed from.</p>
                    </>
                  )}
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-ink-500">
                The fingerprint is a non-cryptographic hash of the receipt fields, used to demonstrate tamper evidence. It is not a digital signature and is not a
                legal or cryptographic proof.
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Linked records" />
            <ul className="divide-y divide-ink-100 text-sm">
              <li>
                <Link to={`/app/decisions/${receipt.decisionId}`} className="flex justify-between px-5 py-3 hover:bg-ink-50/60">
                  <span className="text-ink-600">Decision</span> <Mono className="text-ink-900">{receipt.decisionId}</Mono>
                </Link>
              </li>
              <li>
                <Link to={`/app/projects/${receipt.projectId}/revisions`} className="flex justify-between px-5 py-3 hover:bg-ink-50/60">
                  <span className="text-ink-600">Model revision</span> <span className="text-ink-900">{revision?.code}</span>
                </Link>
              </li>
              <li>
                <Link to={`/app/projects/${receipt.projectId}`} className="flex justify-between px-5 py-3 hover:bg-ink-50/60">
                  <span className="text-ink-600">Project</span> <span className="text-ink-900">{project.name}</span>
                </Link>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
