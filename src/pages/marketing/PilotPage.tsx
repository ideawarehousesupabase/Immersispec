import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Info, Timer, Users } from 'lucide-react';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Field';
import { Callout } from '../../components/ui/Feedback';
import { SectionHeading } from '../../components/marketing/MarketingLayout';
import { PLANS } from '../../data/pricing';
import { emptyPilotEnquiry, ORGANISATION_TYPES, PROJECT_TYPES, validatePilotEnquiry, type PilotEnquiry, type PilotErrors } from '../../lib/pilot';

const PILOT_POINTS = [
  { icon: ClipboardList, title: 'Scoped to a live project', body: 'We agree the rooms, decisions and approval matrix with your team.' },
  { icon: Timer, title: 'Measured outcomes', body: 'Approval cycle time, re-opened decisions and variations traced to late or superseded approvals.' },
  { icon: Users, title: 'All three roles', body: 'Designers, client approvers and contractors work from the same record.' },
];

export default function PilotPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState<PilotEnquiry>(() => emptyPilotEnquiry(params.get('plan')));
  const [errors, setErrors] = useState<PilotErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<PilotEnquiry | null>(null);

  const set = <K extends keyof PilotEnquiry>(key: K, value: PilotEnquiry[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validatePilotEnquiry(form);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`pilot-${first}`)?.focus();
      return;
    }
    setSubmitting(true);
    // Simulated submission: nothing is sent to any service or stored.
    window.setTimeout(() => {
      setSubmitting(false);
      setSubmitted(form);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 700);
  };

  return (
    <section className="grid-paper min-h-[70vh] border-b border-sand-200">
      <div className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-5 py-16 lg:grid-cols-[0.85fr_1.15fr] lg:px-8 lg:py-20">
        <div>
          <SectionHeading
            level={1}
            eyebrow="Pilot enquiry"
            title="Run ImmersiSpec Twin on one of your projects."
            description="Pilots are paid and run on a live interior fit-out or refurbishment project. Tell us about your team and project and we will propose a scope."
          />
          <ul className="mt-10 space-y-5">
            {PILOT_POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 shadow-card ring-1 ring-sand-200">
                  <Icon className="size-5" aria-hidden />
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-ink-900">{title}</p>
                  <p className="mt-0.5 text-sm text-ink-600">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-pop ring-1 ring-sand-200 md:p-8">
          {submitted ? (
            <div className="animate-fade-in py-6 text-center" role="status">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#e6f5ed] text-st-approved">
                <CheckCircle2 className="size-6" aria-hidden />
              </div>
              <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink-950">Thank you, {submitted.fullName.split(' ')[0]}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink-600">
                Your enquiry for {submitted.organisation} has been recorded in this demonstration
                {submitted.plan ? ` (${PLANS.find((p) => p.id === submitted.plan)?.name} plan)` : ''}.
              </p>
              <Callout tone="neutral" className="mx-auto mt-5 max-w-md text-left" icon={<Info className="size-4" />}>
                This is an interactive prototype. The enquiry was validated in your browser only: nothing was sent to us or to any other service, and nothing was stored.
              </Callout>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSubmitted(null);
                    setForm(emptyPilotEnquiry());
                  }}
                >
                  Send another enquiry
                </Button>
                <ButtonLink to="/register">Try the prototype</ButtonLink>
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={onSubmit} className="space-y-5" aria-label="Pilot enquiry">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Input
                  id="pilot-fullName"
                  label="Full name"
                  required
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(e) => set('fullName', e.target.value)}
                  error={errors.fullName}
                />
                <Input
                  id="pilot-email"
                  label="Work email"
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                  error={errors.email}
                />
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Input
                  id="pilot-organisation"
                  label="Organisation"
                  required
                  autoComplete="organization"
                  value={form.organisation}
                  onChange={(e) => set('organisation', e.target.value)}
                  error={errors.organisation}
                />
                <Select
                  id="pilot-organisationType"
                  label="Organisation type"
                  required
                  value={form.organisationType}
                  onChange={(e) => set('organisationType', e.target.value)}
                  error={errors.organisationType}
                >
                  <option value="">Select…</option>
                  {ORGANISATION_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Select
                  id="pilot-projectType"
                  label="Project type"
                  required
                  value={form.projectType}
                  onChange={(e) => set('projectType', e.target.value)}
                  error={errors.projectType}
                >
                  <option value="">Select…</option>
                  {PROJECT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
                <Select
                  id="pilot-plan"
                  label="Plan of interest"
                  value={form.plan}
                  onChange={(e) => set('plan', e.target.value as PilotEnquiry['plan'])}
                  error={errors.plan}
                  hint="Optional"
                >
                  <option value="">Not sure yet</option>
                  {PLANS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · £{p.monthly.toLocaleString('en-GB')}/month
                    </option>
                  ))}
                </Select>
              </div>
              <Textarea
                id="pilot-message"
                label="About the project"
                required
                rows={5}
                placeholder="Project size and stage, the decisions you want to control, and who approves them."
                value={form.message}
                onChange={(e) => set('message', e.target.value)}
                error={errors.message}
              />
              <div>
                <label className="flex items-start gap-3 text-sm text-ink-700">
                  <input
                    id="pilot-consent"
                    type="checkbox"
                    className="mt-0.5 size-4 rounded border-ink-300 accent-brand-700"
                    checked={form.consent}
                    onChange={(e) => set('consent', e.target.checked)}
                    aria-invalid={!!errors.consent}
                    aria-describedby={errors.consent ? 'pilot-consent-error' : undefined}
                  />
                  <span>I understand this prototype form is for demonstration: the enquiry is checked in the browser and is not sent or stored.</span>
                </label>
                {errors.consent && (
                  <p id="pilot-consent-error" className="mt-1.5 pl-7 text-xs text-[#a3213f]" role="alert">
                    {errors.consent}
                  </p>
                )}
              </div>
              <Button type="submit" size="lg" className="w-full" loading={submitting}>
                Send enquiry
              </Button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
