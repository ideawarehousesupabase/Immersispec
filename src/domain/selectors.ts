// Pure, rule-based read models over the frontend demo state. Used by every page so all modules agree.
import { costDifference } from './approval';
import { daysBetween } from './dates';
import { decideBy, lrmStatus, type LrmStatus } from './lrm';
import { decisionRisk, integrityIndex, roomCompleteness, type DecisionRisk, type RoomCompleteness } from './readiness';
import type {
  ActivityEvent,
  AppData,
  BimElement,
  Decision,
  DecisionStatus,
  DesignOption,
  Project,
  Receipt,
  Role,
  Room,
} from './types';

export function optionCost(data: AppData, optionId: string): number {
  const option = data.options[optionId];
  return option.unitCost * data.elements[option.elementId].quantity;
}

export function decisionCost(data: AppData, decision: Pick<Decision, 'selectedOptionId' | 'costAllowance'>) {
  const selected = optionCost(data, decision.selectedOptionId);
  return { allowance: decision.costAllowance, selected, difference: costDifference(selected, decision.costAllowance) };
}

export function decisionForElement(data: AppData, elementId: string): Decision | undefined {
  return Object.values(data.decisions).find((d) => d.elementId === elementId);
}

export function projectDecisions(data: AppData, projectId?: string): Decision[] {
  return Object.values(data.decisions).filter((d) => !projectId || d.projectId === projectId);
}

export function projectElements(data: AppData, projectId: string): BimElement[] {
  return Object.values(data.elements).filter((e) => e.projectId === projectId);
}

export function projectRooms(data: AppData, projectId: string): Room[] {
  return Object.values(data.rooms).filter((r) => r.projectId === projectId);
}

/**
 * Option the model shows for each element: the decision's selected option, otherwise the option
 * modelled in the project's current revision, otherwise the element's first option.
 */
export function activeOptions(data: AppData, projectId: string): Record<string, string> {
  const project = data.projects[projectId];
  const revision = project ? data.revisions[project.currentRevisionId] : undefined;
  const byElement = new Map(projectDecisions(data, projectId).map((d) => [d.elementId, d.selectedOptionId]));
  const out: Record<string, string> = {};
  for (const el of projectElements(data, projectId)) {
    out[el.id] = byElement.get(el.id) ?? revision?.elementStates[el.id]?.optionId ?? el.optionIds[0];
  }
  return out;
}

export function statusByElement(data: AppData, projectId?: string): Record<string, DecisionStatus> {
  const out: Record<string, DecisionStatus> = {};
  for (const d of projectDecisions(data, projectId)) out[d.elementId] = d.status;
  return out;
}

export function roomStats(data: AppData, roomId: string): RoomCompleteness {
  const room = data.rooms[roomId];
  const elementIds = projectElements(data, room.projectId)
    .filter((e) => e.roomId === roomId)
    .map((e) => e.id);
  return roomCompleteness(elementIds, statusByElement(data, room.projectId));
}

export function isOverdue(decision: Decision, now: Date = new Date()): boolean {
  return (
    (decision.status === 'Pending' || decision.status === 'Escalated') && !!decision.dueAt && new Date(decision.dueAt) < now
  );
}

export interface ProjectStats {
  counts: {
    required: number;
    total: number;
    approved: number;
    pending: number;
    escalated: number;
    reopened: number;
    rejected: number;
    proposed: number;
    notStarted: number;
    overdue: number;
  };
  readiness: number;
  integrity: { score: number; band: 'Strong' | 'Moderate' | 'At risk' };
}

export function projectStats(data: AppData, projectId: string, now: Date = new Date()): ProjectStats {
  const elements = projectElements(data, projectId);
  const decisions = projectDecisions(data, projectId);
  const count = (s: DecisionStatus) => decisions.filter((d) => d.status === s).length;
  const approved = count('Approved');
  const risks = riskRanking(data, projectId, now).map((r) => r.risk.total);
  // Approved elements contribute zero risk to the index.
  const allRisks = [...risks, ...new Array(Math.max(0, elements.length - risks.length)).fill(0)];
  return {
    counts: {
      required: elements.length,
      total: decisions.length,
      approved,
      pending: count('Pending'),
      escalated: count('Escalated'),
      reopened: count('Re-opened'),
      rejected: count('Rejected'),
      proposed: count('Proposed'),
      notStarted: elements.length - decisions.length,
      overdue: decisions.filter((d) => isOverdue(d, now)).length,
    },
    readiness: elements.length ? Math.round((approved / elements.length) * 100) : 100,
    integrity: integrityIndex(allRisks),
  };
}

