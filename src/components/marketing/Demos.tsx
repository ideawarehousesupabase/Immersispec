// Interactive product previews for the marketing site. They read the same demonstration data as the
// app (read-only) and use the same rules, so what is shown here matches the product.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, GitCompareArrows, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { buildViewerModel } from '../../hooks/useViewerModel';
import { compareRevisionStates } from '../../domain/drift';
import { AUTHORITY_LABEL, routeForCost } from '../../domain/approval';
import { decisionForElement, optionCost } from '../../domain/selectors';
import { cn, gbp, signedGbp } from '../../lib/format';
import { Mono, StatusBadge } from '../ui/Badge';

const ModelViewer = lazy(() => import('../three/ModelViewer'));

function useNearViewport<T extends HTMLElement>(margin = '300px') {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') return setNear(true);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [near, margin]);
  return { ref, near };
}

// ------------------------------------------------------------------------------------------------
// Hero: a real render of the demonstration model, with live decision data overlaid.

export function HeroVisual() {
  const data = useApp((s) => s.data);
  const model = useMemo(() => buildViewerModel(data, 'PRJ-LON'), [data]);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const wall = decisionForElement(data, 'WALL-002');
  const option = wall ? data.options[wall.selectedOptionId] : undefined;
  const revisionD = data.revisions['REV-LON-D'];

  useEffect(() => {
    if (!model) return;
    let cancelled = false;
    import('../../three/snapshot')
      .then(async ({ renderRoomSnapshot }) => {
        const THREE = await import('three');
        return renderRoomSnapshot(model, 'RM-LON-REC', new THREE.Vector3(0.3, 0.62, 1));
      })
      .then((url) => !cancelled && setSrc(url))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [model]);

  return (
    <div className="relative">
      <div className="overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-ink-900/10">
        <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-ink-200" />
            <span className="size-2.5 rounded-full bg-ink-200" />
            <span className="size-2.5 rounded-full bg-ink-200" />
          </span>
          <span className="ml-2 truncate text-xs text-ink-500">London Office Fit-out · Reception · Model revision C</span>
        </div>
        <div className="aspect-[56/38] bg-[#eef0f2]">
          {src ? (
            <img src={src} alt="3D model of the reception in the London Office Fit-out project" className="h-full w-full object-cover" />
          ) : failed ? (
            <div className="grid-paper flex h-full items-center justify-center text-sm text-ink-500">3D preview needs WebGL</div>
          ) : (
            <div className="h-full w-full animate-pulse bg-gradient-to-br from-ink-100 to-sand-100" aria-label="Rendering 3D preview" />
          )}
        </div>
      </div>
      {wall && option && (
        <div className="absolute -bottom-6 left-4 w-[min(320px,85%)] rounded-xl bg-white p-3.5 shadow-pop ring-1 ring-ink-900/10 sm:-left-6">
          <div className="flex items-center justify-between gap-2">
            <Mono className="text-xs text-ink-500">WALL-002 · {wall.id}</Mono>
            <StatusBadge status={wall.status} size="sm" />
          </div>
          <p className="mt-1.5 text-sm font-semibold text-ink-900">Reception feature wall · {option.name}</p>
          <p className="mt-0.5 text-xs text-ink-500">
            {wall.approvedBy ? `Approved by ${wall.approvedBy.name}` : 'Awaiting approval'} · {data.revisions[wall.revisionId]?.code}
          </p>
        </div>
      )}
      {revisionD && (
        <div className="absolute -top-5 right-4 hidden w-60 rounded-xl bg-ink-950 p-3.5 text-white shadow-pop sm:block lg:-right-6">
          <p className="flex items-center gap-1.5 text-xs font-medium text-brand-300">
            <ShieldCheck className="size-3.5" aria-hidden /> Revision-Drift Guard
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-ink-200">
            {revisionD.code}: changed elements re-open for approval, unchanged ones keep theirs.
          </p>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Live option review: switch the reception feature wall between its options and see the cost effect.

export function OptionReviewDemo() {
  const data = useApp((s) => s.data);
  const model = useMemo(() => buildViewerModel(data, 'PRJ-LON'), [data]);
  const element = data.elements['WALL-002'];
  const options = element.optionIds.map((id) => data.options[id]);
  const [optionId, setOptionId] = useState(options[0].id);
  const { ref, near } = useNearViewport<HTMLDivElement>();
  const selected = data.options[optionId];
  const cost = optionCost(data, optionId);
  const diff = cost - element.costAllowance;
  const tier = routeForCost(diff);
  const preview = useMemo(() => ({ 'WALL-002': optionId }), [optionId]);

  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-ink-900/10 lg:grid-cols-[1fr_340px]">
      <div ref={ref} className="relative aspect-[4/3] bg-[#eef0f2] lg:aspect-auto lg:min-h-[460px]">
        {near && model ? (
          <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-ink-100" />}>
            {/* The viewer root is position: relative, so it fills this absolute wrapper instead of taking "absolute" itself. */}
            <div className="absolute inset-0">
              <ModelViewer
                model={model}
                preview={preview}
                selectedElementId="WALL-002"
                initialRoomId="RM-LON-REC"
                showLabels={false}
                zoom={false}
                className="h-full w-full"
                ariaLabel="Interactive 3D preview of the reception. Drag to orbit."
              >
                <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-white/90 px-2 py-1 text-[11px] font-medium text-ink-600 shadow-card">
                  Drag to orbit
                </div>
              </ModelViewer>
            </div>
          </Suspense>
        ) : (
          <div className="absolute inset-0 animate-pulse bg-ink-100" />
        )}
      </div>
      <div className="flex flex-col border-t border-ink-100 p-5 lg:border-l lg:border-t-0">
        <Mono className="text-xs text-ink-500">WALL-002 · IfcCovering (CLADDING)</Mono>
        <h3 className="mt-1 text-lg font-semibold tracking-tight text-ink-950">{element.name}</h3>
        <p className="mt-1 text-[13px] text-ink-500">
          {element.quantity} {element.unit} · allowance {gbp(element.costAllowance)}
        </p>
        <div className="mt-4 space-y-2" role="radiogroup" aria-label="Design options">
          {options.map((o) => {
            const active = o.id === optionId;
            return (
              <button
                key={o.id}
                role="radio"
                aria-checked={active}
                onClick={() => setOptionId(o.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                  active ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-ink-200 hover:border-ink-300 hover:bg-ink-50',
                )}
              >
                <span className="size-8 shrink-0 rounded-md ring-1 ring-ink-900/10" style={{ background: o.visual.color }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink-900">
                    Option {o.code} · {o.name}
                  </span>
                  <span className="block truncate text-xs text-ink-500">
                    {o.manufacturer} · {o.leadTimeWeeks} weeks lead time
                  </span>
                </span>
                {active && <Check className="size-4 text-brand-700" aria-hidden />}
              </button>
            );
          })}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-ink-50 p-4 text-sm">
          <div>
            <dt className="text-xs text-ink-500">Selected cost</dt>
            <dd className="tabular mt-0.5 font-semibold text-ink-900">{gbp(cost)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Against allowance</dt>
            <dd className={cn('tabular mt-0.5 font-semibold', diff > 0 ? 'text-[#a84300]' : 'text-[#0b5f37]')}>{signedGbp(diff)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-ink-500">Approval route</dt>
            <dd className="mt-0.5 text-[13px] font-medium text-ink-900">
              {AUTHORITY_LABEL[tier]}
              {tier === 'client-director' ? ' (escalated: above the £5,000 threshold)' : diff > 0 ? ' (cost note required)' : ''}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-ink-500">{selected.specRef} · {selected.product}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Revision-Drift Guard: compare revision C with incoming revision D using stable element IDs.

const DRIFT_ELEMENTS = ['WALL-002', 'FLOOR-001', 'LIGHT-003', 'FURN-004'];

export function DriftDemo() {
  const data = useApp((s) => s.data);
  const prev = data.revisions['REV-LON-C'];
  const next = data.revisions['REV-LON-D'];
  const [stage, setStage] = useState<'idle' | 'checking' | 'done'>('idle');
  const comparison = useMemo(() => (prev && next ? compareRevisionStates(prev.elementStates, next.elementStates) : null), [prev, next]);
  if (!prev || !next || !comparison) return null;

  const run = () => {
    setStage('checking');
    window.setTimeout(() => setStage('done'), 900);
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-ink-900 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-white">Model {prev.code} → {next.code}</p>
          <p className="text-xs text-ink-400">Four approved decisions in the London Office Fit-out</p>
        </div>
        {stage === 'done' ? (
          <button onClick={() => setStage('idle')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium text-ink-200 ring-1 ring-white/15 hover:bg-white/5">
            <RotateCcw className="size-3.5" aria-hidden /> Reset
          </button>
        ) : (
          <button
            onClick={run}
            disabled={stage === 'checking'}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-[13px] font-medium text-ink-950 hover:bg-brand-400 disabled:opacity-70"
          >
            {stage === 'checking' ? <RefreshCw className="size-3.5 animate-spin" aria-hidden /> : <GitCompareArrows className="size-3.5" aria-hidden />}
            {stage === 'checking' ? 'Comparing element IDs…' : `Issue revision ${next.code}`}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-[13px]">
          <thead className="text-xs text-ink-400">
            <tr>
              <th className="px-5 py-2.5 font-medium">Element</th>
              <th className="px-3 py-2.5 font-medium">{prev.code}</th>
              <th className="px-3 py-2.5 font-medium">{next.code}</th>
              <th className="px-5 py-2.5 font-medium">Decision</th>
            </tr>
          </thead>
          <tbody>
            {DRIFT_ELEMENTS.map((id) => {
              const el = data.elements[id];
              const before = data.options[prev.elementStates[id]?.optionId];
              const after = data.options[next.elementStates[id]?.optionId];
              const changed = comparison.changed.includes(id);
              return (
                <tr key={id} className="border-t border-white/5">
                  <td className="px-5 py-3">
                    <Mono className="text-ink-400">{id}</Mono>
                    <span className="ml-2 text-ink-100">{el.name}</span>
                  </td>
                  <td className="px-3 py-3 text-ink-200">{before?.name}</td>
                  <td className="px-3 py-3">
                    <span className={cn('inline-flex items-center gap-1.5', changed ? 'text-[#ffb27a]' : 'text-ink-200')}>
                      {changed && <ArrowRight className="size-3.5" aria-hidden />}
                      {after?.name}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {stage === 'done' ? (
                      changed ? (
                        <span className="animate-fade-in inline-flex items-center gap-1.5 rounded-full bg-[#f76707]/15 px-2 py-0.5 text-xs font-medium text-[#ffb27a] ring-1 ring-inset ring-[#f76707]/40">
                          <span className="size-1.5 rounded-full bg-st-reopened" /> Re-opened for approval
                        </span>
                      ) : (
                        <span className="animate-fade-in inline-flex items-center gap-1.5 rounded-full bg-[#0f9d58]/15 px-2 py-0.5 text-xs font-medium text-[#7fe0ad] ring-1 ring-inset ring-[#0f9d58]/40">
                          <span className="size-1.5 rounded-full bg-st-approved" /> Approval retained
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2 py-0.5 text-xs font-medium text-ink-300 ring-1 ring-inset ring-white/10">
                        <span className="size-1.5 rounded-full bg-st-approved" /> Approved
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-white/10 px-5 py-3 text-xs text-ink-400">
        Elements are matched by stable ID. Only elements whose type or parameters changed are re-opened; the rest keep their approval.
      </p>
    </div>
  );
}
