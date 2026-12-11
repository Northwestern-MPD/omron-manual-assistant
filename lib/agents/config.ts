/**
 * Definitions for the three Claude Managed Agents. Prompts live in agents/*.md;
 * fixed safety copy is filled in from lib/safety/levels.ts so it has one source.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CUSTOMER_CARE_PHONE, EMERGENCY_MESSAGE, URGENT_LINE } from '@/lib/safety/levels';
import { AGENT_NAMES } from './names';

export const MODELS = {
  manualGuide: 'claude-sonnet-5-5',
  safetyTriage: 'claude-haiku-5-5',
  redactor: 'claude-haiku-5-5',
} as const;

export interface AgentDefinition {
  name: string;
  model: string;
  description?: string;
  system: string;
  tools?: unknown[];
  mcp_servers?: unknown[];
  multiagent?: unknown;
}

const PLACEHOLDERS: Record<string, string> = {
  '{{EMERGENCY_MESSAGE}}': EMERGENCY_MESSAGE,
  '{{URGENT_LINE}}': URGENT_LINE,
  '{{CUSTOMER_CARE_PHONE}}': CUSTOMER_CARE_PHONE,
};

export function loadPrompt(name: string): string {
  const raw = readFileSync(path.join(process.cwd(), 'agents', `${name}.md`), 'utf8');
  return Object.entries(PLACEHOLDERS).reduce((text, [key, value]) => text.split(key).join(value), raw);
}

/** The Manual Guide may only read the manual files, and may only delegate to the two helpers. */
export function buildManualGuideDefinition(subagentIds: { triage: string; redactor: string }): AgentDefinition {
  return {
    name: AGENT_NAMES.manualGuide,
    model: MODELS.manualGuide,
    description: 'Answers BCM-500 questions from the manual only; delegates safety triage and redaction.',
    system: loadPrompt('manual-guide'),
    tools: [
      {
        type: 'agent_toolset_20260401',
        default_config: { enabled: false },
        configs: [
          { name: 'read', enabled: true },
          { name: 'glob', enabled: true },
          { name: 'grep', enabled: true },
          { name: 'bash', enabled: false },
          { name: 'write', enabled: false },
          { name: 'edit', enabled: false },
          { name: 'web_search', enabled: false },
          { name: 'web_fetch', enabled: false },
        ],
      },
    ],
    mcp_servers: [],
    multiagent: {
      type: 'multiagent_20261001',
      subagents: {
        type: 'enabled',
        inline_agents: { type: 'disabled' },
        predefined_agents: [subagentIds.triage, subagentIds.redactor],
      },
      workflows: { type: 'disabled' },
    },
  };
}

export function buildSubagentDefinition(kind: 'triage' | 'redactor'): AgentDefinition {
  return kind === 'triage'
    ? {
        name: AGENT_NAMES.triage,
        model: MODELS.safetyTriage,
        description: 'Sorts a patient message into emergency, urgent, out_of_scope or in_manual. JSON only.',
        system: loadPrompt('safety-triage'),
        tools: [],
      }
    : {
        name: AGENT_NAMES.redactor,
        model: MODELS.redactor,
        description: 'Removes personal and health details from an exchange before it is saved. JSON only.',
        system: loadPrompt('redactor'),
        tools: [],
      };
}
