/** Browser-side chat logic: reading the answer stream and tracking each question's progress. */
import type { TriageLevel } from '@/lib/safety/levels';
import type { ChatEvent } from './handleMessage';

export type Stage = 'checking' | 'reading' | 'writing' | 'done' | 'error';

export interface Turn {
  question: string;
  stage: Stage;
  reply: string;
  notice?: { level: 'emergency' | 'urgent'; text: string };
  level?: TriageLevel;
  saved?: boolean;
  error?: string;
}

export interface ChatState {
  conversationId?: string;
  turns: Turn[];
  busy: boolean;
}

export const initialChat: ChatState = { turns: [], busy: false };

export type ChatAction =
  | { type: 'ask'; question: string }
  | { type: 'event'; event: ChatEvent }
  | { type: 'writing' }
  | { type: 'failed'; message: string }
  | { type: 'drop-last' }
  | { type: 'reset' };

const ORDER: Stage[] = ['checking', 'reading', 'writing', 'done'];
const advance = (from: Stage, to: Stage): Stage => (ORDER.indexOf(to) > ORDER.indexOf(from) ? to : from);

function updateLast(state: ChatState, fn: (t: Turn) => Turn): ChatState {
  const last = state.turns.at(-1);
  if (!last) return state;
  return { ...state, turns: [...state.turns.slice(0, -1), fn(last)] };
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'ask':
      return { ...state, busy: true, turns: [...state.turns, { question: action.question, stage: 'checking', reply: '' }] };
    case 'writing':
      return updateLast(state, (t) => (t.stage === 'reading' ? { ...t, stage: 'writing' } : t));
    case 'failed':
      return { ...updateLast(state, (t) => ({ ...t, stage: 'error', error: action.message })), busy: false };
    case 'drop-last':
      return { ...state, busy: false, turns: state.turns.slice(0, -1) };
    case 'reset':
      return initialChat;
    case 'event': {
      const e = action.event;
      switch (e.type) {
        case 'meta':
          return { ...state, conversationId: e.conversationId };
        case 'status':
          return updateLast(state, (t) => ({ ...t, stage: advance(t.stage, e.stage) }));
        case 'notice':
          return updateLast(state, (t) => ({ ...t, notice: { level: e.level, text: e.text } }));
        case 'delta':
          return updateLast(state, (t) => ({ ...t, reply: t.reply + e.text, stage: advance(t.stage, 'writing') }));
        case 'done':
          return { ...updateLast(state, (t) => ({ ...t, stage: 'done', level: e.level, saved: e.saved })), busy: false };
        case 'error':
          return { ...updateLast(state, (t) => ({ ...t, stage: 'error', error: e.message })), busy: false };
      }
    }
  }
  return state;
}

/** Splits buffered server-sent text into complete events plus the unfinished remainder. */
export function parseSse(buffer: string): { events: ChatEvent[]; rest: string } {
  const parts = buffer.split('\n\n');
  const rest = parts.pop() ?? '';
  const events: ChatEvent[] = [];
  for (const part of parts) {
    const line = part.split('\n').find((l) => l.startsWith('data: '));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(6)) as ChatEvent);
    } catch {
      // ignore a malformed event
    }
  }
  return { events, rest };
}

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'ol'; items: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'warning'; items: string[] }
  | { kind: 'source'; text: string };

/** The manual's own cautions: shown boxed so they can't be missed. */
const WARNING = /(\bDO NOT\b|^Do not use\b|^(Warning|Caution|Danger)\b|\bcontraindicat)/;
function isWarning(text: string): boolean {
  return WARNING.test(text);
}

/** Lays out the reply: paragraphs, numbered steps, bullet lists, and the "From the manual" line. */
export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) {
      blocks.push({ kind: 'p', text: '' });
      continue;
    }
    const source = line.match(/^From the manual:\s*(.+)$/i);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const last = blocks.at(-1);
    const content = bullet?.[1] ?? line;
    if (source) blocks.push({ kind: 'source', text: source[1] });
    else if (!numbered && isWarning(content)) {
      if (last?.kind === 'warning') last.items.push(content);
      else blocks.push({ kind: 'warning', items: [content] });
    } else if (numbered) {
      if (last?.kind === 'ol') last.items.push(numbered[1]);
      else blocks.push({ kind: 'ol', items: [numbered[1]] });
    } else if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1]);
      else blocks.push({ kind: 'ul', items: [bullet[1]] });
    } else if (last?.kind === 'p' && last.text) last.text += ` ${line}`;
    else blocks.push({ kind: 'p', text: line });
  }
  return blocks.filter((b) => !(b.kind === 'p' && !b.text));
}

/**
 * The header a finished answer gets. A manual answer is marked "From your manual" only when
 * it cites a chapter; if the agent found the manual doesn't cover it, the answer is shown as
 * "Not in the manual" with the care contacts, so the header never claims a source it lacks.
 */
export function answerLevel(level: TriageLevel, reply: string): TriageLevel {
  if (level !== 'in_manual' || !reply.trim()) return level;
  return /^\s*From the manual:\s*\S/im.test(reply) ? 'in_manual' : 'out_of_scope';
}
