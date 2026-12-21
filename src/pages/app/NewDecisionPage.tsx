import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Info } from 'lucide-react';
import { useApp } from '../../store/appStore';
import { useUi } from '../../store/uiStore';
import { useActor } from '../../hooks/useActor';
import { useViewerModel } from '../../hooks/useViewerModel';
import { decisionForElement, lrmForElement, optionCost, projectElements, projectRooms } from '../../domain/selectors';
import { AUTHORITY_LABEL, routeForCost } from '../../domain/approval';
import { decideBy, lrmStatus } from '../../domain/lrm';
import { daysBetween } from '../../domain/dates';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Select, Textarea } from '../../components/ui/Field';
import { Callout, EmptyState, toast } from '../../components/ui/Feedback';
import { Mono } from '../../components/ui/Badge';
import { CostDelta, LrmPill, OptionSwatch } from '../../components/app/shared';
import { OptionSnapshot } from '../../components/three/OptionSnapshot';
import { cn, formatDate, gbp } from '../../lib/format';

export default function NewDecisionPage() {
  const data = useApp((s) => s.data);
  const createDecision = useApp((s) => s.createDecision);
  const submitDecision = useApp((s) => s.submitDecision);
  const actor = useActor();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const activeProjectId = useUi((s) => s.activeProjectId);
  const setActiveProject = useUi((s) => s.setActiveProject);

  const presetElement = params.get('element');
  const preset = presetElement ? data.elements[presetElement] : undefined;
  const [projectId, setProjectId] = useState(preset?.projectId ?? activeProjectId);
  const [roomId, setRoomId] = useState(preset?.roomId ?? 'all');
  const [elementId, setElementId] = useState(preset && !decisionForElement(data, preset.id) ? preset.id : '');
  const [optionId, setOptionId] = useState('');
  const [notes, setNotes] = useState('');
  const [compliance, setCompliance] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const model = useViewerModel(projectId);

  const rooms = projectRooms(data, projectId);
  const available = useMemo(
    () => projectElements(data, projectId).filter((e) => !decisionForElement(data, e.id) && (roomId === 'all' || e.roomId === roomId)),
    [data, projectId, roomId],
  );
  const element = elementId ? data.elements[elementId] : undefined;
  const options = element ? element.optionIds.map((id) => data.options[id]) : [];
  const option = optionId ? data.options[optionId] : undefined;
  const project = data.projects[projectId];
  const lrm = element ? lrmForElement(data, element.id) : undefined;

  const pickElement = (id: string) => {
    setElementId(id);
    setOptionId('');
    setCompliance('');
    setErrors({});
  };

  const create = (submit: boolean) => {
    const next: Record<string, string> = {};
    if (!element) next.element = 'Select the BIM element this decision is for.';
    if (!option) next.option = 'Select the option to record.';
    setErrors(next);
    if (Object.keys(next).length || !element || !option) return;
    setBusy(true);
    try {
      const d = createDecision({ projectId, elementId: element.id, optionId: option.id, notes, complianceNotes: compliance || option.compliance }, actor);
      if (submit) {
        const s = submitDecision(d.id, actor);
        toast.success(`${d.id} submitted`, s.status === 'Escalated' ? 'Escalated to the Client Project Director.' : 'Sent to the Client Project Manager.');
      } else {
        toast.success(`${d.id} created`, 'Saved as Proposed.');
      }
      navigate(`/app/decisions/${d.id}`);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'The decision could not be created.' });
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={
          <Link to="/app/decisions" className="hover:text-ink-800">
            Decision register
          </Link>
        }
        title="New decision"
        description="Record a design decision against a BIM element. The decision captures the selected option, its specification and cost against allowance, the approval route and the current model revision."
        actions={
          <ButtonLink to={`/app/projects/${projectId}/review`} variant="secondary" icon={<Box className="size-4" />}>
            Choose in 3D instead
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="1. Element" description="Only elements without a decision are listed. Each element has one decision record." />
            <CardBody className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Project"
                  value={projectId}
                  onChange={(e) => {
                    setProjectId(e.target.value);
                    setActiveProject(e.target.value);
                    setRoomId('all');
                    pickElement('');
                  }}
                >
                  {Object.values(data.projects).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Room"
                  value={roomId}
                  onChange={(e) => {
                    setRoomId(e.target.value);
                    pickElement('');
                  }}
                >
                  <option value="all">All rooms</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              </div>
              {available.length === 0 ? (
                <EmptyState
                  title="Every element here already has a decision"
                  description="Open an existing decision from the register to edit or resubmit it."
                  action={<ButtonLink to="/app/decisions" variant="secondary" size="sm">Open the register</ButtonLink>}
                />
              ) : (
                <div role="radiogroup" aria-label="BIM element" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {available.map((e) => (
                    <button
                      key={e.id}
                      role="radio"
                      aria-checked={elementId === e.id}
                      onClick={() => pickElement(e.id)}
                      className={cn(
                        'rounded-lg border px-3.5 py-3 text-left transition-colors',
                        elementId === e.id ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-ink-200 hover:border-ink-300 hover:bg-ink-50',
                      )}
                    >
                      <Mono className="text-xs text-ink-500">{e.id}</Mono>
                      <p className="text-sm font-medium text-ink-900">{e.name}</p>
                      <p className="text-xs text-ink-500">
                        {data.rooms[e.roomId]?.name} · {e.category} · allowance {gbp(e.costAllowance)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
              {errors.element && <p className="text-xs font-medium text-[#b42346]">{errors.element}</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="2. Option" description={element ? `${options.length} options for ${element.name}` : 'Select an element first'} />
            <CardBody>
              {!element ? (
                <p className="text-sm text-ink-500">Options appear when an element is selected.</p>
              ) : (
                <div role="radiogroup" aria-label="Design option" className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {options.map((o) => {
                    const cost = optionCost(data, o.id);
                    const diff = cost - element.costAllowance;
                    return (
                      <button
                        key={o.id}
                        role="radio"
                        aria-checked={optionId === o.id}
                        onClick={() => {
                          setOptionId(o.id);
                          setCompliance(o.compliance);
                          setErrors((e) => ({ ...e, option: '' }));
                        }}
                        className={cn(
                          'overflow-hidden rounded-xl border text-left transition-shadow',
                          optionId === o.id ? 'border-brand-600 ring-2 ring-brand-600' : 'border-ink-200 hover:border-ink-300',
                        )}
                      >
                        {model && <OptionSnapshot model={model} elementId={element.id} optionId={o.id} alt={o.name} className="aspect-[56/38]" />}
                        <div className="p-3">
                          <p className="text-sm font-semibold text-ink-900">
                            {o.code} · {o.name}
                          </p>
                          <p className="truncate text-xs text-ink-500">{o.manufacturer}</p>
                          <p className="mt-2 flex items-baseline justify-between text-xs">
                            <span className="tabular text-ink-900">{gbp(cost)}</span>
                            <CostDelta value={diff} />
                          </p>
                          <p className="mt-0.5 text-xs text-ink-500">{o.leadTimeWeeks}-week lead time</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {errors.option && <p className="mt-2 text-xs font-medium text-[#b42346]">{errors.option}</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="3. Notes" />
            <CardBody className="space-y-4">
              <Textarea label="Design notes" placeholder="Rationale, coordination notes or client preferences." value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
              <Textarea label="Compliance notes" placeholder="Filled from the option's compliance data when an option is selected." value={compliance} onChange={(e) => setCompliance(e.target.value)} rows={2} />
            </CardBody>
          </Card>
        </div>

        <div>
          <Card className="sticky top-20">
            <CardHeader title="Decision summary" />
            <CardBody className="space-y-4">
              {errors.form && <Callout tone="danger">{errors.form}</Callout>}
              {element && option && lrm ? (
                <>
                  <div className="flex items-center gap-3">
                    <OptionSwatch option={option} size="lg" />
                    <div className="min-w-0">
                      <p className="text-xs text-ink-500">
                        <Mono>{element.id}</Mono> · {data.rooms[element.roomId]?.name}
                      </p>
                      <p className="font-semibold text-ink-950">{option.name}</p>
                      <p className="font-mono text-xs text-ink-500">{option.specRef}</p>
                    </div>
                  </div>
                  {(() => {
                    const cost = optionCost(data, option.id);
                    const diff = cost - element.costAllowance;
                    const tier = routeForCost(diff);
                    const due = decideBy(lrm.siteDate, option.leadTimeWeeks);
                    const days = daysBetween(new Date(), due);
                    return (
                      <dl className="space-y-2.5 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Allowance</dt>
                          <dd className="tabular text-ink-900">{gbp(element.costAllowance)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Selected cost</dt>
                          <dd className="tabular text-ink-900">{gbp(cost)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Difference</dt>
                          <dd>
                            <CostDelta value={diff} />
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Approver</dt>
                          <dd className="text-right text-ink-900">{AUTHORITY_LABEL[tier]}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-ink-500">Model revision</dt>
                          <dd className="text-ink-900">{data.revisions[project.currentRevisionId]?.code}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-ink-500">Decide by</dt>
                          <dd className="flex items-center gap-2 text-ink-900">
                            {formatDate(due)} <LrmPill status={lrmStatus(days)} />
                          </dd>
                        </div>
                        {tier === 'client-director' && (
                          <Callout tone="info" icon={<Info className="size-4" />}>
                            More than £5,000 over allowance: escalates to the Client Project Director on submission.
                          </Callout>
                        )}
                      </dl>
                    );
                  })()}
                </>
              ) : (
                <p className="text-sm text-ink-500">Select an element and an option to see the cost, approval route and decide-by date.</p>
              )}
              <div className="grid gap-2 pt-2">
                <Button onClick={() => create(true)} loading={busy}>
                  Create and submit for approval
                </Button>
                <Button variant="secondary" onClick={() => create(false)} disabled={busy}>
                  Save as proposed
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
