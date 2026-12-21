import { Link } from 'react-router-dom';
import {
  AlarmClock,
  ArrowRight,
  BadgeCheck,
  Box,
  Check,
  ClipboardList,
  FileSpreadsheet,
  Gauge,
  GitBranch,
  HardHat,
  Layers,
  ListChecks,
  PenTool,
  Receipt,
  Scale,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { ButtonLink } from '../../components/ui/Button';
import { SectionHeading } from '../../components/marketing/MarketingLayout';
import { DriftDemo, HeroVisual, OptionReviewDemo } from '../../components/marketing/Demos';
import { PLANS } from '../../data/pricing';
import { cn } from '../../lib/format';

const PAINS = [
  {
    title: 'Ambiguous sign-off',
    appears: 'A client says "yes" in a review; the minutes record a different finish; nobody can show which was approved.',
    consequence: 'Dispute over variations; unrecoverable cost.',
  },
  {
    title: 'Approvals against superseded drawings',
    appears: 'The model moves from revision B to C after approval; the schedule is not updated.',
    consequence: 'Rework on site; abortive procurement.',
  },
  {
    title: 'Late decisions',
    appears: 'Lead times are not tied to the programme, so a decision is made after the order window.',
    consequence: 'Delay, premium freight or substitution.',
  },
  {
    title: 'Unclear authority',
    appears: 'Cost-sensitive choices are approved by someone without the authority to commit.',
    consequence: 'Budget overruns; contractual challenge.',
  },
  {
    title: 'Disconnected data',
    appears: 'Specification, cost plan and procurement list are maintained separately.',
    consequence: 'Duplicate effort and inconsistent records.',
  },
];

const FEATURES = [
  { icon: Layers, title: 'Model-referenced approval records', body: 'Makes each design choice traceable to the model element it governs.' },
  { icon: Scale, title: 'Role-based approval matrix with cost thresholds', body: 'Ends the question of who actually signed a decision off.' },
  { icon: Box, title: 'Option switching with live cost delta', body: 'Clients understand consequences before committing.' },
  { icon: GitBranch, title: 'Revision-Drift Guard', body: 'Prevents approvals silently going stale after model changes.' },
  { icon: Receipt, title: 'Decision receipts', body: 'A record of what was approved, by whom, against which revision and at what cost.' },
  { icon: AlarmClock, title: 'Last-responsible-moment alerts', body: 'Brings late decisions forward using supplier lead times and the programme.' },
  { icon: ClipboardList, title: 'Room completeness score', body: 'Gives project directors a simple readiness view before tender.' },
  { icon: Gauge, title: 'Decision Integrity Index', body: 'Ranks the decisions most likely to trigger rework, using explainable rules.' },
  { icon: FileSpreadsheet, title: 'Procurement-ready export', body: 'Connects the approval moment to what is actually ordered.' },
];

const STEPS = [
  { icon: Upload, title: 'Set-up', who: 'Design lead uploads a Revit or IFC model and invites reviewers.', what: 'A lightweight 3D version keeps stable IDs for rooms, types and components. The approval matrix is set.' },
  { icon: Box, title: 'Review', who: 'Client, designer and contractor walk the space on the web or desktop.', what: 'Option sets for finishes and FF&E are presented in context, with cost difference and lead time shown live.' },
  { icon: ListChecks, title: 'Decide', who: 'A reviewer selects an option.', what: 'A decision object records element ID, specification, allowance and difference, approver, revision and state.' },
  { icon: UserCheck, title: 'Approve', who: 'The authorised person signs off; others propose or comment.', what: 'Role and cost-threshold rules apply, escalation happens when a threshold is exceeded, and a receipt is issued.' },
  { icon: FileSpreadsheet, title: 'Export', who: 'The project team exports the approved schedule.', what: 'A procurement-ready schedule is produced as CSV or PDF.' },
  { icon: ShieldCheck, title: 'Protect', who: 'The design team issues a new model revision.', what: 'Approved elements that changed are re-opened and routed for re-approval. Unchanged elements keep their approval.' },
];

const ROLES = [
  {
    icon: PenTool,
    role: 'Designers',
    lead: 'Present options in context and know every choice is on the record.',
    points: [
      'Create decisions from the 3D model, linked to the element and revision',
      'See which rooms are incomplete and which decisions are late',
      'Issue a revision and see exactly which approvals re-open',
    ],
  },
  {
    icon: BadgeCheck,
    role: 'Client approvers',
    lead: 'Approve with the cost consequence in front of you, within your authority.',
    points: [
      'An approval inbox ordered by due date',
      'Cost against allowance and the approval route for every decision',
      'Escalation to the Project Director when a threshold is exceeded',
    ],
  },
  {
    icon: HardHat,
    role: 'Contractors',
    lead: 'Order from what was actually approved, not from a superseded schedule.',
    points: [
      'Approved specifications, costs and receipts in one place',
      'Re-opened decisions flagged and held back from procurement',
      'CSV and PDF export for the procurement package',
    ],
  },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="grid-paper relative overflow-hidden border-b border-sand-200">
        <div className="mx-auto grid grid-cols-1 max-w-7xl items-center gap-14 px-5 pb-20 pt-14 lg:grid-cols-[1.02fr_1fr] lg:px-8 lg:pb-28 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-ink-600 shadow-card ring-1 ring-ink-200">
              <span className="size-1.5 rounded-full bg-brand-600" aria-hidden />
              Decision governance for interior fit-out
            </p>
            <h1 className="mt-5 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink-950 text-balance md:text-[56px]">
              Every design decision, tied to the model it changes.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-600">
              ImmersiSpec Twin records what was approved, by whom, against which model revision and at what cost. When the model changes, affected
              approvals re-open automatically.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/pilot" size="lg" iconRight={<ArrowRight className="size-4" />}>
                Enquire about a pilot
              </ButtonLink>
              <ButtonLink to="/product" size="lg" variant="secondary">
                See how it works
              </ButtonLink>
            </div>
            <p className="mt-6 text-sm text-ink-500">Works alongside Revit, IFC and your existing CDE. Web and desktop, no headset required.</p>
          </div>
          <HeroVisual />
        </div>
      </section>

      {/* Problem */}
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28" aria-labelledby="problem">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div id="problem">
            <SectionHeading
              eyebrow="The problem"
              title="Decisions are made in one place and recorded in another."
              description="Clients approve finishes, layouts and furniture in meetings, renders and PDF mark-ups. The model, specification, cost plan and procurement package are updated later, by different people, in different tools."
            />
            <p className="mt-5 text-[15px] leading-relaxed text-ink-600">
              Nobody can say with certainty what was approved, by whom, against which model revision and at what cost.
            </p>
          </div>
          <ol className="divide-y divide-sand-200 overflow-hidden rounded-2xl bg-white ring-1 ring-sand-200">
            {PAINS.map((p, i) => (
              <li key={p.title} className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-[180px_1fr]">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs text-ink-400">0{i + 1}</span>
                  <p className="text-sm font-semibold text-ink-900">{p.title}</p>
                </div>
                <div>
                  <p className="text-sm text-ink-600">{p.appears}</p>
                  <p className="mt-1 text-[13px] font-medium text-[#a84300]">{p.consequence}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Solution */}
      <section className="bg-ink-950 text-white">
        <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <SectionHeading
            invert
            eyebrow="The solution"
            title="A decision layer on top of the tools you already use."
            description="Revit or IFC remains the source of geometry and metadata. ImmersiSpec Twin does not replace Revit or Autodesk Construction Cloud; it makes the high-risk decision process structured, spatial and traceable."
          />
          <div className="mt-14 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1fr_auto_1.3fr_auto_1fr]">
            <div className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
              <p className="font-mono text-xs uppercase tracking-widest text-ink-400">Authoring</p>
              <p className="mt-3 text-lg font-semibold">Revit and IFC models</p>
              <p className="mt-2 text-sm text-ink-300">Geometry, element IDs and type data stay in your authoring tools.</p>
            </div>
            <div className="hidden items-center text-ink-500 lg:flex" aria-hidden>
              <ArrowRight className="size-5" />
            </div>
            <div className="rounded-2xl bg-brand-700/25 p-6 ring-1 ring-brand-400/40">
              <p className="font-mono text-xs uppercase tracking-widest text-brand-300">ImmersiSpec Twin</p>
              <p className="mt-3 text-lg font-semibold">Decision layer</p>
              <ul className="mt-3 grid grid-cols-1 gap-2 text-sm text-ink-200 sm:grid-cols-2">
                {['Option review in 3D', 'Decision objects per element', 'Approval matrix and escalation', 'Receipts and audit history', 'Revision-Drift Guard', 'Readiness and lead-time alerts'].map(
                  (t) => (
                    <li key={t} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden />
                      {t}
                    </li>
                  ),
                )}
              </ul>
            </div>
            <div className="hidden items-center text-ink-500 lg:flex" aria-hidden>
              <ArrowRight className="size-5" />
            </div>
            <div className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
              <p className="font-mono text-xs uppercase tracking-widest text-ink-400">Delivery</p>
              <p className="mt-3 text-lg font-semibold">CDE and procurement</p>
              <p className="mt-2 text-sm text-ink-300">Approved schedules export as CSV or PDF for the procurement package.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28" id="features">
        <SectionHeading eyebrow="Features" title="Built around the decision, not the render." align="center" />
        <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-sand-200 ring-1 ring-sand-200 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-white p-6">
              <div className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                <Icon className="size-[18px]" aria-hidden />
              </div>
              <h3 className="mt-4 text-[15px] font-semibold text-ink-950">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section className="border-y border-sand-200 bg-sand-100/60" id="workflow">
        <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <SectionHeading
            eyebrow="Decision integrity workflow"
            title="Six steps from model to protected approval."
            description="The walkthrough itself writes to the formal project record."
          />
          <ol className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, who, what }, i) => (
              <li key={title} className="relative rounded-2xl bg-white p-6 ring-1 ring-sand-200">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-ink-950 text-white">
                    <Icon className="size-[18px]" aria-hidden />
                  </div>
                  <span className="font-mono text-xs text-ink-400">Step {i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold text-ink-950">{title}</h3>
                <p className="mt-1.5 text-sm font-medium text-ink-700">{who}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{what}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Demo */}
      <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28" id="demo">
        <SectionHeading
          eyebrow="Product demonstration"
          title="Try it: switch an option and watch the cost route change."
          description="This preview uses the sample London Office Fit-out project from the interactive prototype. Select an option for the reception feature wall; the approval route follows the cost-threshold rules."
        />
        <div className="mt-12">
          <OptionReviewDemo />
        </div>
        <div className="mt-16 grid grid-cols-1 items-start gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h3 className="text-2xl font-semibold tracking-tight text-ink-950">Revision-Drift Guard</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-600">
              When the design team issues a new model revision, each approved element is compared with the previous revision by its stable ID. Changed
              elements re-open for approval. Unchanged elements keep their approval, so nobody re-approves work that did not move.
            </p>
            <Link to="/product#drift" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800">
              How drift detection works <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <DriftDemo />
        </div>
      </section>

      {/* Roles */}
      <section className="border-t border-sand-200 bg-white" id="roles">
        <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <SectionHeading eyebrow="For every role" title="One record, three points of view." align="center" />
          <div className="mt-14 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {ROLES.map(({ icon: Icon, role, lead, points }) => (
              <div key={role} className="rounded-2xl bg-sand-50 p-7 ring-1 ring-sand-200">
                <Icon className="size-6 text-brand-700" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold text-ink-950">{role}</h3>
                <p className="mt-1.5 text-sm text-ink-600">{lead}</p>
                <ul className="mt-5 space-y-2.5">
                  {points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-sm text-ink-700">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing preview */}
      <section className="border-t border-sand-200" id="pricing-preview">
        <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <SectionHeading eyebrow="Pricing" title="Three plans. Prices exclude VAT." />
            <ButtonLink to="/pricing" variant="secondary" iconRight={<ArrowRight className="size-4" />}>
              Compare plans
            </ButtonLink>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            {PLANS.map((plan) => (
              <div
                key={plan.id}
                className={cn('rounded-2xl p-6 ring-1', plan.highlighted ? 'bg-ink-950 text-white ring-ink-950' : 'bg-white ring-sand-200')}
              >
                <p className={cn('text-sm font-semibold', plan.highlighted ? 'text-brand-300' : 'text-brand-700')}>{plan.name}</p>
                <p className="mt-3 flex items-baseline gap-1">
                  {plan.priceNote && <span className={cn('text-sm', plan.highlighted ? 'text-ink-300' : 'text-ink-500')}>{plan.priceNote}</span>}
                  <span className="text-4xl font-semibold tracking-tight">£{plan.monthly.toLocaleString('en-GB')}</span>
                  <span className={cn('text-sm', plan.highlighted ? 'text-ink-300' : 'text-ink-500')}>/month</span>
                </p>
                <p className={cn('mt-3 text-sm', plan.highlighted ? 'text-ink-300' : 'text-ink-600')}>{plan.inclusions.slice(0, 2).join(' · ')}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pilot CTA */}
      <section className="px-5 pb-20 lg:px-8 lg:pb-28">
        <div className="grid-paper-dark mx-auto max-w-7xl overflow-hidden rounded-3xl bg-ink-950 px-8 py-14 text-white md:px-14 md:py-16">
          <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1.4fr_1fr]">
            <div>
              <h2 className="text-3xl font-semibold tracking-[-0.02em] text-balance md:text-4xl">Run a paid pilot on a live project.</h2>
              <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ink-300">
                Pilots are offered to UK design and fit-out teams. Each pilot measures approval cycle time, re-opened decisions and variations
                traced to late or superseded approvals on your own project.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:justify-end">
              <ButtonLink to="/pilot" size="lg" className="bg-brand-500 text-ink-950 hover:bg-brand-400" iconRight={<ArrowRight className="size-4" />}>
                Enquire about a pilot
              </ButtonLink>
              <ButtonLink to="/register" size="lg" variant="light">
                Try the prototype
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
