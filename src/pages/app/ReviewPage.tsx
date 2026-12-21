import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Box, Eye, FilePlus2, Layers, Maximize2, PaintBucket, RotateCcw, Scissors, Undo2 } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useActor } from '../../hooks/useActor';
import { useViewerModel } from '../../hooks/useViewerModel';
import { canRoleSeeDecision, decisionCost, decisionForElement, lrmForElement, optionCost, projectElements, projectRooms, roomStats } from '../../domain/selectors';
import { routeForCost, AUTHORITY_LABEL } from '../../domain/approval';
import { decideBy, lrmStatus } from '../../domain/lrm';
import { daysBetween } from '../../domain/dates';
import type { BimElement, Decision, DesignOption } from '../../domain/types';
import { ModelViewer, type ModelViewerHandle } from '../../components/three/ModelViewer';
import { OptionSnapshot } from '../../components/three/OptionSnapshot';
import { Card, PageHeader } from '../../components/ui/Card';
import { Mono, StatusBadge, STATUS_STYLE } from '../../components/ui/Badge';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/Data';
import { Callout, EmptyState, toast } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Field';
import { CostDelta, LrmPill } from '../../components/app/shared';
import { cn, formatDate, gbp } from '../../lib/format';
import NotFoundPage from '../NotFoundPage';

const EDITABLE = new Set(['Proposed', 'Rejected', 'Re-opened']);

function ToggleButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium ring-1 ring-inset transition-colors',
        active ? 'bg-ink-900 text-white ring-ink-900' : 'bg-white text-ink-700 ring-ink-200 hover:bg-ink-50',
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Keyed by project so switching project resets the room filter, previews and selection. */
export default function ReviewPageRoute() {
  const { projectId = '' } = useParams();
  return <ReviewPage key={projectId} projectId={projectId} />;
}

