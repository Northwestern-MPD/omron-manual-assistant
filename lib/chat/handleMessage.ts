/**
 * The per-message safety pipeline. The order matters:
 *   scrub identifiers → emergency keywords → lock → session → agent team → fail-closed save.
 * Patient text is never logged; only the redacted copy is ever saved.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import * as realRepo from '@/lib/data/repo';
import * as realAgent from '@/lib/agents/managed';
import { AgentUnavailableError } from '@/lib/agents/managed';
import { checkKeywords } from '@/lib/safety/emergency';
import { CUSTOMER_CARE_PHONE, EMERGENCY_MESSAGE, URGENT_LINE, maxLevel, type TriageLevel } from '@/lib/safety/levels';
import { scrubIdentifiers } from '@/lib/safety/scrub';

export type ChatEvent =
  | { type: 'meta'; conversationId: string }
  | { type: 'notice'; level: 'emergency' | 'urgent'; text: string }
  | { type: 'status'; stage: 'checking' | 'reading' }
  | { type: 'delta'; text: string }
  | { type: 'done'; saved: boolean; level: TriageLevel }
  | { type: 'error'; message: string };

export class ConversationBusyError extends Error {
  constructor() {
    super('Please wait for the current answer.');
    this.name = 'ConversationBusyError';
  }
}

export class ConversationNotFoundError extends Error {
  constructor() {
    super('conversation not found');
    this.name = 'ConversationNotFoundError';
  }
}

export interface HandleDeps {
  repo: Pick<
    typeof realRepo,
    | 'getConversation'
    | 'createConversation'
    | 'setSessionId'
    | 'setTitle'
    | 'saveTurn'
    | 'listMessages'
    | 'listLiveSessions'
    | 'tryLock'
    | 'unlock'
    | 'recordRedactionFailure'
  >;
  agent: Pick<typeof realAgent, 'startSession' | 'streamTurn' | 'deleteSession'>;
}

export interface HandleInput {
  db: SupabaseClient;
  service: SupabaseClient | null;
  userId: string;
  conversationId?: string;
  message: string;
  account: { email?: string; name?: string };
}

export const LOCK_SECONDS = 120;
/** Vercel allows 120 s per request; leave room to finish and reply. */
export const REQUEST_BUDGET_MS = 110_000;
export const UNAVAILABLE_MESSAGE = `Sorry, I can't answer right now. Please try again in a moment. For help with your scale, you can call Omron customer care at ${CUSTOMER_CARE_PHONE}.`;
const EMERGENCY_SAVED_USER_TEXT = '[message withheld: emergency]';
const TITLE_MAX = 60;

function titleFrom(redactedUserText: string): string {
  const oneLine = redactedUserText.replace(/\s+/g, ' ').trim();
  return oneLine.length > TITLE_MAX ? `${oneLine.slice(0, TITLE_MAX - 1)}…` : oneLine || 'New conversation';
}

function seededText(history: { role: 'user' | 'assistant'; content: string }[], text: string): string {
  if (history.length === 0) return text;
  const lines = history.map((m) => `${m.role === 'user' ? 'Patient' : 'You'}: ${m.content}`);
  return `Earlier in this conversation (personal details removed):\n${lines.join('\n')}\n\nNew message from the patient:\n${text}`;
}

