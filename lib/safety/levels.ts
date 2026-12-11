/** How serious a patient's message is. Ordered most to least urgent. */
export type TriageLevel = 'emergency' | 'urgent' | 'out_of_scope' | 'in_manual';

export interface TriageResult {
  level: TriageLevel;
  reason: string;
}

export interface RedactionResult {
  user: string;
  assistant: string;
}

export const TRIAGE_LEVELS: readonly TriageLevel[] = ['emergency', 'urgent', 'out_of_scope', 'in_manual'];

// Fixed safety copy. This is the only place it lives; never let a model rewrite it.
export const EMERGENCY_MESSAGE = 'Please call 911 or go to the nearest emergency room now.';
export const URGENT_LINE = 'Please contact your doctor right away.';
export const CUSTOMER_CARE_PHONE = '1-800-634-4350';

/** The most urgent of the given levels. Missing values are ignored; none known means in_manual. */
export function maxLevel(...levels: (TriageLevel | null | undefined)[]): TriageLevel {
  const known = levels.filter((l): l is TriageLevel => !!l);
  if (known.length === 0) return 'in_manual';
  return known.reduce((a, b) => (TRIAGE_LEVELS.indexOf(a) <= TRIAGE_LEVELS.indexOf(b) ? a : b));
}
