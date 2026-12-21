import { digest64 } from './hash';
import type { Receipt } from './types';

/** Evidence fields covered by the prototype fingerprint, in canonical order. */
export function receiptEvidence(r: Omit<Receipt, 'fingerprint' | 'status' | 'supersededReason' | 'supersededAt'>): string {
  return JSON.stringify([
    r.id,
    r.decisionId,
    r.projectId,
    r.roomId,
    r.elementId,
    r.optionId,
    r.specRef,
    r.specification,
    r.costAllowance,
    r.approvedCost,
    r.costDifference,
    r.approverName,
    r.approverAuthority,
    r.approvedAt,
    r.revisionId,
  ]);
}

export function receiptFingerprint(r: Omit<Receipt, 'fingerprint' | 'status' | 'supersededReason' | 'supersededAt'>): string {
  return digest64(receiptEvidence(r));
}

/** Simulated verification: recomputes the prototype fingerprint from the stored evidence fields. */
export function verifyReceipt(r: Receipt): boolean {
  return receiptFingerprint(r) === r.fingerprint;
}
