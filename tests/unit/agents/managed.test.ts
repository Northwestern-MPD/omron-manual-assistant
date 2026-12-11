import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import {
  AgentUnavailableError,
  deleteSession,
  setClientForTests,
  startSession,
  streamTurn,
} from '@/lib/agents/managed';

type Ev = Record<string, unknown>;

function fakeClient(events: Ev[] | (() => AsyncIterable<Ev>), opts: { sendError?: unknown; deleteError?: unknown } = {}) {
  const sent: unknown[] = [];
  const client = {
    beta: {
      sessions: {
        create: vi.fn(async () => ({ id: 'sess_1' })),
        delete: vi.fn(async () => {
          if (opts.deleteError) throw opts.deleteError;
          return {};
        }),
        events: {
          stream: vi.fn(async () =>
            typeof events === 'function'
              ? events()
              : (async function* () {
                  for (const e of events) yield e;
                })(),
          ),
          send: vi.fn(async (_id: string, params: unknown) => {
            if (opts.sendError) throw opts.sendError;
            sent.push(params);
            return {};
          }),
        },
      },
    },
  };
  return { client, sent };
}

const text = (t: string) => ({ type: 'agent.message', content: [{ type: 'text', text: t }] });
const fromAgent = (name: string, body: string) => ({
  type: 'agent.thread_message_received',
  from_agent_name: name,
  from_session_thread_id: `thr_${name}`,
  content: [{ type: 'text', text: body }],
});
const idle = { type: 'session.status_idle', stop_reason: { type: 'end_turn' } };

beforeEach(() => {
  process.env.MANUAL_GUIDE_AGENT_ID = 'agent_guide';
  process.env.MANAGED_ENVIRONMENT_ID = 'env_1';
});
afterEach(() => {
  setClientForTests(null);
  vi.useRealTimers();
});

describe('startSession', () => {
  it('creates a session for the Manual Guide in the configured environment', async () => {
    const { client } = fakeClient([]);
    setClientForTests(client);
    expect(await startSession()).toBe('sess_1');
    expect(client.beta.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({ agent: 'agent_guide', environment_id: 'env_1' }),
    );
  });

  it('mounts every manual file into the session under /manual/', async () => {
    const { client } = fakeClient([]);
    setClientForTests(client);
    await startSession([
      { file_id: 'file_a', filename: '00-introduction-and-safety.md' },
      { file_id: 'file_b', filename: '15-troubleshooting.md' },
    ]);
    expect(client.beta.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        resources: [
          { type: 'file', file_id: 'file_a', mount_path: '/manual/00-introduction-and-safety.md' },
          { type: 'file', file_id: 'file_b', mount_path: '/manual/15-troubleshooting.md' },
        ],
      }),
    );
  });
});

