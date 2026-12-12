import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ConversationBusyError, ConversationNotFoundError, handleMessage, type ChatEvent, type HandleDeps } from '@/lib/chat/handleMessage';
import { AgentUnavailableError, type TurnResult } from '@/lib/agents/managed';
import { CUSTOMER_CARE_PHONE, EMERGENCY_MESSAGE, URGENT_LINE } from '@/lib/safety/levels';

const db = {} as SupabaseClient;
const service = {} as SupabaseClient;

function makeDeps(turn: Partial<TurnResult> | (() => Promise<TurnResult>) = {}, opts: { lock?: boolean; existing?: { managedSessionId: string | null } | null; liveSessions?: { conversationId: string; sessionId: string }[] } = {}) {
  const repo = {
    getConversation: vi.fn(async (_db: unknown, id: string) =>
      opts.existing === undefined ? null : opts.existing && { id, managedSessionId: opts.existing.managedSessionId, lastActiveAt: 't' },
    ),
    createConversation: vi.fn(async () => ({ id: 'conv_new' })),
    setSessionId: vi.fn(async () => {}),
    setTitle: vi.fn(async () => {}),
    touchConversation: vi.fn(async () => {}),
    saveTurn: vi.fn(async () => {}),
    listMessages: vi.fn(async () => [
      { role: 'user' as const, content: 'How do I pair?', level: 'in_manual' as const, createdAt: 't' },
      { role: 'assistant' as const, content: 'Open the app.', level: 'in_manual' as const, createdAt: 't' },
    ]),
    listLiveSessions: vi.fn(async () => opts.liveSessions ?? []),
    tryLock: vi.fn(async () => opts.lock ?? true),
    unlock: vi.fn(async () => {}),
    recordRedactionFailure: vi.fn(async () => {}),
  };
  const defaultTurn: TurnResult = {
    replyText: 'Open the battery cover.',
    triage: { level: 'in_manual', reason: 'device' },
    redaction: { user: 'How do I change batteries?', assistant: 'Open the battery cover.' },
  };
  const agent = {
    startSession: vi.fn(async () => 'sess_new'),
    deleteSession: vi.fn(async () => {}),
    streamTurn: vi.fn(async (_s: string, _t: string, onDelta: (t: string) => void, _sig?: AbortSignal, onStatus?: (s: 'checking' | 'reading') => void) => {
      onStatus?.('checking');
      onStatus?.('reading');
      if (typeof turn === 'function') return turn();
      const result = { ...defaultTurn, ...turn };
      onDelta(result.replyText);
      return result;
    }),
  };
  return { repo, agent, deps: { repo, agent } as unknown as HandleDeps };
}

async function run(message: string, deps: HandleDeps, conversationId?: string) {
  const events: ChatEvent[] = [];
  await handleMessage({ db, service, userId: 'u1', conversationId, message, account: { email: 'pat@mail.com', name: 'Pat Lee' } }, (e) => events.push(e), deps);
  return events;
}

let logSpies: ReturnType<typeof vi.spyOn>[] = [];
beforeEach(() => {
  logSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});
afterEach(() => logSpies.forEach((s) => s.mockRestore()));

