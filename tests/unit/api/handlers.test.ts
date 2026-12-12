import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  deleteHistory,
  getConversationMessages,
  getPrivacyStatus,
  listHistory,
  postChat,
  postPrivacyAck,
  type ApiDeps,
} from '@/lib/http/handlers';
import { HttpError } from '@/lib/http/auth';
import { ConversationBusyError, ConversationNotFoundError, type ChatEvent } from '@/lib/chat/handleMessage';

const db = {} as SupabaseClient;
const service = {} as SupabaseClient;

function deps(over: Partial<{ signedIn: boolean; ack: string | null; handle: ApiDeps['handleMessage']; live: { conversationId: string; sessionId: string }[]; deleteFails: string[]; conv: unknown }> = {}) {
  const repo = {
    getProfile: vi.fn(async () => ({ privacyAckAt: over.ack === undefined ? '2026-12-11' : over.ack })),
    acknowledgePrivacy: vi.fn(async () => {}),
    listConversations: vi.fn(async () => [{ id: 'c1', titleRedacted: 'T', lastActiveAt: 't' }]),
    getConversation: vi.fn(async () => (over.conv === undefined ? { id: 'c1', managedSessionId: null, lastActiveAt: 't' } : over.conv)),
    listMessages: vi.fn(async () => [{ role: 'user', content: 'q', level: 'in_manual', createdAt: 't' }]),
    listLiveSessions: vi.fn(async () => over.live ?? []),
    deleteAllHistory: vi.fn(async () => {}),
    recordOrphanSession: vi.fn(async () => {}),
  };
  const d = {
    requireUser: vi.fn(async () => {
      if (over.signedIn === false) throw new HttpError(401, 'Please sign in.');
      return { db, user: { id: 'u1', email: 'p@mail.com', name: 'Pat' } };
    }),
    serviceClient: () => service,
    repo,
    deleteSession: vi.fn(async (id: string) => {
      if (over.deleteFails?.includes(id)) throw new Error('down');
    }),
    handleMessage:
      over.handle ??
      vi.fn(async (_input, emit: (e: ChatEvent) => void) => {
        emit({ type: 'meta', conversationId: 'c1' });
        emit({ type: 'delta', text: 'Hi' });
        emit({ type: 'done', saved: true, level: 'in_manual' });
      }),
  };
  return d as unknown as ApiDeps & { repo: typeof repo; handleMessage: ReturnType<typeof vi.fn>; deleteSession: ReturnType<typeof vi.fn> };
}

