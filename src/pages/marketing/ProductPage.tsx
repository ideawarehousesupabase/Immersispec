import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AlarmClock, ArrowRight, Box, ClipboardCheck, FileSpreadsheet, Gauge, GitBranch, Layers, Receipt, Scale } from 'lucide-react';
import { ButtonLink } from '../../components/ui/Button';
import { SectionHeading } from '../../components/marketing/MarketingLayout';
import { DriftDemo, OptionReviewDemo } from '../../components/marketing/Demos';
import { APPROVAL_MATRIX, AUTHORITY_LABEL } from '../../domain/approval';
import { RISK_FACTOR_LABEL, RISK_RULES, RISK_WEIGHTS, type RiskFactor } from '../../domain/readiness';
import { PROCUREMENT_BUFFER_DAYS } from '../../domain/lrm';

const DECISION_FIELDS = [
  'Room and BIM element (stable ID)',
  'Specification reference and selected option',
  'Cost allowance and difference',
  'Authorised approver and authority tier',
  'Model revision recorded against',
  'Status and complete history',
];

function Block({ id, icon: Icon, eyebrow, title, children }: { id?: string; icon: typeof Box; eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-sand-200 py-16 first:border-t-0 lg:py-20">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[320px_1fr]">
        <div>
          <div className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
            <Icon className="size-5" aria-hidden />
          </div>
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.16em] text-brand-700">{eyebrow}</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink-950 text-balance">{title}</h2>
        </div>
        <div className="min-w-0 text-[15px] leading-relaxed text-ink-600">{children}</div>
      </div>
    </section>
  );
}

export default function ProductPage() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }, [hash]);

  return (
    <>
      <section className="grid-paper border-b border-sand-200">
        <div className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-24">
          <SectionHeading
            level={1}
            eyebrow="Product"
            title="Keep your authoritative tools. Make the high-risk decisions structured, spatial and traceable."
            description="ImmersiSpec Twin is a cloud decision-governance platform for interior design, fit-out, refurbishment and workplace projects. It adds a decision layer on top of Revit, IFC and your Common Data Environment."
          />
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/pilot" iconRight={<ArrowRight className="size-4" />}>
              Enquire about a pilot
            </ButtonLink>
            <ButtonLink to="/register" variant="secondary">
              Open the interactive prototype
            </ButtonLink>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <Block icon={Box} eyebrow="Immersive option review" title="Review options in the space they affect.">
          <p>
            Rooms and elements are presented in a web 3D view with stable element IDs. Select an element to compare its design options side by side: specification,
            supplier, lead time, cost allowance and the difference each option makes. Choosing an option creates a decision linked to that element and the current model
            revision.
          </p>
          <div className="mt-8">
            <OptionReviewDemo />
          </div>
        </Block>

        <Block icon={Layers} eyebrow="Decision register" title="Every decision is a record, not a sentence in the minutes.">
          <p>Each decision is bound to the BIM element it governs and carries:</p>
          <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DECISION_FIELDS.map((f) => (
              <li key={f} className="flex items-start gap-2 rounded-lg bg-white px-3 py-2 text-sm text-ink-700 ring-1 ring-sand-200">
                <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
          <p className="mt-4">
            Decisions move through six states: Proposed, Pending, Approved, Escalated, Re-opened and Rejected. Search, filters and status views keep the register
            usable on projects with hundreds of choices.
          </p>
        </Block>

        <Block icon={Scale} eyebrow="Approval matrix" title="Only the right person can commit the money.">
          <p>Approval authority follows cost thresholds. Decisions that exceed an approver's authority escalate automatically to a higher authority.</p>
          <div className="mt-6 overflow-x-auto rounded-xl bg-white ring-1 ring-sand-200">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-sand-50 text-xs text-ink-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Cost against allowance</th>
                  <th className="px-4 py-2.5 font-medium">Authority</th>
                  <th className="px-4 py-2.5 font-medium">Rule</th>
                </tr>
              </thead>
              <tbody>
                {APPROVAL_MATRIX.map((row) => (
                  <tr key={row.band} className="border-t border-sand-100">
                    <td className="px-4 py-3 text-ink-800">{row.range}</td>
                    <td className="px-4 py-3 font-medium text-ink-900">{AUTHORITY_LABEL[row.tier]}</td>
                    <td className="px-4 py-3 text-ink-600">{row.rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-500">Thresholds shown are the demonstration configuration; each project sets its own matrix.</p>
        </Block>

        <Block id="receipts" icon={Receipt} eyebrow="Decision receipts" title="A clear record of what was approved.">
          <p>
            Every approval issues a receipt: the element, specification, selected option, quantity, allowance and approved cost, approver and authority, timestamp and
            model revision, together with a reference fingerprint of those details. If a later revision changes the element, the receipt is marked as superseded and a
            new approval issues a new receipt.
          </p>
          <p className="mt-3 rounded-lg bg-white px-4 py-3 text-sm text-ink-600 ring-1 ring-sand-200">
            In this prototype the receipt reference and verification check are simulated. They demonstrate the workflow and are not a cryptographic signature.
          </p>
        </Block>

        <Block id="drift" icon={GitBranch} eyebrow="Revision-Drift Guard" title="Approvals cannot silently go stale.">
          <p>
            When a new model revision is issued, each element's type and parameters are compared with the previous revision using its stable ID. Approved decisions on
            changed elements are re-opened, their receipts superseded and the change recorded in the decision history. Approvals on unchanged elements are retained and
            verified against the new revision.
          </p>
          <div className="mt-8">
            <DriftDemo />
          </div>
        </Block>

        <Block icon={Gauge} eyebrow="Readiness" title="Room completeness and the Decision Integrity Index.">
          <p>
            Room completeness is the share of required decisions in a room that are approved. The Decision Integrity Index (DII) is rule-based and explainable: each
            open decision receives risk points from five factors, and the index is 100 minus the average risk. There is no AI in the MVP.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(Object.keys(RISK_WEIGHTS) as RiskFactor[]).map((f) => (
              <div key={f} className="rounded-lg bg-white px-4 py-3 ring-1 ring-sand-200">
                <p className="text-sm font-semibold text-ink-900">{RISK_FACTOR_LABEL[f]}</p>
                <p className="mt-1 text-[13px] text-ink-600">{RISK_RULES[f]}</p>
              </div>
            ))}
          </div>
        </Block>

        <Block icon={AlarmClock} eyebrow="Last-responsible-moment alerts" title="Decide before the order window closes.">
          <p>
            Each element is linked to the programme activity that installs it. The latest decision date is the site date minus the supplier lead time and a{' '}
            {PROCUREMENT_BUFFER_DAYS}-day procurement buffer. Decisions approaching or past that date are flagged for designers and approvers.
          </p>
        </Block>

        <Block icon={FileSpreadsheet} eyebrow="Procurement export" title="Order from what was approved.">
          <p>
            Contractors see approved decisions with finalised specifications, costs and receipts, and export them as CSV or PDF. Decisions re-opened by a revision are
            flagged and excluded until they are approved again.
          </p>
        </Block>
      </div>

      <section className="px-5 pb-20 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-3xl bg-ink-950 px-8 py-12 text-white md:flex-row md:items-center md:px-12">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Fits the stack you already run.</h2>
            <p className="mt-2 max-w-2xl text-ink-300">Revit and IFC stay authoritative. Web and desktop are fully usable without a headset.</p>
          </div>
          <ButtonLink to="/pricing" variant="light" iconRight={<ArrowRight className="size-4" />}>
            View pricing
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