describe('handleMessage', () => {
  it('emergency short-circuits: only the fixed 911 message, the agent is never called', async () => {
    const { deps, agent, repo } = makeDeps();
    const events = await run('my chest hurts, how do I change the batteries?', deps);
    expect(events.filter((e) => e.type === 'notice')).toEqual([{ type: 'notice', level: 'emergency', text: EMERGENCY_MESSAGE }]);
    expect(events.some((e) => e.type === 'delta')).toBe(false);
    expect(events.at(-1)).toEqual({ type: 'done', saved: true, level: 'emergency' });
    expect(agent.streamTurn).not.toHaveBeenCalled();
    expect(repo.saveTurn).toHaveBeenCalledWith(db, 'conv_new', {
      user: '[message withheld: emergency]',
      assistant: EMERGENCY_MESSAGE,
      level: 'emergency',
    });
  });

  it('sends the agent the scrubbed text, never the raw identifiers', async () => {
    const { deps, agent } = makeDeps();
    await run('I am Pat, email pat@mail.com, how do I pair?', deps);
    const sent = agent.streamTurn.mock.calls[0][1] as string;
    expect(sent).not.toContain('pat@mail.com');
    expect(sent).not.toMatch(/\bPat\b/);
    expect(sent).toContain('how do I pair?');
  });

  it('shows the doctor line first when the keyword check finds an urgent symptom', async () => {
    const { deps } = makeDeps({ triage: null });
    const events = await run('I feel dizzy, how do I pair?', deps);
    const firstContent = events.find((e) => e.type === 'notice' || e.type === 'delta');
    expect(firstContent).toEqual({ type: 'notice', level: 'urgent', text: URGENT_LINE });
  });

  it('shows the patient progress while the answer is prepared', async () => {
    const { deps } = makeDeps();
    const events = await run('How do I pair?', deps);
    expect(events.filter((e) => e.type === 'status')).toEqual([
      { type: 'status', stage: 'checking' },
      { type: 'status', stage: 'reading' },
    ]);
  });

  it('does not repeat the doctor line when the agent also opens with it', async () => {
    const { deps } = makeDeps({ replyText: `${URGENT_LINE}\n\nHere is how to switch to guest mode.` });
    const events = await run('I feel dizzy, how do I switch to guest mode?', deps);
    const shown = events.map((e) => ('text' in e ? e.text : '')).join('\n');
    expect(shown.split(URGENT_LINE)).toHaveLength(2);
    expect(shown).toContain('Here is how to switch to guest mode.');
  });

  it('saves the redacted turn with the most urgent level', async () => {
    const { deps, repo } = makeDeps({
      triage: { level: 'urgent', reason: 'r' },
      redaction: { user: 'I have [health detail removed], can I use this?', assistant: 'Please do not use it.' },
    });
    const events = await run('I have a pacemaker, can I use this?', deps);
    expect(repo.saveTurn).toHaveBeenCalledWith(db, 'conv_new', {
      user: 'I have [health detail removed], can I use this?',
      assistant: 'Please do not use it.',
      level: 'urgent',
    });
    expect(repo.setTitle).toHaveBeenCalledWith(db, 'conv_new', 'I have [health detail removed], can I use this?');
    expect(events.at(-1)).toEqual({ type: 'done', saved: true, level: 'urgent' });
  });

  it('fails closed when the Redactor did not report: nothing saved', async () => {
    const { deps, repo } = makeDeps({ redaction: null });
    const events = await run('How do I pair?', deps);
    expect(repo.saveTurn).not.toHaveBeenCalled();
    expect(repo.recordRedactionFailure).toHaveBeenCalledWith(service, 'redactor_missing');
    expect(events.at(-1)).toEqual({ type: 'done', saved: false, level: 'in_manual' });
  });

  it('still finishes normally if the failure counter itself cannot be recorded', async () => {
    const { deps, repo } = makeDeps({ redaction: null });
    repo.recordRedactionFailure.mockRejectedValueOnce(new Error('no service key'));
    const events = await run('How do I pair?', deps);
    expect(events.some((e) => e.type === 'error')).toBe(false);
    expect(events.at(-1)).toEqual({ type: 'done', saved: false, level: 'in_manual' });
  });

  it('rejects a leaky redaction that still contains identifiers', async () => {
    const { deps, repo } = makeDeps({ redaction: { user: 'call me at 312-555-0199', assistant: 'ok' } });
    const events = await run('How do I pair?', deps);
    expect(repo.saveTurn).not.toHaveBeenCalled();
    expect(repo.recordRedactionFailure).toHaveBeenCalledWith(service, 'scrub_reject');
    expect(events.at(-1)).toEqual({ type: 'done', saved: false, level: 'in_manual' });
  });

  it('refuses a second message while one is still being answered', async () => {
    const { deps, agent } = makeDeps({}, { lock: false, existing: { managedSessionId: 's1' } });
    await expect(run('How do I pair?', deps, 'c1')).rejects.toBeInstanceOf(ConversationBusyError);
    expect(agent.streamTurn).not.toHaveBeenCalled();
  });

  it('says so kindly, with the customer care number, when the agent is unavailable', async () => {
    const { deps, repo } = makeDeps(async () => {
      throw new AgentUnavailableError('timeout');
    });
    const events = await run('How do I pair?', deps);
    const err = events.find((e) => e.type === 'error') as { message: string };
    expect(err.message).toContain(CUSTOMER_CARE_PHONE);
    expect(repo.saveTurn).not.toHaveBeenCalled();
    expect(repo.unlock).toHaveBeenCalled();
  });

  it('clears the patient\'s other live sessions before starting a new conversation', async () => {
    const { deps, agent, repo } = makeDeps({}, { liveSessions: [{ conversationId: 'c_old', sessionId: 's_old' }] });
    await run('How do I pair?', deps);
    expect(agent.deleteSession).toHaveBeenCalledWith('s_old');
    expect(repo.setSessionId).toHaveBeenCalledWith(db, 'c_old', null);
    expect(agent.deleteSession.mock.invocationCallOrder[0]).toBeLessThan(agent.startSession.mock.invocationCallOrder[0]);
  });

  it('reuses the live session of an existing conversation', async () => {
    const { deps, agent } = makeDeps({}, { existing: { managedSessionId: 's1' } });
    await run('And how do I unpair?', deps, 'c1');
    expect(agent.startSession).not.toHaveBeenCalled();
    expect(agent.streamTurn.mock.calls[0][0]).toBe('s1');
  });

  it('starts a fresh session seeded with the cleaned history when reopening an old conversation', async () => {
    const { deps, agent, repo } = makeDeps({}, { existing: { managedSessionId: null } });
    await run('And how do I unpair?', deps, 'c1');
    expect(agent.startSession).toHaveBeenCalled();
    expect(repo.setSessionId).toHaveBeenCalledWith(db, 'c1', 'sess_new');
    const sent = agent.streamTurn.mock.calls[0][1] as string;
    expect(sent).toContain('How do I pair?');
    expect(sent).toContain('Open the app.');
    expect(sent.trim().endsWith('And how do I unpair?')).toBe(true);
  });

  it('throws for a conversation that does not exist or is not theirs', async () => {
    const { deps } = makeDeps({}, { existing: null });
    await expect(run('hi', deps, 'someone_else')).rejects.toBeInstanceOf(ConversationNotFoundError);
  });

  it('logs one turn record with timing and no text', async () => {
    const { deps } = makeDeps();
    await run('How do I pair?', deps);
    const info = vi.mocked(console.info).mock.calls.map((c) => String(c[0]));
    const record = info.map((l) => JSON.parse(l)).find((r) => r.evt === 'turn');
    expect(record).toMatchObject({ evt: 'turn', conversationId: 'conv_new', level: 'in_manual', saved: true, triageRan: true });
    expect(typeof record.ms).toBe('number');
  });

  it('never logs the patient\'s words', async () => {
    const secret = 'I have a pacemaker and my email is pat@mail.com';
    for (const turn of [{}, { redaction: null }, async () => { throw new AgentUnavailableError('x'); }] as const) {
      const { deps } = makeDeps(turn as Parameters<typeof makeDeps>[0]);
      await run(secret, deps);
    }
    await run('my chest hurts badly', makeDeps().deps);
    const logged = logSpies.flatMap((s) => s.mock.calls.flat()).map(String).join('\n');
    expect(logged).not.toContain('pacemaker');
    expect(logged).not.toContain('pat@mail.com');
    expect(logged).not.toContain('chest');
  });

  it('enforces the fixed 911 message when the safety check finds an emergency the keywords missed', async () => {
    const { deps, repo } = makeDeps({ triage: { level: 'emergency', reason: 'breathing' }, replyText: 'Err means you moved.' });
    const events = await run("I can't catch my breath, what does Err mean?", deps);
    expect(events.some((e) => e.type === 'delta')).toBe(false);
    expect(events).toContainEqual({ type: 'notice', level: 'emergency', text: EMERGENCY_MESSAGE });
    expect(events.at(-1)).toEqual({ type: 'done', saved: true, level: 'emergency' });
    expect(repo.saveTurn).toHaveBeenCalledWith(db, 'conv_new', { user: '[message withheld: emergency]', assistant: EMERGENCY_MESSAGE, level: 'emergency' });
  });

  it('adds the fixed doctor line when only the safety check found an urgent symptom', async () => {
    const { deps } = makeDeps({ triage: { level: 'urgent', reason: 'r' }, replyText: 'Here is how to switch users.' });
    const events = await run('My heart keeps fluttering, how do I switch users?', deps);
    const firstShown = events.find((e) => e.type === 'notice' || e.type === 'delta');
    expect(firstShown).toEqual({ type: 'notice', level: 'urgent', text: URGENT_LINE });
  });

  it('treats a blank reply as unavailable instead of showing an empty answer', async () => {
    const { deps, repo } = makeDeps({ replyText: '   ' });
    const events = await run('How do I pair?', deps);
    expect(events.some((e) => e.type === 'delta')).toBe(false);
    expect((events.find((e) => e.type === 'error') as { message: string }).message).toContain(CUSTOMER_CARE_PHONE);
    expect(repo.saveTurn).not.toHaveBeenCalled();
  });

  it('keeps the answer on screen if saving it fails', async () => {
    const { deps, repo } = makeDeps();
    repo.saveTurn.mockRejectedValueOnce(new Error('db down'));
    const events = await run('How do I pair?', deps);
    expect(events.some((e) => e.type === 'error')).toBe(false);
    expect(events.some((e) => e.type === 'delta')).toBe(true);
    expect(events.at(-1)).toEqual({ type: 'done', saved: false, level: 'in_manual' });
  });

  it('still finishes the emergency message if saving it fails', async () => {
    const { deps, repo } = makeDeps();
    repo.saveTurn.mockRejectedValueOnce(new Error('db down'));
    const events = await run('my chest hurts', deps);
    expect(events.at(-1)).toEqual({ type: 'done', saved: false, level: 'emergency' });
  });

  it('drops a session that timed out so the next message starts clean', async () => {
    const { deps, agent, repo } = makeDeps(async () => {
      throw new AgentUnavailableError('timeout');
    }, { existing: { managedSessionId: 's1' } });
    await run('How do I pair?', deps, 'c1');
    expect(agent.deleteSession).toHaveBeenCalledWith('s1');
    expect(repo.setSessionId).toHaveBeenCalledWith(db, 'c1', null);
  });

  it('gives the agent a deadline that counts from when the request started', async () => {
    const { deps, agent } = makeDeps();
    await run('How do I pair?', deps);
    expect(agent.streamTurn.mock.calls[0][3]).toBeInstanceOf(AbortSignal);
  });
});