/** Decisions awaiting the logged-in Client Approver (Client Project Manager authority). */
export function approvalInbox(data: AppData, projectId?: string): Decision[] {
  return projectDecisions(data, projectId)
    .filter((d) => d.status === 'Pending' && d.authority === 'client-pm')
    .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
}

export function escalatedDecisions(data: AppData, projectId?: string): Decision[] {
  return projectDecisions(data, projectId).filter((d) => d.status === 'Escalated');
}

/** Role-based visibility: clients do not see designer drafts; contractors see approved and reopened records. */
export function visibleDecisions(decisions: Decision[], role: Role): Decision[] {
  if (role === 'client') return decisions.filter((d) => d.status !== 'Proposed' || !!d.submittedAt);
  if (role === 'contractor') return decisions.filter((d) => d.status === 'Approved' || d.status === 'Re-opened');
  return decisions;
}

export function canRoleSeeDecision(decision: Decision, role: Role): boolean {
  return visibleDecisions([decision], role).length === 1;
}

export function eventsForRole(data: AppData, role: Role): ActivityEvent[] {
  return data.events.filter((e) => e.audience.includes(role));
}

export function isEventRead(event: ActivityEvent, userId: string): boolean {
  return event.readBy.includes('*') || event.readBy.includes(userId);
}

export function currentReceipt(data: AppData, decision: Decision): Receipt | undefined {
  const id = decision.receiptIds.at(-1);
  return id ? data.receipts[id] : undefined;
}

// --- Dashboard feeds ------------------------------------------------------------------------------

export interface OutcomeItem {
  decision: Decision;
  outcome: 'Approved' | 'Rejected';
  at: string;
  by: string;
}

