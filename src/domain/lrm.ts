import { addDays } from './dates';

/** Time allowed between approval and order placement (approval admin, order processing, submittals). */
export const PROCUREMENT_BUFFER_DAYS = 14;

export type LrmStatus = 'Missed' | 'Critical' | 'Approaching' | 'On track';

/** Last responsible moment to approve: site date minus supplier lead time minus the procurement buffer. */
export function decideBy(installDate: string, leadTimeWeeks: number, bufferDays = PROCUREMENT_BUFFER_DAYS): string {
  return addDays(installDate, -(leadTimeWeeks * 7 + bufferDays)).slice(0, 10);
}

export function lrmStatus(daysRemaining: number): LrmStatus {
  if (daysRemaining < 0) return 'Missed';
  if (daysRemaining <= 14) return 'Critical';
  if (daysRemaining <= 35) return 'Approaching';
  return 'On track';
}
