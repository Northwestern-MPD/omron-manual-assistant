/**
 * Thin wrapper over Claude Managed Agents sessions.
 * One session per conversation. The Manual Guide (primary thread) streams the
 * patient-facing reply; Safety Triage and Redactor report back to it, and we
 * read those reports from the same event stream.
 */
import Anthropic from '@anthropic-ai/sdk';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { TRIAGE_LEVELS, type RedactionResult, type TriageLevel, type TriageResult } from '@/lib/safety/levels';
import { AGENT_NAMES } from './names';
import { createAnthropicClient } from './client';

export const TURN_TIMEOUT_MS = 110_000;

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
      create(params: { agent: string; environment_id: string; resources?: unknown[] }): Promise<{ id: string }>;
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
  realClient ??= createAnthropicClient() as unknown as ManagedClient;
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
const HandOffSchema = z.object({ patient_message: z.string(), reply: z.string() });

export type TurnStatus = 'checking' | 'reading';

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

export interface ManualFileRef {
  file_id: string;
  filename: string;
}

/** Uploaded manual files, written by `npm run setup-agents` to agents/manual-files.json. */
export function loadManualFiles(): ManualFileRef[] {
  const file = path.join(process.cwd(), 'agents', 'manual-files.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as ManualFileRef[]) : [];
}

export async function startSession(manualFiles: ManualFileRef[] = loadManualFiles()): Promise<string> {
  const session = await client().beta.sessions.create({
    agent: env('MANUAL_GUIDE_AGENT_ID'),
    environment_id: env('MANAGED_ENVIRONMENT_ID'),
    resources: manualFiles.map((f) => ({ type: 'file', file_id: f.file_id, mount_path: `/manual/${f.filename}` })),
  });
  return session.id;
}

export async function streamTurn(
  sessionId: string,
  text: string,
  onDelta: (t: string) => void,
  signal?: AbortSignal,
  onStatus?: (s: TurnStatus) => void,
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

    // The patient sees exactly the reply the Manual Guide hands to the Redactor to be saved,
    // whatever order the agent writes things in; its narration never reaches them. If there is
    // no hand-off, fall back to what it wrote after the safety check (or everything, if triage
    // never reported). Saving then fails closed, because there is no redaction.
    let delivered = false;
    let afterTriage: string[] = [];
    const everything: string[] = [];
    const deliver = (t: string) => {
      if (delivered || !t) return;
      delivered = true;
      result.replyText = t;
      onDelta(t);
    };
    let reading = false;

    for await (const raw of stream) {
      const ev = raw as {
        type?: string;
        name?: string;
        content?: unknown;
        from_agent_name?: string | null;
        to_agent_name?: string | null;
        error?: { type?: string };
      };
      switch (ev.type) {
        case 'agent.message': {
          const t = textOf(ev.content);
          if (!t) break;
          everything.push(t);
          if (result.triage) afterTriage.push(t);
          break;
        }
        case 'agent.tool_use':
          if (!reading && (ev.name === 'read' || ev.name === 'grep' || ev.name === 'glob')) {
            reading = true;
            onStatus?.('reading');
          }
          break;
        case 'agent.thread_message_sent':
          if (ev.to_agent_name === AGENT_NAMES.triage) onStatus?.('checking');
          if (ev.to_agent_name === AGENT_NAMES.redactor) {
            const handOff = parseJson(textOf(ev.content), HandOffSchema);
            if (handOff) deliver(handOff.reply);
          }
          break;
        case 'agent.thread_message_received': {
          const body = textOf(ev.content);
          if (ev.from_agent_name === AGENT_NAMES.triage) {
            result.triage = parseJson(body, TriageSchema);
            afterTriage = [];
          }
          if (ev.from_agent_name === AGENT_NAMES.redactor) result.redaction = parseJson(body, RedactionSchema);
          break;
        }
        case 'session.error':
        case 'session.status_terminated':
          throw new AgentUnavailableError(ev.error?.type ?? ev.type);
        case 'session.status_idle':
          if (!delivered) deliver((result.triage ? afterTriage : everything).join(''));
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
