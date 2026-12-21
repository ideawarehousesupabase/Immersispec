import { useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { ButtonLink } from '../../components/ui/Button';
import { SectionHeading } from '../../components/marketing/MarketingLayout';
import { PLANS } from '../../data/pricing';
import { cn } from '../../lib/format';

const FAQ = [
  {
    q: 'Do prices include VAT?',
    a: 'No. All prices are shown excluding VAT.',
  },
  {
    q: 'What does an annual subscription cost?',
    a: 'Annual equivalents are twelve monthly payments: Starter £4,788, Growth £10,788 and Enterprise from £18,000 a year.',
  },
  {
    q: 'Does ImmersiSpec Twin replace Revit or our CDE?',
    a: 'No. Revit or IFC remains the source of geometry and metadata, and your Common Data Environment remains in place. ImmersiSpec Twin adds a decision layer on top.',
  },
  {
    q: 'Do reviewers need a VR headset?',
    a: 'No. The web and desktop modes are fully usable without a headset.',
  },
  {
    q: 'How do pilots work?',
    a: 'Pilots are paid and run on a live project. Plan inclusions and integrations are confirmed with you during pilot scoping.',
  },
  {
    q: 'How is Enterprise priced?',
    a: 'Enterprise starts from £1,500 a month. Larger scopes are quoted individually.',
  },
];

export default function PricingPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <section className="grid-paper border-b border-sand-200">
        <div className="mx-auto max-w-7xl px-5 py-16 text-center lg:px-8 lg:py-20">
          <SectionHeading
            level={1}
            align="center"
            eyebrow="Pricing"
            title="Simple plans for design and fit-out teams."
            description="Monthly subscription per organisation. All prices exclude VAT."
          />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              className={cn(
                'relative flex flex-col rounded-2xl p-7 ring-1',
                plan.highlighted ? 'bg-ink-950 text-white ring-ink-950 shadow-pop' : 'bg-white ring-sand-200',
              )}
            >
              <div className="flex items-center justify-between">
                <h2 className={cn('text-lg font-semibold', plan.highlighted ? 'text-white' : 'text-ink-950')}>{plan.name}</h2>
              </div>
              <p className={cn('mt-2 min-h-[40px] text-sm', plan.highlighted ? 'text-ink-300' : 'text-ink-600')}>{plan.audience}</p>
              <p className="mt-6 flex items-baseline gap-1.5">
                {plan.priceNote && <span className={cn('text-sm', plan.highlighted ? 'text-ink-300' : 'text-ink-500')}>{plan.priceNote}</span>}
                <span className="text-[44px] font-semibold leading-none tracking-tight">£{plan.monthly.toLocaleString('en-GB')}</span>
                <span className={cn('text-sm', plan.highlighted ? 'text-ink-300' : 'text-ink-500')}>per month</span>
              </p>
              <p className={cn('mt-2 text-[13px]', plan.highlighted ? 'text-ink-400' : 'text-ink-500')}>
                {plan.priceNote ? 'From ' : ''}£{plan.annual.toLocaleString('en-GB')} a year · excluding VAT
              </p>
              <ul className="mt-7 flex-1 space-y-3 border-t pt-6 text-sm" style={{ borderColor: plan.highlighted ? 'rgb(255 255 255 / 0.1)' : undefined }}>
                {plan.inclusions.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className={cn('mt-0.5 size-4 shrink-0', plan.highlighted ? 'text-brand-300' : 'text-brand-600')} aria-hidden />
                    <span className={plan.highlighted ? 'text-ink-100' : 'text-ink-700'}>{item}</span>
                  </li>
                ))}
              </ul>
              <ButtonLink
                to={`/pilot?plan=${plan.id}`}
                className={cn('mt-8 w-full', plan.highlighted && 'bg-brand-500 text-ink-950 hover:bg-brand-400')}
                variant={plan.highlighted ? 'primary' : 'secondary'}
                iconRight={<ArrowRight className="size-4" />}
              >
                {plan.id === 'enterprise' ? 'Request a quote' : 'Enquire about a pilot'}
              </ButtonLink>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-[13px] text-ink-500">
          Inclusions describe the planned commercial plans and are confirmed during pilot scoping.
        </p>
      </section>

      <section className="border-t border-sand-200 bg-white">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-5 py-16 lg:grid-cols-[0.8fr_1.2fr] lg:px-8 lg:py-20">
          <SectionHeading eyebrow="Questions" title="Frequently asked" />
          <div className="divide-y divide-sand-200 rounded-2xl ring-1 ring-sand-200">
            {FAQ.map((item, i) => {
              const isOpen = open === i;
              return (
                <div key={item.q}>
                  <h3>
                    <button
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-medium text-ink-900 hover:bg-sand-50"
                      aria-expanded={isOpen}
                      aria-controls={`faq-${i}`}
                      onClick={() => setOpen(isOpen ? null : i)}
                    >
                      {item.q}
                      <ChevronDown className={cn('size-4 shrink-0 text-ink-500 transition-transform', isOpen && 'rotate-180')} aria-hidden />
                    </button>
                  </h3>
                  {isOpen && (
                    <p id={`faq-${i}`} className="px-5 pb-4 text-sm leading-relaxed text-ink-600">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
