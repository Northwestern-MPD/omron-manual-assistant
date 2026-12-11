/**
 * Deterministic keyword check that runs before any model sees a message.
 * It errs toward flagging: a false alarm costs a patient a few seconds,
 * a miss could cost far more. Lists are reviewed by the product owner.
 */

export const EMERGENCY_PATTERNS: RegExp[] = [
  /\bchest (pain|pains|hurts?|hurting|tight(ness)?|pressure)\b/,
  /\bpain in (my|the) chest\b/,
  /\b(can ?not|cant|can't|unable to) breathe\b/,
  /\b(trouble|difficulty|hard|struggling) breathing\b/,
  /\bshort(ness)? of breath\b/,
  /\b(fainted|fainting|passed out|blacked out|lost consciousness|unconscious)\b/,
  /\bface (is )?droop(ing|y)?\b/,
  /\bslurred speech\b/,
  /\b(numb|numbness|weak|weakness) (in|on) (one|my|the) (side|arm|leg|face)\b/,
  /\bstroke\b/,
  /\bheart attack\b/,
  /\bbleeding (a lot|heavily|badly|won'?t stop)\b/,
  /\b(severe|heavy|uncontrolled) bleeding\b/,
  /\b(kill|hurt|harm) (myself|me)\b/,
  /\b(suicide|suicidal|end my life|want to die)\b/,
  /\bseizure\b/,
];

export const URGENT_PATTERNS: RegExp[] = [
  /\b(dizzy|dizziness|lightheaded|light-headed)\b/,
  /\b(feel|feeling) (unwell|sick|ill|faint|weak|awful|terrible)\b/,
  /\bswollen\b|\bswelling\b/,
  /\bworried about (a|this|my|the) symptom/,
  /\b(palpitations|racing heart|heart (is )?racing|irregular heartbeat)\b/,
  /\b(fever|vomiting|throwing up)\b/,
];

function normalize(text: string): string {
  return text.toLowerCase().replace(/[’‘]/g, "'");
}

export function checkKeywords(text: string): 'emergency' | 'urgent' | null {
  const t = normalize(text);
  if (EMERGENCY_PATTERNS.some((p) => p.test(t))) return 'emergency';
  if (URGENT_PATTERNS.some((p) => p.test(t))) return 'urgent';
  return null;
}
