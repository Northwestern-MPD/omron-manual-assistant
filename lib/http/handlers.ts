/**
 * REST handlers. Route files in app/api just call these with the real dependencies,
 * which keeps every rule here testable without a server.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type * as realRepo from '@/lib/data/repo';
import {
  ConversationBusyError,
  ConversationNotFoundError,
  type ChatEvent,
  type HandleInput,
} from '@/lib/chat/handleMessage';
import { encodeSse } from '@/lib/chat/sse';
import { checkKeywords } from '@/lib/safety/emergency';
import { HttpError, type SignedInUser } from './auth';

export const MAX_MESSAGE_CHARS = 2000;

export interface ApiDeps {
  requireUser: () => Promise<SignedInUser>;
  serviceClient: () => SupabaseClient;
  repo: Pick<
    typeof realRepo,
    | 'getProfile'
    | 'acknowledgePrivacy'
    | 'listConversations'
    | 'getConversation'
    | 'listMessages'
    | 'listLiveSessions'
    | 'deleteAllHistory'
    | 'recordOrphanSession'
  >;
  deleteSession: (sessionId: string) => Promise<void>;
  handleMessage: (input: HandleInput, emit: (e: ChatEvent) => void) => Promise<void>;
}

const json = (status: number, body: unknown) => Response.json(body, { status });

/** The server-only client is for bookkeeping; a missing key must not stop a patient getting an answer. */
function optionalService(deps: ApiDeps): SupabaseClient | null {
  try {
    return deps.serviceClient();
  } catch {
    return null;
  }
}

async function guarded(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message });
    console.error(JSON.stringify({ evt: 'api_error', name: err instanceof Error ? err.name : 'unknown' }));
    return json(500, { error: 'Something went wrong. Please try again.' });
  }
}

export function postChat(req: Request, deps: ApiDeps): Promise<Response> {
  return guarded(async () => {
    const { db, user } = await deps.requireUser();
    const { privacyAckAt } = await deps.repo.getProfile(db);
    if (!privacyAckAt) return json(403, { error: 'privacy_ack_required' });

    const body = (await req.json().catch(() => ({}))) as { message?: unknown; conversationId?: unknown };
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) return json(400, { error: 'Please type a question.' });
    // An emergency is never refused for being too long.
    if (message.length > MAX_MESSAGE_CHARS && checkKeywords(message) !== 'emergency') {
      return json(400, { error: 'Please keep questions under 2,000 characters.' });
    }
    const conversationId = typeof body.conversationId === 'string' && body.conversationId ? body.conversationId : undefined;

    const encoder = new TextEncoder();
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const writer = writable.getWriter();

    // Wait for the first event (or an early refusal) before choosing the response status.
    let firstEvent!: () => void;
    const started = new Promise<void>((resolve) => (firstEvent = resolve));
    const run = deps
      .handleMessage(
        { db, service: optionalService(deps), userId: user.id, conversationId, message, account: { email: user.email, name: user.name } },
        (e) => {
          firstEvent();
          void writer.write(encoder.encode(encodeSse(e)));
        },
      )
      .finally(() => writer.close().catch(() => {}));

    const early = await Promise.race([started.then(() => null), run.then(() => null, (err: unknown) => err)]);
    if (early instanceof ConversationBusyError) return json(409, { error: early.message });
    if (early instanceof ConversationNotFoundError) return json(404, { error: 'Conversation not found.' });
    if (early) throw early;
    run.catch(() => {}); // errors after streaming starts are reported as events by the pipeline

    return new Response(readable, {
      status: 200,
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' },
    });
  });
}

export function postPrivacyAck(deps: ApiDeps): Promise<Response> {
  return guarded(async () => {
    const { db, user } = await deps.requireUser();
    await deps.repo.acknowledgePrivacy(db, user.id);
    return json(200, { ok: true });
  });
}

export function getPrivacyStatus(deps: ApiDeps): Promise<Response> {
  return guarded(async () => {
    const { db } = await deps.requireUser();
    const { privacyAckAt } = await deps.repo.getProfile(db);
    return json(200, { accepted: Boolean(privacyAckAt) });
  });
}

export function listHistory(deps: ApiDeps): Promise<Response> {
  return guarded(async () => {
    const { db } = await deps.requireUser();
    return json(200, { conversations: await deps.repo.listConversations(db) });
  });
}

export function getConversationMessages(id: string, deps: ApiDeps): Promise<Response> {
  return guarded(async () => {
    const { db } = await deps.requireUser();
    const conversation = await deps.repo.getConversation(db, id);
    if (!conversation) return json(404, { error: 'Conversation not found.' });
    return json(200, { conversation: { id: conversation.id }, messages: await deps.repo.listMessages(db, id) });
  });
}

/** Deletes everything, including each live agent session at Anthropic. */
export function deleteHistory(deps: ApiDeps): Promise<Response> {
  return guarded(async () => {
    const { db, user } = await deps.requireUser();
    const live = await deps.repo.listLiveSessions(db);
    const failed: string[] = [];
    for (const { sessionId } of live) {
      try {
        await deps.deleteSession(sessionId);
      } catch {
        failed.push(sessionId);
      }
    }
    const service = optionalService(deps);
    for (const sessionId of failed) if (service) await deps.repo.recordOrphanSession(service, sessionId).catch(() => {});
    await deps.repo.deleteAllHistory(db, user.id);
    return json(200, { deleted: true, sessionsPending: failed.length });
  });
}