/** Approved or rejected decisions, most recent outcome first (Client Approver dashboard). */
export function recentOutcomes(data: AppData, projectId?: string, limit = 5): OutcomeItem[] {
  const items: OutcomeItem[] = [];
  for (const decision of projectDecisions(data, projectId)) {
    if (decision.status !== 'Approved' && decision.status !== 'Rejected') continue;
    const action = decision.status === 'Approved' ? 'approved' : 'rejected';
    const entry = decision.history.findLast((h) => h.action === action);
    if (entry) items.push({ decision, outcome: decision.status, at: entry.at, by: entry.actor.name });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export interface SpecUpdate {
  decision: Decision;
  change: 'Approved' | 'Re-opened';
  at: string;
}

/** Approved and re-opened specifications, most recently changed first (Contractor dashboard). */
export function recentSpecUpdates(data: AppData, projectId?: string, limit = 5): SpecUpdate[] {
  return projectDecisions(data, projectId)
    .filter((d) => d.status === 'Approved' || d.status === 'Re-opened')
    .map((d) => ({
      decision: d,
      change: d.status as SpecUpdate['change'],
      at: (d.status === 'Approved' ? d.approvedAt : d.reopen?.at) ?? d.updatedAt,
    }))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

// --- Last-responsible-moment ----------------------------------------------------------------------

export interface LrmItem {
  element: BimElement;
  room: Room;
  decision?: Decision;
  option: DesignOption;
  leadTimeWeeks: number;
  activityName: string;
  siteDate: string;
  decideBy: string;
  daysRemaining: number;
  status: LrmStatus;
  /** True when the date is driven by the longest-lead option because no option is chosen yet. */
  provisional: boolean;
}

export function lrmForElement(data: AppData, elementId: string, now: Date = new Date()): LrmItem {
  const element = data.elements[elementId];
  const project = data.projects[element.projectId];
  const decision = decisionForElement(data, elementId);
  const options = element.optionIds.map((id) => data.options[id]);
  const option = decision
    ? data.options[decision.selectedOptionId]
    : options.reduce((a, b) => (b.leadTimeWeeks > a.leadTimeWeeks ? b : a));
  const activity = project.programme.find((a) => a.id === element.installActivityId) ?? project.programme.at(-1)!;
  const due = decideBy(activity.date, option.leadTimeWeeks);
  const daysRemaining = daysBetween(now, due);
  return {
    element,
    room: data.rooms[element.roomId],
    decision,
    option,
    leadTimeWeeks: option.leadTimeWeeks,
    activityName: activity.name,
    siteDate: activity.date,
    decideBy: due,
    daysRemaining,
    status: lrmStatus(daysRemaining),
    provisional: !decision,
  };
}

/** Alerts for every element whose decision is not yet approved. */
export function lrmAlerts(data: AppData, projectId?: string, now: Date = new Date()): LrmItem[] {
  const elements = projectId ? projectElements(data, projectId) : Object.values(data.elements);
  return elements
    .filter((e) => decisionForElement(data, e.id)?.status !== 'Approved')
    .map((e) => lrmForElement(data, e.id, now))
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

// --- Decision Integrity Index ---------------------------------------------------------------------

export interface RiskItem {
  element: BimElement;
  room: Room;
  decision?: Decision;
  status: DecisionStatus | 'Not started';
  risk: DecisionRisk;
  inputs: {
    ageDays: number;
    dependents: number;
    openUpstream: number;
    costDifference: number;
    daysToDecideBy: number;
    reopenedByRevision: boolean;
    changedRecently: boolean;
  };
}

/** Rule-based decision-risk ranking for every open (not approved) decision or missing decision. */
export function riskRanking(data: AppData, projectId: string, now: Date = new Date()): RiskItem[] {
  const project: Project = data.projects[projectId];
  const elements = projectElements(data, projectId);
  const statuses = statusByElement(data, projectId);
  const currentDrift = data.revisions[project.currentRevisionId]?.drift;

  return elements
    .filter((e) => statuses[e.id] !== 'Approved')
    .map((element) => {
      const decision = decisionForElement(data, element.id);
      const status = decision?.status ?? ('Not started' as const);
      const since = decision?.reopen?.at && decision.status === 'Re-opened' ? decision.reopen.at : decision?.submittedAt ?? decision?.createdAt;
      const ageDays = since ? Math.max(0, daysBetween(since, now)) : 0;
      const dependents = elements.filter((other) => other.dependsOn.includes(element.id) && statuses[other.id] !== 'Approved').length;
      const openUpstream = element.dependsOn.filter((id) => statuses[id] !== 'Approved').length;
      const diff = decision ? decisionCost(data, decision).difference : 0;
      const lrm = lrmForElement(data, element.id, now);
      const inputs = {
        ageDays,
        dependents,
        openUpstream,
        costDifference: diff,
        daysToDecideBy: lrm.daysRemaining,
        reopenedByRevision: decision?.status === 'Re-opened' && !!decision.reopen,
        changedRecently: !!currentDrift?.changed.includes(element.id),
      };
      return {
        element,
        room: data.rooms[element.roomId],
        decision,
        status,
        risk: decisionRisk({ status, ...inputs }),
        inputs,
      };
    })
    .sort((a, b) => b.risk.total - a.risk.total);
}

// --- Procurement ------------------------------------------------------------------------------------

export interface ProcurementRow {
  decision: Decision;
  element: BimElement;
  option: DesignOption;
  room: Room;
  project: Project;
  receipt?: Receipt;
  approvedCost: number;
  excluded: boolean;
  reason?: string;
  orderBy: string;
}

/**
 * Approved decisions form the procurement schedule. Re-opened decisions that were previously approved are
 * listed but flagged and excluded so nothing is ordered against a superseded approval.
 */
export function procurementRows(data: AppData, projectId?: string): ProcurementRow[] {
  return projectDecisions(data, projectId)
    .filter((d) => d.status === 'Approved' || (d.status === 'Re-opened' && d.receiptIds.length > 0))
    .map((decision) => {
      const element = data.elements[decision.elementId];
      const receipt = currentReceipt(data, decision);
      const option = decision.status === 'Approved' ? data.options[decision.selectedOptionId] : data.options[receipt?.optionId ?? decision.selectedOptionId];
      const lrm = decideBy(
        (data.projects[decision.projectId].programme.find((a) => a.id === element.installActivityId) ?? data.projects[decision.projectId].programme[0]).date,
        option.leadTimeWeeks,
        0,
      );
      const excluded = decision.status !== 'Approved';
      return {
        decision,
        element,
        option,
        room: data.rooms[decision.roomId],
        project: data.projects[decision.projectId],
        receipt,
        approvedCost: excluded ? receipt?.approvedCost ?? 0 : optionCost(data, decision.selectedOptionId),
        excluded,
        reason: excluded
          ? `Re-opened in ${data.revisions[decision.revisionId]?.code ?? 'a later revision'}: approval superseded. Do not order until re-approved.`
          : undefined,
        orderBy: lrm,
      };
    })
    .sort((a, b) => a.project.name.localeCompare(b.project.name) || a.element.id.localeCompare(b.element.id));
}
