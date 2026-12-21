import type { Actor, Decision, ElementState, HistoryEntry } from './types';

export interface RevisionComparison {
  changed: string[];
  unchanged: string[];
  added: string[];
  removed: string[];
}

/** Compares two model revisions element-by-element using stable element IDs. */
export function compareRevisionStates(
  previous: Record<string, ElementState>,
  next: Record<string, ElementState>,
): RevisionComparison {
  const result: RevisionComparison = { changed: [], unchanged: [], added: [], removed: [] };
  const ids = new Set([...Object.keys(previous), ...Object.keys(next)]);
  for (const id of ids) {
    const before = previous[id];
    const after = next[id];
    if (!before) result.added.push(id);
    else if (!after) result.removed.push(id);
    else if (before.optionId === after.optionId && before.paramHash === after.paramHash) result.unchanged.push(id);
    else result.changed.push(id);
  }
  return result;
}

export interface DriftContext {
  toRevisionId: string;
  revisionCode: string;
  at: string;
  actor: Actor;
  optionName?: (optionId: string) => string;
}

export interface DriftResult {
  decisions: Decision[];
  reopenedDecisionIds: string[];
  retainedDecisionIds: string[];
}

const IN_APPROVAL = new Set(['Approved', 'Pending', 'Escalated']);

/**
 * Revision-Drift Guard: decisions linked to changed elements lose their approval and are reopened;
 * approvals on unchanged elements are retained. Pure function: inputs are not mutated.
 */
export function applyDriftGuard(
  decisions: Decision[],
  comparison: RevisionComparison,
  nextStates: Record<string, ElementState>,
  ctx: DriftContext,
): DriftResult {
  const changed = new Set([...comparison.changed, ...comparison.removed]);
  const unchanged = new Set(comparison.unchanged);
  const name = ctx.optionName ?? ((id: string) => id);
  const reopenedDecisionIds: string[] = [];
  const retainedDecisionIds: string[] = [];
  let seq = 0;
  const entry = (partial: Omit<HistoryEntry, 'id' | 'at' | 'actor'>): HistoryEntry => ({
    id: `h-${ctx.toRevisionId}-${Date.parse(ctx.at)}-${seq++}`,
    at: ctx.at,
    actor: ctx.actor,
    ...partial,
  });

  const updated = decisions.map((decision) => {
    if (changed.has(decision.elementId)) {
      const toOptionId = nextStates[decision.elementId]?.optionId ?? decision.selectedOptionId;
      const fromOptionId = decision.selectedOptionId;
      const changeText =
        fromOptionId === toOptionId
          ? `geometry or type parameters changed`
          : `${name(fromOptionId)} → ${name(toOptionId)}`;

      if (IN_APPROVAL.has(decision.status)) {
        reopenedDecisionIds.push(decision.id);
        return {
          ...decision,
          status: 'Re-opened' as const,
          revisionId: ctx.toRevisionId,
          verifiedRevisionId: undefined,
          selectedOptionId: toOptionId,
          updatedAt: ctx.at,
          reopen: { revisionId: ctx.toRevisionId, fromOptionId, toOptionId, at: ctx.at },
          history: [
            ...decision.history,
            entry({
              action: 'reopened',
              fromStatus: decision.status,
              toStatus: 'Re-opened',
              revisionId: ctx.toRevisionId,
              note: `Element ${decision.elementId} changed in ${ctx.revisionCode} (${changeText}). The ${decision.status.toLowerCase()} approval no longer matches the model and must be re-approved.`,
            }),
          ],
        };
      }

      return {
        ...decision,
        revisionId: ctx.toRevisionId,
        selectedOptionId: toOptionId,
        updatedAt: ctx.at,
        history: [
          ...decision.history,
          entry({
            action: 'revision-linked',
            revisionId: ctx.toRevisionId,
            note: `Element ${decision.elementId} changed in ${ctx.revisionCode} (${changeText}). Decision moved to ${ctx.revisionCode}.`,
          }),
        ],
      };
    }

    if (unchanged.has(decision.elementId)) {
      if (decision.status === 'Approved') {
        retainedDecisionIds.push(decision.id);
        return {
          ...decision,
          verifiedRevisionId: ctx.toRevisionId,
          history: [
            ...decision.history,
            entry({
              action: 'retained',
              revisionId: ctx.toRevisionId,
              note: `Element ${decision.elementId} verified unchanged in ${ctx.revisionCode}. Approval retained.`,
            }),
          ],
        };
      }
      return { ...decision, verifiedRevisionId: ctx.toRevisionId };
    }

    return decision;
  });

  return { decisions: updated, reopenedDecisionIds, retainedDecisionIds };
}