export async function handleMessage(
  input: HandleInput,
  emit: (e: ChatEvent) => void,
  deps: HandleDeps = { repo: realRepo, agent: realAgent },
): Promise<void> {
  const { repo, agent } = deps;
  const { db, service } = input;
  const started = Date.now();
  const log = { conversationId: '', level: 'in_manual' as TriageLevel, saved: false, triageRan: false, outcome: 'ok' };

  const scrubbed = scrubIdentifiers(input.message, { accountEmail: input.account.email, accountName: input.account.name });
  const keyword = checkKeywords(input.message);

  // Find or create the conversation.
  let conversation: { id: string; managedSessionId: string | null; isNew: boolean };
  if (input.conversationId) {
    const found = await repo.getConversation(db, input.conversationId);
    if (!found) throw new ConversationNotFoundError();
    conversation = { id: found.id, managedSessionId: found.managedSessionId, isNew: false };
  } else {
    const created = await repo.createConversation(db, input.userId, 'New conversation');
    conversation = { id: created.id, managedSessionId: null, isNew: true };
  }
  log.conversationId = conversation.id;

  // Saving is bookkeeping: a failure must never take an answer away from the patient.
  const save = async (turn: { user: string; assistant: string; level: TriageLevel }, title: string) => {
    try {
      await repo.saveTurn(db, conversation.id, turn);
      if (conversation.isNew) await repo.setTitle(db, conversation.id, title);
      return true;
    } catch {
      return false;
    }
  };
  const emergency = async () => {
    emit({ type: 'notice', level: 'emergency', text: EMERGENCY_MESSAGE });
    log.level = 'emergency';
    log.saved = await save({ user: EMERGENCY_SAVED_USER_TEXT, assistant: EMERGENCY_MESSAGE, level: 'emergency' }, 'Emergency message');
    emit({ type: 'done', saved: log.saved, level: 'emergency' });
  };

  try {
    // Emergency: fixed message, no model involved, nothing of the patient's words kept.
    if (keyword === 'emergency') {
      emit({ type: 'meta', conversationId: conversation.id });
      await emergency();
      return;
    }

    if (!(await repo.tryLock(db, conversation.id, LOCK_SECONDS))) {
      log.outcome = 'busy';
      throw new ConversationBusyError();
    }

    let sessionId = conversation.managedSessionId;
    // The whole request must finish inside the function's time limit, so the agent's
    // deadline counts from when the request started, not from when it is called.
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), Math.max(1_000, REQUEST_BUDGET_MS - (Date.now() - started)));
    try {
      emit({ type: 'meta', conversationId: conversation.id });
      if (keyword === 'urgent') emit({ type: 'notice', level: 'urgent', text: URGENT_LINE });

      // One live session per patient: a new conversation closes the old ones first.
      if (conversation.isNew) {
        for (const live of await repo.listLiveSessions(db)) {
          try {
            await agent.deleteSession(live.sessionId);
            await repo.setSessionId(db, live.conversationId, null);
          } catch {
            // Left for the idle sweep to retry.
          }
        }
      }

      let text = scrubbed;
      if (!sessionId) {
        if (!conversation.isNew) text = seededText(await repo.listMessages(db, conversation.id), scrubbed);
        sessionId = await agent.startSession();
        await repo.setSessionId(db, conversation.id, sessionId);
      }

      // The reply arrives whole; hold it until the safety check's level is known.
      let reply = '';
      const turn = await agent.streamTurn(
        sessionId,
        text,
        (t) => {
          reply += t;
        },
        deadline.signal,
        (stage) => emit({ type: 'status', stage }),
      );
      log.triageRan = turn.triage !== null;
      log.level = maxLevel(keyword, turn.triage?.level);

      // An emergency found by the safety check gets the same fixed message, never the AI's words.
      if (log.level === 'emergency') {
        await emergency();
        return;
      }
      if (!reply.trim()) throw new AgentUnavailableError('empty_reply');

      // The doctor line is fixed text: shown once, up front, however urgency was found.
      if (log.level === 'urgent') {
        if (keyword !== 'urgent') emit({ type: 'notice', level: 'urgent', text: URGENT_LINE });
        const trimmed = reply.trimStart();
        if (trimmed.startsWith(URGENT_LINE)) reply = trimmed.slice(URGENT_LINE.length).trimStart();
      }
      if (reply) emit({ type: 'delta', text: reply });

      // Fail closed: save only what the Redactor cleaned and the scrub can't fault.
      const red = turn.redaction;
      // Counting a failure is bookkeeping; it must never turn a good answer into an error.
      const countFailure = async (stage: 'redactor_missing' | 'scrub_reject') => {
        if (!service) return;
        await repo.recordRedactionFailure(service, stage).catch(() => {});
      };
      if (!red) {
        await countFailure('redactor_missing');
      } else if (scrubIdentifiers(red.user) !== red.user || scrubIdentifiers(red.assistant) !== red.assistant) {
        await countFailure('scrub_reject');
      } else {
        log.saved = await save({ user: red.user, assistant: red.assistant, level: log.level }, titleFrom(red.user));
      }
      emit({ type: 'done', saved: log.saved, level: log.level });
    } catch (err) {
      if (err instanceof ConversationBusyError) throw err;
      log.outcome = err instanceof AgentUnavailableError ? 'agent_unavailable' : 'error';
      // A session that failed may still be working at Anthropic; drop it so the next message starts clean.
      if (sessionId) {
        await agent.deleteSession(sessionId).catch(() => {});
        await repo.setSessionId(db, conversation.id, null).catch(() => {});
      }
      emit({ type: 'error', message: UNAVAILABLE_MESSAGE });
    } finally {
      clearTimeout(timer);
      await repo.unlock(db, conversation.id).catch(() => {});
    }
  } finally {
    console.info(JSON.stringify({ evt: 'turn', ...log, ms: Date.now() - started }));
  }
}
