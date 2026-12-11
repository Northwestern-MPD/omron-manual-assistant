import type { ChatEvent } from './handleMessage';

/** One server-sent event per chat event. */
export function encodeSse(e: ChatEvent): string {
  return `data: ${JSON.stringify(e)}\n\n`;
}