describe('streamTurn', () => {
  it('sends the message, forwards reply text, and resolves on idle', async () => {
    const { client, sent } = fakeClient([text('Step 1. '), text('Open the cover.'), idle]);
    setClientForTests(client);
    const deltas: string[] = [];
    const res = await streamTurn('sess_1', 'How do I change batteries?', (t) => deltas.push(t));
    expect(deltas).toEqual(['Step 1. ', 'Open the cover.']);
    expect(res.replyText).toBe('Step 1. Open the cover.');
    expect(sent[0]).toEqual({
      events: [{ type: 'user.message', content: [{ type: 'text', text: 'How do I change batteries?' }] }],
    });
  });

  it('collects valid triage and redaction reports from the sub-agents', async () => {
    const { client } = fakeClient([
      fromAgent('Safety Triage', '{"level":"urgent","reason":"dizzy"}'),
      text('Please contact your doctor right away. '),
      fromAgent('Redactor', '```json\n{"user":"I feel [health detail removed]","assistant":"ok"}\n```'),
      idle,
    ]);
    setClientForTests(client);
    const res = await streamTurn('sess_1', 'x', () => {});
    expect(res.triage).toEqual({ level: 'urgent', reason: 'dizzy' });
    expect(res.redaction).toEqual({ user: 'I feel [health detail removed]', assistant: 'ok' });
  });

  it('does not forward sub-agent reports to the patient', async () => {
    const { client } = fakeClient([fromAgent('Safety Triage', '{"level":"in_manual","reason":"r"}'), text('Answer'), idle]);
    setClientForTests(client);
    const deltas: string[] = [];
    await streamTurn('sess_1', 'x', (t) => deltas.push(t));
    expect(deltas.join('')).toBe('Answer');
  });

  it('hides narration written before the safety check reports back', async () => {
    const { client } = fakeClient([
      text("I'm waiting on the safety check before I answer."),
      fromAgent('Safety Triage', '{"level":"in_manual","reason":"r"}'),
      text('1. Open the cover.'),
      idle,
    ]);
    setClientForTests(client);
    const deltas: string[] = [];
    const res = await streamTurn('sess_1', 'x', (t) => deltas.push(t));
    expect(deltas.join('')).toBe('1. Open the cover.');
    expect(res.replyText).toBe('1. Open the cover.');
  });

  it('hides anything written after the exchange is handed to the Redactor', async () => {
    const { client } = fakeClient([
      fromAgent('Safety Triage', '{"level":"in_manual","reason":"r"}'),
      text('1. Open the cover.'),
      { type: 'agent.thread_message_sent', to_agent_name: 'Redactor', to_session_thread_id: 't', content: [{ type: 'text', text: '{...}' }] },
      text("I've already given you the steps above."),
      fromAgent('Redactor', '{"user":"u","assistant":"a"}'),
      idle,
    ]);
    setClientForTests(client);
    const deltas: string[] = [];
    const res = await streamTurn('sess_1', 'x', (t) => deltas.push(t));
    expect(deltas.join('')).toBe('1. Open the cover.');
    expect(res.replyText).toBe('1. Open the cover.');
  });

  it('still delivers the answer if the safety check never reported', async () => {
    const { client } = fakeClient([text('1. Open the cover.'), idle]);
    setClientForTests(client);
    const deltas: string[] = [];
    const res = await streamTurn('sess_1', 'x', (t) => deltas.push(t));
    expect(deltas.join('')).toBe('1. Open the cover.');
    expect(res.triage).toBeNull();
  });

  it.each([
    ['invalid JSON', 'not json'],
    ['unknown level', '{"level":"fine","reason":"r"}'],
  ])('returns null triage for %s', async (_label, body) => {
    const { client } = fakeClient([fromAgent('Safety Triage', body), text('a'), idle]);
    setClientForTests(client);
    expect((await streamTurn('sess_1', 'x', () => {})).triage).toBeNull();
  });

  it('returns null results when sub-agents never report', async () => {
    const { client } = fakeClient([text('a'), idle]);
    setClientForTests(client);
    const res = await streamTurn('sess_1', 'x', () => {});
    expect(res.triage).toBeNull();
    expect(res.redaction).toBeNull();
  });

  it('rejects with AgentUnavailableError when the API throws', async () => {
    const { client } = fakeClient([], { sendError: new Error('overloaded') });
    setClientForTests(client);
    await expect(streamTurn('sess_1', 'x', () => {})).rejects.toBeInstanceOf(AgentUnavailableError);
  });

  it('rejects with AgentUnavailableError on a session error event', async () => {
    const { client } = fakeClient([{ type: 'session.error', error: { type: 'model_overloaded_error' } }]);
    setClientForTests(client);
    await expect(streamTurn('sess_1', 'x', () => {})).rejects.toBeInstanceOf(AgentUnavailableError);
  });

  it('rejects with AgentUnavailableError when the stream ends without going idle', async () => {
    const { client } = fakeClient([text('partial')]);
    setClientForTests(client);
    await expect(streamTurn('sess_1', 'x', () => {})).rejects.toBeInstanceOf(AgentUnavailableError);
  });

  it('rejects with AgentUnavailableError after the 90 second timeout', async () => {
    vi.useFakeTimers();
    const { client } = fakeClient(() => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<IteratorResult<Ev>>(() => {}) }),
    }));
    setClientForTests(client);
    const p = streamTurn('sess_1', 'x', () => {});
    const assertion = expect(p).rejects.toBeInstanceOf(AgentUnavailableError);
    await vi.advanceTimersByTimeAsync(90_001);
    await assertion;
  });
});

describe('deleteSession', () => {
  it('treats an already-deleted session as success', async () => {
    const notFound = new Anthropic.NotFoundError(404, { message: 'gone' }, 'gone', new Headers());
    const { client } = fakeClient([], { deleteError: notFound });
    setClientForTests(client);
    await expect(deleteSession('sess_1')).resolves.toBeUndefined();
  });

  it('rethrows other failures', async () => {
    const server = new Anthropic.InternalServerError(500, { message: 'x' }, 'x', new Headers());
    const { client } = fakeClient([], { deleteError: server });
    setClientForTests(client);
    await expect(deleteSession('sess_1')).rejects.toBeDefined();
  });
});