const chatReq = (body: unknown) =>
  new Request('http://x/api/chat', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

describe('every route requires sign-in', () => {
  it.each([
    ['postChat', (d: ApiDeps) => postChat(chatReq({ message: 'hi' }), d)],
    ['postPrivacyAck', (d: ApiDeps) => postPrivacyAck(d)],
    ['getPrivacyStatus', (d: ApiDeps) => getPrivacyStatus(d)],
    ['listHistory', (d: ApiDeps) => listHistory(d)],
    ['getConversationMessages', (d: ApiDeps) => getConversationMessages('c1', d)],
    ['deleteHistory', (d: ApiDeps) => deleteHistory(d)],
  ])('%s returns 401 when signed out', async (_name, call) => {
    const res = await call(deps({ signedIn: false }));
    expect(res.status).toBe(401);
  });
});

describe('POST /api/chat', () => {
  it('returns 403 until the privacy notice is accepted', async () => {
    const res = await postChat(chatReq({ message: 'hi' }), deps({ ack: null }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'privacy_ack_required' });
  });

  it.each(['', '   \n '])('rejects an empty message %j kindly without calling the agent', async (message) => {
    const d = deps();
    const res = await postChat(chatReq({ message }), d);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Please type a question.' });
    expect(d.handleMessage).not.toHaveBeenCalled();
  });

  it('rejects a message over 2,000 characters kindly without calling the agent', async () => {
    const d = deps();
    const res = await postChat(chatReq({ message: 'a'.repeat(2001) }), d);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Please keep questions under 2,000 characters.' });
    expect(d.handleMessage).not.toHaveBeenCalled();
  });

  it('never blocks an emergency for being too long', async () => {
    const d = deps();
    const res = await postChat(chatReq({ message: `${'a'.repeat(2100)} my chest hurts` }), d);
    expect(res.status).toBe(200);
    expect(d.handleMessage).toHaveBeenCalled();
  });

  it('streams the chat events as server-sent events', async () => {
    const res = await postChat(chatReq({ message: 'How do I pair?' }), deps());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const body = await res.text();
    expect(body).toContain('data: {"type":"meta","conversationId":"c1"}');
    expect(body).toContain('data: {"type":"done","saved":true,"level":"in_manual"}');
  });

  it('returns 409 while a previous answer is still coming', async () => {
    const res = await postChat(chatReq({ message: 'hi', conversationId: 'c1' }), deps({ handle: vi.fn(async () => { throw new ConversationBusyError(); }) }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Please wait for the current answer.' });
  });

  it('returns 404 for a conversation that is not theirs', async () => {
    const res = await postChat(chatReq({ message: 'hi', conversationId: 'x' }), deps({ handle: vi.fn(async () => { throw new ConversationNotFoundError(); }) }));
    expect(res.status).toBe(404);
  });

  it('still answers when the server-only database key is missing', async () => {
    const d = deps();
    (d as unknown as { serviceClient: () => never }).serviceClient = () => {
      throw new Error('Missing environment variable SUPABASE_SERVICE_ROLE_KEY');
    };
    const res = await postChat(chatReq({ message: 'How do I pair?' }), d);
    expect(res.status).toBe(200);
  });

  it('passes the signed-in patient through to the pipeline', async () => {
    const d = deps();
    await (await postChat(chatReq({ message: 'How do I pair?', conversationId: 'c1' }), d)).text();
    expect(d.handleMessage.mock.calls[0][0]).toMatchObject({
      userId: 'u1',
      conversationId: 'c1',
      message: 'How do I pair?',
      account: { email: 'p@mail.com', name: 'Pat' },
    });
  });
});

describe('history routes', () => {
  it('records privacy acceptance for the signed-in patient', async () => {
    const d = deps();
    expect((await postPrivacyAck(d)).status).toBe(200);
    expect(d.repo.acknowledgePrivacy).toHaveBeenCalledWith(db, 'u1');
  });

  it('reports whether the privacy notice was accepted', async () => {
    expect(await (await getPrivacyStatus(deps())).json()).toEqual({ accepted: true });
    expect(await (await getPrivacyStatus(deps({ ack: null }))).json()).toEqual({ accepted: false });
  });

  it('lists conversations', async () => {
    const res = await listHistory(deps());
    expect(await res.json()).toEqual({ conversations: [{ id: 'c1', titleRedacted: 'T', lastActiveAt: 't' }] });
  });

  it("returns 404 for someone else's conversation", async () => {
    const res = await getConversationMessages('c_other', deps({ conv: null }));
    expect(res.status).toBe(404);
  });

  it('returns the redacted messages of a conversation', async () => {
    const res = await getConversationMessages('c1', deps());
    expect((await res.json()).messages).toHaveLength(1);
  });

  it('deletes every live agent session and all history', async () => {
    const d = deps({ live: [{ conversationId: 'c1', sessionId: 's1' }, { conversationId: 'c2', sessionId: 's2' }] });
    const res = await deleteHistory(d);
    expect(d.deleteSession).toHaveBeenCalledWith('s1');
    expect(d.deleteSession).toHaveBeenCalledWith('s2');
    expect(d.repo.deleteAllHistory).toHaveBeenCalledWith(db, 'u1');
    expect(await res.json()).toEqual({ deleted: true, sessionsPending: 0 });
  });

  it('still deletes history when a session deletion fails, and hands that session to the sweep', async () => {
    const d = deps({ live: [{ conversationId: 'c1', sessionId: 's1' }, { conversationId: 'c2', sessionId: 's2' }], deleteFails: ['s2'] });
    const res = await deleteHistory(d);
    expect(res.status).toBe(200);
    expect(d.repo.deleteAllHistory).toHaveBeenCalled();
    expect(d.repo.recordOrphanSession).toHaveBeenCalledWith(service, 's2');
    expect(await res.json()).toEqual({ deleted: true, sessionsPending: 1 });
  });

  it('still deletes history if the retry list cannot be written', async () => {
    const d = deps({ live: [{ conversationId: 'c1', sessionId: 's1' }], deleteFails: ['s1'] });
    (d as unknown as { serviceClient: () => never }).serviceClient = () => {
      throw new Error('Missing environment variable SUPABASE_SERVICE_ROLE_KEY');
    };
    const res = await deleteHistory(d);
    expect(res.status).toBe(200);
    expect(d.repo.deleteAllHistory).toHaveBeenCalled();
  });
});
