// Shared frontend state for every non-authentication module. Persisted to localStorage so the multi-role demo
// survives logging out and back in as another role. Nothing here is written to Firebase.
import { createStore, type StateCreator, type StoreApi } from 'zustand/vanilla';
import { persist } from 'zustand/middleware';
import { useStore } from 'zustand';
import { createSeed, SYSTEM_ACTOR } from '../data/seed';
import {
  AUTHORITY_LABEL,
  CLIENT_PM_LIMIT,
  checkApprovalAuthority,
  requiresApprovalComment,
  routeForCost,
} from '../domain/approval';
import { addWorkingDays } from '../domain/dates';
import { applyDriftGuard, compareRevisionStates } from '../domain/drift';
import { receiptFingerprint } from '../domain/receipt';
import { decisionCost, decisionForElement, optionCost } from '../domain/selectors';
import type {
  ActivityEvent,
  ActivityType,
  Actor,
  AppData,
  Decision,
  DriftSummary,
  HistoryEntry,
  ProcurementExport,
  Receipt,
  Role,
} from '../domain/types';

export interface CreateDecisionInput {
  projectId: string;
  elementId: string;
  optionId: string;
  notes?: string;
  complianceNotes?: string;
}

export interface AppState {
  data: AppData;
  createDecision(input: CreateDecisionInput, actor: Actor): Decision;
  updateDecision(id: string, patch: { optionId?: string; notes?: string; complianceNotes?: string }, actor: Actor): void;
  submitDecision(id: string, actor: Actor): Decision;
  approveDecision(id: string, actor: Actor, comment?: string): Receipt;
  rejectDecision(id: string, actor: Actor, reason: string): void;
  /**
   * Records the Client Project Director's response to an escalated decision. The Director is a demonstration
   * persona without a login, so a Client Approver records the response; the approval is made in the Director's
   * name and authority. Returns the receipt when approved.
   */
  recordDirectorDecision(id: string, outcome: 'approve' | 'reject', note: string, actor: Actor): Receipt | undefined;
  requestChanges(id: string, actor: Actor, comment: string): void;
  addComment(id: string, actor: Actor, text: string): void;
  simulateRevision(projectId: string, actor: Actor): DriftSummary;
  markEventsRead(ids: string[] | 'all', userId: string, role: Role): void;
  recordExport(entry: Omit<ProcurementExport, 'id' | 'at'>): void;
  resetDemo(): void;
}