function ReviewPage({ projectId }: { projectId: string }) {
  const [params, setParams] = useSearchParams();
  const data = useApp((s) => s.data);
  const actor = useActor();
  const model = useViewerModel(projectId);
  const viewer = useRef<ModelViewerHandle>(null);
  const project = data.projects[projectId];
  const [room, setRoom] = useState<string>('all');
  const [preview, setPreview] = useState<Record<string, string>>({});
  const [showStatus, setShowStatus] = useState(false);
  const [cutaway, setCutaway] = useState(false);
  const [creating, setCreating] = useState<DesignOption | null>(null);
  const selectedId = params.get('element');

  const elements = useMemo(() => (project ? projectElements(data, project.id) : []), [data, project]);
  const rooms = useMemo(() => (project ? projectRooms(data, project.id) : []), [data, project]);

  const tint = useMemo(() => {
    if (!showStatus) return null;
    const out: Record<string, string> = {};
    for (const el of elements) {
      const d = decisionForElement(data, el.id);
      if (d && canRoleSeeDecision(d, actor.role)) out[el.id] = STATUS_STYLE[d.status].fill;
    }
    return out;
  }, [showStatus, elements, data, actor.role]);

  const roomLabels = useMemo(() => {
    const out: Record<string, string> = {};
    for (const r of rooms) out[r.id] = `${r.name} <span class="pct">${roomStats(data, r.id).percent}%</span>`;
    return out;
  }, [rooms, data]);

  if (!project || !model) return <NotFoundPage inApp />;

  const select = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('element', id);
    else next.delete('element');
    setParams(next, { replace: true });
  };

  const focusRoom = (id: string) => {
    setRoom(id);
    if (id === 'all') viewer.current?.resetView();
    else viewer.current?.focusRoom(id);
  };

  const element = selectedId && data.elements[selectedId]?.projectId === project.id ? data.elements[selectedId] : undefined;
  const visibleElements = elements.filter((e) => room === 'all' || e.roomId === room);

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to={`/app/projects/${project.id}`} className="hover:text-ink-800">
            {project.name}
          </Link>
        }
        title="3D option review"
        description="Navigate the model, select an element and compare its design options. Choosing an option creates a decision linked to the element and the current model revision."
        meta={
          <span className="text-xs text-ink-500">
            Model {data.revisions[project.currentRevisionId]?.code} · {elements.length} elements · demonstration model (no live Revit or IFC connection)
          </span>
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={room}
          onChange={focusRoom}
          options={[{ value: 'all', label: 'Whole floor' }, ...rooms.map((r) => ({ value: r.id, label: r.name }))]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <ToggleButton active={showStatus} onClick={() => setShowStatus((v) => !v)} icon={<PaintBucket className="size-3.5" />}>
            Status colours
          </ToggleButton>
          <ToggleButton active={cutaway} onClick={() => setCutaway((v) => !v)} icon={<Scissors className="size-3.5" />}>
            Cut-away walls
          </ToggleButton>
          <Button size="sm" variant="secondary" icon={<Maximize2 className="size-3.5" />} onClick={() => focusRoom(room)}>
            Reset view
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="overflow-hidden">
          <ModelViewer
            ref={viewer}
            model={model}
            preview={preview}
            selectedElementId={selectedId}
            onSelectElement={(id) => {
              select(id);
              if (id) viewer.current?.focusElement(id);
            }}
            onRoomClick={focusRoom}
            tint={tint}
            cutaway={cutaway}
            roomLabels={roomLabels}
            className="h-[58vh] min-h-[420px] xl:h-[calc(100vh-260px)] xl:min-h-[560px]"
            hoverContent={(id) => {
              const el = data.elements[id];
              const d = decisionForElement(data, id);
              const status = d && canRoleSeeDecision(d, actor.role) ? d.status : 'Not started';
              return (
                <>
                  <span className="font-mono text-[11px] text-ink-300">{id}</span> {el?.name}
                  <span className="mt-0.5 block text-[11px] text-ink-300">{status}</span>
                </>
              );
            }}
          >
            {showStatus && (
              <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/92 px-3 py-2 text-[11px] text-ink-700 shadow-card">
                {(['Approved', 'Pending', 'Escalated', 'Re-opened', 'Rejected', 'Proposed'] as const).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm" style={{ background: STATUS_STYLE[s].fill }} />
                    {s}
                  </span>
                ))}
              </div>
            )}
            {Object.keys(preview).length > 0 && (
              <div className="absolute right-3 top-3 flex items-center gap-2 rounded-lg bg-ink-950/90 px-3 py-2 text-xs text-white shadow-pop">
                <Eye className="size-3.5 text-brand-300" />
                Previewing {Object.keys(preview).length} option{Object.keys(preview).length > 1 ? 's' : ''}
                <button onClick={() => setPreview({})} className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-brand-300 hover:bg-white/10">
                  <Undo2 className="size-3" /> Reset
                </button>
              </div>
            )}
          </ModelViewer>
        </Card>

        <Card className="flex max-h-none flex-col xl:max-h-[calc(100vh-260px)] xl:min-h-[560px]">
          {element ? (
            <ElementPanel
              element={element}
              preview={preview[element.id]}
              onPreview={(optionId) =>
                setPreview((p) => {
                  const next = { ...p };
                  if (optionId === model.active[element.id]) delete next[element.id];
                  else next[element.id] = optionId;
                  return next;
                })
              }
              onBack={() => select(null)}
              onCreate={(o) => setCreating(o)}
              onUpdated={() =>
                setPreview((p) => {
                  const next = { ...p };
                  delete next[element.id];
                  return next;
                })
              }
            />
          ) : (
            <ElementList elements={visibleElements} onSelect={(id) => {
              select(id);
              viewer.current?.focusElement(id);
            }} />
          )}
        </Card>
      </div>

      {creating && element && (
        <CreateDecisionModal
          element={element}
          option={creating}
          onClose={() => setCreating(null)}
          onCreated={() => {
            setCreating(null);
            setPreview((p) => {
              const next = { ...p };
              delete next[element.id];
              return next;
            });
          }}
        />
      )}
    </>
  );
}

