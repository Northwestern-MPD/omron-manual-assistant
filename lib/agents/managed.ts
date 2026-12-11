/**
 * Thin wrapper over Claude Managed Agents sessions.
 * One session per conversation. The Manual Guide (primary thread) streams the
 * patient-facing reply; Safety Triage and Redactor report back to it, and we
 * read those reports from the same event stream.
 */
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { TRIAGE_LEVELS, type RedactionResult, type TriageLevel, type TriageResult } from '@/lib/safety/levels';
import { AGENT_NAMES } from './names';

export const TURN_TIMEOUT_MS = 90_000;

export class AgentUnavailableError extends Error {
  constructor(code: string) {
    super(`agent unavailable: ${code}`); // codes only, never patient text
    this.name = 'AgentUnavailableError';
  }
}

export interface TurnResult {
  replyText: string;
  triage: TriageResult | null;
  redaction: RedactionResult | null;
}

// Minimal surface we use, so tests can inject a stand-in.
interface ManagedClient {
  beta: {
    sessions: {
      create(params: { agent: string; environment_id: string }): Promise<{ id: string }>;
      delete(id: string): Promise<unknown>;
      events: {
        stream(id: string, params?: unknown, options?: { signal?: AbortSignal }): Promise<AsyncIterable<unknown>>;
        send(id: string, params: unknown, options?: { signal?: AbortSignal }): Promise<unknown>;
      };
    };
  };
}

let testClient: ManagedClient | null = null;
let realClient: ManagedClient | null = null;

export function setClientForTests(client: unknown): void {
  testClient = client as ManagedClient | null;
}

function client(): ManagedClient {
  if (testClient) return testClient;
  realClient ??= new Anthropic() as unknown as ManagedClient;
  return realClient;
}

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

const TriageSchema = z.object({
  level: z.enum(TRIAGE_LEVELS as [TriageLevel, ...TriageLevel[]]),
  reason: z.string(),
});
const RedactionSchema = z.object({ user: z.string(), assistant: z.string() });

/** Pull the first JSON object out of a sub-agent's message (tolerates code fences). */
function parseJson<T>(text: string, schema: z.ZodType<T>): T | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(text.slice(start, end + 1)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content
    .filter((b): b is { type: 'text'; text: string } => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('');
}

export async function startSession(): Promise<string> {
  const session = await client().beta.sessions.create({
    agent: env('MANUAL_GUIDE_AGENT_ID'),
    environment_id: env('MANAGED_ENVIRONMENT_ID'),
  });
  return session.id;
}

export async function streamTurn(
  sessionId: string,
  text: string,
  onDelta: (t: string) => void,
  signal?: AbortSignal,
): Promise<TurnResult> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AgentUnavailableError('timeout'));
    }, TURN_TIMEOUT_MS);
  });

  const run = async (): Promise<TurnResult> => {
    const result: TurnResult = { replyText: '', triage: null, redaction: null };
    const stream = await client().beta.sessions.events.stream(sessionId, undefined, { signal: controller.signal });
    await client().beta.sessions.events.send(
      sessionId,
      { events: [{ type: 'user.message', content: [{ type: 'text', text }] }] },
      { signal: controller.signal },
    );

    for await (const raw of stream) {
      const ev = raw as { type?: string; content?: unknown; from_agent_name?: string | null; error?: { type?: string } };
      switch (ev.type) {
        case 'agent.message': {
          const t = textOf(ev.content);
          if (t) {
            result.replyText += t;
            onDelta(t);
          }
          break;
        }
        case 'agent.thread_message_received': {
          const body = textOf(ev.content);
          if (ev.from_agent_name === AGENT_NAMES.triage) result.triage = parseJson(body, TriageSchema);
          if (ev.from_agent_name === AGENT_NAMES.redactor) result.redaction = parseJson(body, RedactionSchema);
          break;
        }
        case 'session.error':
        case 'session.status_terminated':
          throw new AgentUnavailableError(ev.error?.type ?? ev.type);
        case 'session.status_idle':
          return result;
      }
    }
    throw new AgentUnavailableError('stream_ended');
  };

  try {
    return await Promise.race([run(), timeout]);
  } catch (err) {
    if (err instanceof AgentUnavailableError) throw err;
    throw new AgentUnavailableError(err instanceof Anthropic.APIError ? `api_${err.status}` : 'request_failed');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  try {
    await client().beta.sessions.delete(sessionId);
  } catch (err) {
    if (err instanceof Anthropic.NotFoundError) return;
    throw err;
  }
}