const EDITABLE = new Set(['Proposed', 'Rejected', 'Re-opened']);
let idCounter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++idCounter).toString(36)}`;
const gbp = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

function nextNumber(ids: string[], prefix: string, pad: number): string {
  const max = ids
    .filter((id) => id.startsWith(prefix))
    .map((id) => parseInt(id.slice(prefix.length), 10))
    .filter((n) => !Number.isNaN(n))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

const initializer: StateCreator<AppState> = (set, get) => {
  const data = () => get().data;
  const commit = (next: Partial<AppData>) => set((s) => ({ data: { ...s.data, ...next } }));
  const now = () => new Date().toISOString();

  const require = (id: string): Decision => {
    const decision = data().decisions[id];
    if (!decision) throw new Error(`Decision ${id} was not found.`);
    return decision;
  };

  const requireRole = (actor: Actor, roles: Role[], message: string) => {
    if (!roles.includes(actor.role as Role)) throw new Error(message);
  };

  const historyEntry = (actor: Actor, partial: Omit<HistoryEntry, 'id' | 'at' | 'actor'>, at = now()): HistoryEntry => ({
    id: uid('h'),
    at,
    actor,
    ...partial,
  });

  const makeEvent = (
    type: ActivityType,
    projectId: string,
    title: string,
    detail: string,
    actor: string,
    audience: Role[],
    decisionId?: string,
    at = now(),
  ): ActivityEvent => ({ id: uid('ev'), type, projectId, decisionId, title, detail, actor, at, audience, readBy: [] });

  const saveDecision = (decision: Decision, events: ActivityEvent[] = [], extra: Partial<AppData> = {}) => {
    commit({
      ...extra,
      decisions: { ...data().decisions, [decision.id]: decision },
      events: [...events, ...data().events],
    });
  };

  /** Approves a decision and issues its receipt; callers check authority and the cost note first. */
  const issueApproval = (decision: Decision, approver: Actor, note: string): Receipt => {
    const d = data();
    const cost = decisionCost(d, decision);
    const element = d.elements[decision.elementId];
    const option = d.options[decision.selectedOptionId];
    const project = d.projects[decision.projectId];
    const at = now();
    const receiptBase = {
      id: nextNumber(Object.keys(d.receipts), `RCPT-${project.code}-`, 4),
      decisionId: decision.id,
      projectId: project.id,
      roomId: decision.roomId,
      elementId: element.id,
      optionId: option.id,
      optionName: option.name,
      product: option.product,
      manufacturer: option.manufacturer,
      specRef: option.specRef,
      specification: option.specification,
      quantity: element.quantity,
      unit: element.unit,
      costAllowance: cost.allowance,
      approvedCost: cost.selected,
      costDifference: cost.difference,
      approverName: approver.name,
      approverAuthority: AUTHORITY_LABEL[decision.authority],
      approvedAt: at,
      revisionId: decision.revisionId,
    };
    const receipt: Receipt = { ...receiptBase, status: 'Valid', fingerprint: receiptFingerprint(receiptBase) };
    const next: Decision = {
      ...decision,
      status: 'Approved',
      approvedAt: at,
      approvedBy: approver,
      verifiedRevisionId: undefined,
      reopen: undefined,
      updatedAt: at,
      receiptIds: [...decision.receiptIds, receipt.id],
      history: [
        ...decision.history,
        historyEntry(approver, { action: 'approved', fromStatus: decision.status, toStatus: 'Approved', revisionId: decision.revisionId, note }, at),
      ],
    };
    saveDecision(
      next,
      [
        makeEvent('procurement', project.id, 'Procurement schedule updated', `${element.id} ${element.name} (${option.name}) added to the approved procurement schedule.`, 'Procurement schedule', ['contractor'], decision.id, at),
        makeEvent('approved', project.id, `${decision.id} approved`, `${element.name} approved by ${approver.name}. Receipt ${receipt.id} issued.`, approver.name, ['designer', 'contractor', 'client'], decision.id, at),
      ],
      { receipts: { ...d.receipts, [receipt.id]: receipt } },
    );
    return receipt;
  };

  const saveRejection = (decision: Decision, approver: Actor, reason: string) => {
    const at = now();
    saveDecision(
      {
        ...decision,
        status: 'Rejected',
        updatedAt: at,
        history: [...decision.history, historyEntry(approver, { action: 'rejected', fromStatus: decision.status, toStatus: 'Rejected', revisionId: decision.revisionId, note: reason }, at)],
      },
      [makeEvent('rejected', decision.projectId, `${decision.id} rejected`, reason, approver.name, ['designer', 'client'], decision.id, at)],
    );
  };

  const assertClientAction = (decision: Decision, actor: Actor) => {
    const check = checkApprovalAuthority(actor.role as Role, {
      status: decision.status,
      authority: decision.authority,
      costDifference: decisionCost(data(), decision).difference,
    });
    if (!check.allowed) throw new Error(check.reason);
  };

  return {
    data: createSeed(),

    createDecision(input, actor) {
      requireRole(actor, ['designer'], 'Only Designers can create decisions.');
      const d = data();
      const element = d.elements[input.elementId];
      const project = d.projects[input.projectId];
      if (!element || !project || element.projectId !== project.id) throw new Error('Choose a valid element for this project.');
      if (!element.optionIds.includes(input.optionId)) throw new Error('Choose one of the available options for this element.');
      const existing = decisionForElement(d, element.id);
      if (existing) throw new Error(`A decision already exists for ${element.id} (${existing.id}).`);

      const id = nextNumber(Object.keys(d.decisions), `DEC-${project.code}-`, 3);
      const at = now();
      const decisionByElement = new Map(Object.values(d.decisions).map((x) => [x.elementId, x.id]));
      const diff = optionCost(d, input.optionId) - element.costAllowance;
      const decision: Decision = {
        id,
        projectId: project.id,
        roomId: element.roomId,
        elementId: element.id,
        title: element.name,
        optionIds: element.optionIds,
        selectedOptionId: input.optionId,
        costAllowance: element.costAllowance,
        authority: routeForCost(diff),
        revisionId: project.currentRevisionId,
        status: 'Proposed',
        createdBy: actor,
        createdAt: at,
        updatedAt: at,
        notes: input.notes?.trim() || undefined,
        complianceNotes: input.complianceNotes?.trim() || undefined,
        dependsOn: element.dependsOn.map((e) => decisionByElement.get(e)).filter((x): x is string => !!x),
        receiptIds: [],
        history: [
          historyEntry(
            actor,
            {
              action: 'created',
              toStatus: 'Proposed',
              revisionId: project.currentRevisionId,
              note: `Decision created for ${element.name} with ${d.options[input.optionId].name} (${gbp(diff)} against allowance).`,
            },
            at,
          ),
        ],
      };
      saveDecision(decision, [
        makeEvent('created', project.id, `${id} created`, `${element.name} (${element.id}) drafted with ${d.options[input.optionId].name}.`, actor.name, ['designer'], id, at),
      ]);
      return decision;
    },

    updateDecision(id, patch, actor) {
      requireRole(actor, ['designer'], 'Only Designers can edit decisions.');
      const decision = require(id);
      if (decision.status === 'Approved') {
        throw new Error('Approved decisions are locked. A model revision that changes the element will reopen it automatically.');
      }
      if (!EDITABLE.has(decision.status)) throw new Error('Submitted decisions are locked while they await approval.');
      const d = data();
      const history = [...decision.history];
      let next: Decision = { ...decision, updatedAt: now() };

      if (patch.optionId && patch.optionId !== decision.selectedOptionId) {
        if (!decision.optionIds.includes(patch.optionId)) throw new Error('Choose one of the available options.');
        const from = d.options[decision.selectedOptionId];
        const to = d.options[patch.optionId];
        const diff = optionCost(d, to.id) - decision.costAllowance;
        next = { ...next, selectedOptionId: to.id, authority: routeForCost(diff) };
        history.push(historyEntry(actor, { action: 'updated', note: `Selected option changed from ${from.name} to ${to.name} (${gbp(diff)} against allowance).` }));
      }
      if (patch.notes !== undefined && patch.notes.trim() !== (decision.notes ?? '')) {
        next.notes = patch.notes.trim() || undefined;
        history.push(historyEntry(actor, { action: 'updated', note: 'Design notes updated.' }));
      }
      if (patch.complianceNotes !== undefined && patch.complianceNotes.trim() !== (decision.complianceNotes ?? '')) {
        next.complianceNotes = patch.complianceNotes.trim() || undefined;
        history.push(historyEntry(actor, { action: 'updated', note: 'Compliance notes updated.' }));
      }
      saveDecision({ ...next, history });
    },

    submitDecision(id, actor) {
      requireRole(actor, ['designer'], 'Only Designers can submit decisions for approval.');
      const decision = require(id);
      if (!EDITABLE.has(decision.status)) throw new Error(`${decision.id} is ${decision.status} and cannot be submitted.`);
      const d = data();
      const project = d.projects[decision.projectId];
      const element = d.elements[decision.elementId];
      const diff = decisionCost(d, decision).difference;
      const authority = routeForCost(diff);
      const at = now();
      const resubmission = !!decision.submittedAt || decision.status !== 'Proposed';
      const history = [
        ...decision.history,
        historyEntry(
          actor,
          {
            action: resubmission ? 'resubmitted' : 'submitted',
            fromStatus: decision.status,
            toStatus: 'Pending',
            revisionId: project.currentRevisionId,
            note: `${resubmission ? 'Resubmitted' : 'Submitted'} for approval against ${d.revisions[project.currentRevisionId].code}.`,
          },
          at,
        ),
      ];
      const events = [
        makeEvent('submitted', project.id, `${decision.id} ${resubmission ? 'resubmitted' : 'submitted'} for approval`, `${element.name} (${element.id}) awaits client review.`, actor.name, ['client', 'designer'], decision.id, at),
      ];
      let status: Decision['status'] = 'Pending';
      if (authority === 'client-director') {
        status = 'Escalated';
        const note = `Cost difference ${gbp(diff)} exceeds the ${gbp(CLIENT_PM_LIMIT)} Client Project Manager limit. Routed to ${project.team.clientDirector}, Client Project Director.`;
        history.push(historyEntry(SYSTEM_ACTOR, { action: 'escalated', fromStatus: 'Pending', toStatus: 'Escalated', revisionId: project.currentRevisionId, note }, at));
        events.unshift(makeEvent('escalated', project.id, `${decision.id} escalated to Client Project Director`, note, 'Approval matrix', ['client', 'designer'], decision.id, at));
      }
      const next: Decision = {
        ...decision,
        status,
        authority,
        revisionId: project.currentRevisionId,
        submittedAt: at,
        dueAt: addWorkingDays(at, 5),
        changesRequested: false,
        updatedAt: at,
        history,
      };
      saveDecision(next, events);
      return next;
    },

    approveDecision(id, actor, comment) {
      const decision = require(id);
      assertClientAction(decision, actor);
      if (requiresApprovalComment(decisionCost(data(), decision).difference) && !comment?.trim()) {
        throw new Error('A cost note is required to approve a decision that is over allowance.');
      }
      return issueApproval(decision, actor, comment?.trim() || 'Approved.');
    },

    rejectDecision(id, actor, reason) {
      const decision = require(id);
      assertClientAction(decision, actor);
      if (!reason.trim()) throw new Error('Give a reason for rejecting this decision.');
      saveRejection(decision, actor, reason.trim());
    },

    recordDirectorDecision(id, outcome, note, actor) {
      requireRole(actor, ['client'], 'Only Client Approvers can record the Client Project Director’s response.');
      const decision = require(id);
      if (decision.status !== 'Escalated') {
        throw new Error(`${decision.id} is ${decision.status}. Only escalated decisions are decided by the Client Project Director.`);
      }
      if (!note.trim()) throw new Error('Enter the Director’s note before recording the response.');
      const project = data().projects[decision.projectId];
      const director: Actor = {
        id: `director-${project.id}`,
        name: project.team.clientDirector,
        role: 'client',
        title: `${AUTHORITY_LABEL['client-director']}, ${project.client}`,
      };
      const recorded = `${note.trim()} (Director’s response recorded by ${actor.name} in this demonstration.)`;
      if (outcome === 'approve') return issueApproval(decision, director, recorded);
      saveRejection(decision, director, recorded);
      return undefined;
    },

    requestChanges(id, actor, comment) {
      const decision = require(id);
      assertClientAction(decision, actor);
      if (!comment.trim()) throw new Error('Describe the changes you need.');
      const at = now();
      saveDecision(
        {
          ...decision,
          status: 'Proposed',
          changesRequested: true,
          updatedAt: at,
          history: [
            ...decision.history,
            historyEntry(actor, { action: 'changes-requested', fromStatus: decision.status, toStatus: 'Proposed', revisionId: decision.revisionId, note: comment.trim() }, at),
          ],
        },
        [makeEvent('changes-requested', decision.projectId, `Changes requested on ${decision.id}`, comment.trim(), actor.name, ['designer', 'client'], decision.id, at)],
      );
    },

    addComment(id, actor, text) {
      requireRole(actor, ['designer', 'client'], 'Only Designers and Client Approvers can comment on decisions.');
      if (!text.trim()) throw new Error('Write a comment first.');
      const decision = require(id);
      const at = now();
      saveDecision(
        { ...decision, history: [...decision.history, historyEntry(actor, { action: 'comment', note: text.trim() }, at)] },
        [makeEvent('comment', decision.projectId, `Comment on ${decision.id}`, text.trim(), actor.name, ['designer', 'client'], decision.id, at)],
      );
    },

    simulateRevision(projectId, actor) {
      requireRole(actor, ['designer'], 'Only Designers can upload model revisions.');
      const d = data();
      const project = d.projects[projectId];
      if (!project?.incomingRevisionId) throw new Error('There is no incoming revision to process for this project.');
      const previous = d.revisions[project.currentRevisionId];
      const incoming = d.revisions[project.incomingRevisionId];
      const at = now();
      const comparison = compareRevisionStates(previous.elementStates, incoming.elementStates);
      const projectDecisions = Object.values(d.decisions).filter((x) => x.projectId === projectId);
      const result = applyDriftGuard(projectDecisions, comparison, incoming.elementStates, {
        toRevisionId: incoming.id,
        revisionCode: incoming.code,
        at,
        actor: SYSTEM_ACTOR,
        optionName: (id) => d.options[id]?.name ?? id,
      });

      const decisions = { ...d.decisions };
      const receipts = { ...d.receipts };
      for (const updated of result.decisions) {
        const original = d.decisions[updated.id];
        const isReopened = result.reopenedDecisionIds.includes(updated.id);
        decisions[updated.id] = isReopened ? { ...updated, dueAt: undefined, approvedAt: undefined, approvedBy: undefined } : updated;
        if (isReopened && original.status === 'Approved') {
          for (const rid of original.receiptIds) {
            if (receipts[rid]?.status === 'Valid') {
              receipts[rid] = {
                ...receipts[rid],
                status: 'Superseded',
                supersededAt: at,
                supersededReason: `Element ${original.elementId} changed in ${incoming.code}; approval reopened by the Revision-Drift Guard.`,
              };
            }
          }
        }
      }

      const summary: DriftSummary = {
        fromRevisionId: previous.id,
        toRevisionId: incoming.id,
        changed: comparison.changed,
        unchanged: comparison.unchanged,
        reopenedDecisionIds: result.reopenedDecisionIds,
        retainedDecisionIds: result.retainedDecisionIds,
        processedAt: at,
      };

      // Newest-first feed: the revision upload, then each reopened approval, then the procurement impact.
      const events: ActivityEvent[] = [
        makeEvent('revision', projectId, `${incoming.code} uploaded — ${incoming.label}`, `${comparison.changed.length} changed element(s), ${comparison.unchanged.length} unchanged; ${result.reopenedDecisionIds.length} approval(s) re-opened, ${result.retainedDecisionIds.length} retained.`, actor.name, ['designer', 'client', 'contractor'], undefined, at),
      ];
      for (const id of result.reopenedDecisionIds) {
        const x = decisions[id];
        const el = d.elements[x.elementId];
        events.push(
          makeEvent('reopened', projectId, `${id} re-opened by Revision-Drift Guard`, `${el.name} (${el.id}) changed in ${incoming.code}: ${d.options[x.reopen!.fromOptionId].name} → ${d.options[x.reopen!.toOptionId].name}. Re-approval required.`, 'Revision-Drift Guard', ['designer', 'client', 'contractor'], id, at),
        );
      }
      const withdrawn = result.reopenedDecisionIds.filter((id) => d.decisions[id].status === 'Approved');
      if (withdrawn.length) {
        events.push(
          makeEvent('procurement', projectId, 'Procurement schedule updated', `${withdrawn.length} item(s) withdrawn from the approved schedule pending re-approval: ${withdrawn.join(', ')}.`, 'Procurement schedule', ['contractor'], undefined, at),
        );
      }

      commit({
        decisions,
        receipts,
        revisions: {
          ...d.revisions,
          [previous.id]: { ...previous, status: 'Superseded' },
          [incoming.id]: { ...incoming, status: 'Current', issuedAt: at, issuedBy: `${actor.name}`, drift: summary },
        },
        projects: { ...d.projects, [projectId]: { ...project, currentRevisionId: incoming.id, incomingRevisionId: undefined } },
        events: [...events, ...d.events],
      });
      return summary;
    },

    markEventsRead(ids, userId, role) {
      const set = ids === 'all' ? null : new Set(ids);
      commit({
        events: data().events.map((e) =>
          e.audience.includes(role) && (!set || set.has(e.id)) && !e.readBy.includes(userId) && !e.readBy.includes('*')
            ? { ...e, readBy: [...e.readBy, userId] }
            : e,
        ),
      });
    },

    recordExport(entry) {
      commit({ exports: [{ ...entry, id: uid('exp'), at: now() }, ...data().exports] });
    },

    resetDemo() {
      set({ data: createSeed() });
    },
  };
};

export const DEMO_STORAGE_KEY = 'immersispec.demo-data.v1';
const DATA_VERSION = 1;

export function createAppStore(options: { persistKey?: string } = {}): StoreApi<AppState> {
  if (options.persistKey) {
    return createStore<AppState>()(
      persist(initializer, {
        name: options.persistKey,
        version: DATA_VERSION,
        partialize: (state) => ({ data: state.data }),
        migrate: () => ({ data: createSeed() }),
      }),
    ) as unknown as StoreApi<AppState>;
  }
  return createStore<AppState>()(initializer);
}

export const appStore = createAppStore({ persistKey: DEMO_STORAGE_KEY });

export function useApp<T>(selector: (state: AppState) => T): T {
  return useStore(appStore, selector);
}