function ElementList({ elements, onSelect }: { elements: BimElement[]; onSelect: (id: string) => void }) {
  const data = useApp((s) => s.data);
  const role = useActor().role;
  return (
    <>
      <div className="border-b border-ink-100 px-5 py-4">
        <h2 className="text-[15px] font-semibold text-ink-950">Elements</h2>
        <p className="mt-0.5 text-[13px] text-ink-500">Select an element in the model or from this list.</p>
      </div>
      {elements.length === 0 ? (
        <EmptyState icon={<Layers className="size-5" />} title="No elements in this room" />
      ) : (
        <ul className="scrollbar-thin flex-1 divide-y divide-ink-100 overflow-y-auto">
          {elements.map((el) => {
            const d = decisionForElement(data, el.id);
            const status = d && canRoleSeeDecision(d, role) ? d.status : 'Not started';
            return (
              <li key={el.id}>
                <button onClick={() => onSelect(el.id)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-ink-50">
                  <span className="min-w-0 flex-1">
                    <Mono className="text-xs text-ink-500">{el.id}</Mono>
                    <span className="block truncate text-sm font-medium text-ink-900">{el.name}</span>
                    <span className="text-xs text-ink-500">
                      {data.rooms[el.roomId]?.name} · {el.category}
                    </span>
                  </span>
                  <StatusBadge status={status} size="sm" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function ElementPanel({
  element,
  preview,
  onPreview,
  onBack,
  onCreate,
  onUpdated,
}: {
  element: BimElement;
  preview?: string;
  onPreview: (optionId: string) => void;
  onBack: () => void;
  onCreate: (o: DesignOption) => void;
  onUpdated: () => void;
}) {
  const data = useApp((s) => s.data);
  const updateDecision = useApp((s) => s.updateDecision);
  const actor = useActor();
  const model = useViewerModel(element.projectId)!;
  const decision = decisionForElement(data, element.id);
  const visibleDecision = decision && canRoleSeeDecision(decision, actor.role) ? decision : undefined;
  const modelled = model.active[element.id];
  const shown = preview ?? modelled;
  const options = element.optionIds.map((id) => data.options[id]);
  const room = data.rooms[element.roomId];
  const lrm = lrmForElement(data, element.id);

  const changeDecisionOption = (d: Decision, option: DesignOption) => {
    try {
      updateDecision(d.id, { optionId: option.id }, actor);
      toast.success(`${d.id} updated`, `Selected option is now ${option.name}.`);
      onUpdated();
    } catch (err) {
      toast.error('Could not update the decision', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <>
      <div className="border-b border-ink-100 px-5 py-4">
        <button onClick={onBack} className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-ink-800">
          <ArrowLeft className="size-3.5" /> All elements
        </button>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Mono className="text-xs text-ink-500">
              {element.id} · {element.typeMark}
            </Mono>
            <h2 className="text-[17px] font-semibold leading-snug text-ink-950">{element.name}</h2>
            <p className="mt-0.5 text-xs text-ink-500">
              {room?.name} · {element.category} · {element.quantity} {element.unit}
            </p>
          </div>
          {visibleDecision ? <StatusBadge status={visibleDecision.status} /> : <StatusBadge status="Not started" />}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          <dt className="text-ink-500">IFC class</dt>
          <dd className="text-ink-800">{element.ifcClass}</dd>
          <dt className="text-ink-500">IFC GUID</dt>
          <dd className="truncate font-mono text-ink-800">{element.ifcGuid}</dd>
          <dt className="text-ink-500">Cost allowance</dt>
          <dd className="tabular text-ink-800">{gbp(element.costAllowance)}</dd>
          <dt className="text-ink-500">Installed in</dt>
          <dd className="text-ink-800">
            {lrm.activityName} · {formatDate(lrm.siteDate)}
          </dd>
        </dl>
        {visibleDecision && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-ink-50 px-3 py-2 text-xs">
            <span className="text-ink-600">
              Decision <Mono className="text-ink-900">{visibleDecision.id}</Mono> · {data.revisions[visibleDecision.revisionId]?.code}
            </span>
            <Link to={`/app/decisions/${visibleDecision.id}`} className="font-medium text-brand-700 hover:text-brand-800">
              Open decision
            </Link>
          </div>
        )}
        {decision && !visibleDecision && (
          <p className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">A decision is being prepared by the design team.</p>
        )}
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-ink-500">Compare options ({options.length})</p>
        <div className="space-y-3">
          {options.map((o) => {
            const cost = optionCost(data, o.id);
            const diff = cost - element.costAllowance;
            const isShown = shown === o.id;
            const inDecision = visibleDecision?.selectedOptionId === o.id;
            const siteDate = lrm.siteDate;
            const due = decideBy(siteDate, o.leadTimeWeeks);
            const days = daysBetween(new Date(), due);
            const tier = routeForCost(diff);
            return (
              <div key={o.id} className={cn('overflow-hidden rounded-xl ring-1 transition-shadow', isShown ? 'ring-2 ring-brand-600' : 'ring-ink-200')}>
                <OptionSnapshot model={model} elementId={element.id} optionId={o.id} alt={`${o.name} applied to ${element.name}`} className="aspect-[56/30]" />
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-900">
                        Option {o.code} · {o.name}
                      </p>
                      <p className="truncate text-xs text-ink-500">
                        {o.manufacturer} · {o.product}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {inDecision && <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-800">In decision</span>}
                      {!inDecision && modelled === o.id && <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-600">Modelled</span>}
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-ink-500">Cost</dt>
                      <dd className="tabular font-medium text-ink-900">{gbp(cost)}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-500">Difference</dt>
                      <dd>
                        <CostDelta value={diff} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-500">Lead time</dt>
                      <dd className="font-medium text-ink-900">{o.leadTimeWeeks} weeks</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs text-ink-600">
                    <span className="text-ink-500">Finish:</span> {o.finish}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-600">
                    <span className="text-ink-500">Spec:</span> <Mono>{o.specRef}</Mono> · {o.dimensions}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <LrmPill status={lrmStatus(days)} days={days} />
                    <span className="text-[11px] text-ink-500">Decide by {formatDate(due)}</span>
                  </div>
                  {tier === 'client-director' && (
                    <p className="mt-2 text-[11px] font-medium text-[#4a2fb8]">Escalates to {AUTHORITY_LABEL['client-director']} (over £5,000 above allowance)</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant={isShown ? 'dark' : 'secondary'} icon={<Box className="size-3.5" />} onClick={() => onPreview(o.id)} disabled={isShown}>
                      {isShown ? 'Shown in model' : 'Preview in model'}
                    </Button>
                    {actor.role === 'designer' && !decision && (
                      <Button size="sm" icon={<FilePlus2 className="size-3.5" />} onClick={() => onCreate(o)}>
                        Create decision
                      </Button>
                    )}
                    {actor.role === 'designer' && decision && !inDecision && EDITABLE.has(decision.status) && (
                      <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={() => changeDecisionOption(decision, o)}>
                        Use in {decision.id}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {actor.role === 'designer' && decision && !EDITABLE.has(decision.status) && (
          <Callout tone="neutral" className="mt-4">
            {decision.status === 'Approved'
              ? 'This decision is approved and locked. It re-opens automatically if a later model revision changes the element.'
              : `This decision is ${decision.status.toLowerCase()} and cannot be edited until the approver responds.`}
          </Callout>
        )}
        {actor.role === 'client' && visibleDecision?.status === 'Pending' && (
          <ButtonLink to={`/app/decisions/${visibleDecision.id}`} className="mt-4 w-full">
            Review for approval
          </ButtonLink>
        )}
        {visibleDecision && (
          <p className="mt-4 text-xs text-ink-500">
            Current decision cost: {gbp(decisionCost(data, visibleDecision).selected)} (<CostDelta value={decisionCost(data, visibleDecision).difference} /> against allowance)
          </p>
        )}
      </div>
    </>
  );
}

function CreateDecisionModal({ element, option, onClose, onCreated }: { element: BimElement; option: DesignOption; onClose: () => void; onCreated: () => void }) {
  const data = useApp((s) => s.data);
  const createDecision = useApp((s) => s.createDecision);
  const submitDecision = useApp((s) => s.submitDecision);
  const actor = useActor();
  const [notes, setNotes] = useState('');
  const [compliance, setCompliance] = useState(option.compliance);
  const [error, setError] = useState('');
  const cost = optionCost(data, option.id);
  const diff = cost - element.costAllowance;
  const tier = routeForCost(diff);
  const project = data.projects[element.projectId];

  const create = (submit: boolean) => {
    try {
      const d = createDecision({ projectId: element.projectId, elementId: element.id, optionId: option.id, notes, complianceNotes: compliance }, actor);
      if (submit) {
        const submitted = submitDecision(d.id, actor);
        toast.success(`${d.id} submitted`, submitted.status === 'Escalated' ? 'Escalated to the Client Project Director.' : 'Sent to the Client Project Manager for approval.');
      } else {
        toast.success(`${d.id} created`, 'Saved as Proposed. Submit it when ready.');
      }
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The decision could not be created.');
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Create decision"
      description={`${element.id} · ${element.name}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={() => create(false)}>
            Save as proposed
          </Button>
          <Button onClick={() => create(true)}>Create and submit</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Callout tone="danger">{error}</Callout>}
        <div className="grid grid-cols-1 gap-3 rounded-lg bg-ink-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-ink-500">Selected option</p>
            <p className="font-medium text-ink-900">
              Option {option.code} · {option.name}
            </p>
            <p className="text-xs text-ink-500">{option.specRef}</p>
          </div>
          <div>
            <p className="text-xs text-ink-500">Room · model revision</p>
            <p className="font-medium text-ink-900">
              {data.rooms[element.roomId]?.name} · {data.revisions[project.currentRevisionId]?.code}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-500">Cost against allowance</p>
            <p className="tabular font-medium text-ink-900">
              {gbp(cost)} vs {gbp(element.costAllowance)} (<CostDelta value={diff} />)
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-500">Approval route</p>
            <p className="font-medium text-ink-900">{AUTHORITY_LABEL[tier]}</p>
            {tier === 'client-director' && <p className="text-xs text-[#4a2fb8]">Escalates automatically on submission</p>}
          </div>
        </div>
        <Textarea label="Design notes" placeholder="Rationale, coordination notes or client preferences." value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        <Textarea label="Compliance notes" value={compliance} onChange={(e) => setCompliance(e.target.value)} rows={2} />
      </div>
    </Modal>
  );
}
