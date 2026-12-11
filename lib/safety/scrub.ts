/**
 * Deterministic identifier scrub. Runs on every message before it reaches the
 * agent, and again on the Redactor's output before anything is saved.
 * It removes identifiers only; health details are the Redactor's job.
 */
import { CUSTOMER_CARE_PHONE } from './levels';

export interface ScrubContext {
  accountEmail?: string;
  accountName?: string;
}

const MONTHS =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
const DATES = [
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, // 04/12/1961
  /\b\d{4}-\d{1,2}-\d{1,2}\b/g, // 1961-04-12
  new RegExp(`\\b${MONTHS}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b`, 'gi'), // April 12, 1961
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\.?,?\\s+\\d{4}\\b`, 'gi'), // 12 April 1961
];
const ADDRESS =
  /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Z][a-z]+\s+){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Ct|Court|Way|Pl|Place|Ter|Terrace)\b\.?/g;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function scrubIdentifiers(text: string, ctx: ScrubContext = {}): string {
  let out = text;

  if (ctx.accountEmail) out = out.replace(new RegExp(escapeRegExp(ctx.accountEmail), 'gi'), '[email removed]');
  out = out.replace(EMAIL, '[email removed]');

  // Protect the customer care number, which must survive in replies.
  const keep = '\u0000CARE\u0000';
  out = out.split(CUSTOMER_CARE_PHONE).join(keep);
  out = out.replace(PHONE, '[phone removed]');
  out = out.split(keep).join(CUSTOMER_CARE_PHONE);

  for (const pattern of DATES) out = out.replace(pattern, '[date removed]');
  out = out.replace(ADDRESS, '[address removed]');

  if (ctx.accountName) {
    const parts = ctx.accountName.split(/\s+/).filter((p) => p.length >= 2);
    for (const part of [ctx.accountName, ...parts]) {
      out = out.replace(new RegExp(`\\b${escapeRegExp(part)}\\b`, 'gi'), '[name removed]');
    }
  }
  return out;
}
