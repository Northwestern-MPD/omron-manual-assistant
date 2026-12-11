import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MODELS, buildManualGuideDefinition, buildSubagentDefinition, loadPrompt } from '@/lib/agents/config';
import { CUSTOMER_CARE_PHONE, EMERGENCY_MESSAGE, URGENT_LINE } from '@/lib/safety/levels';

const toolConfig = (def: ReturnType<typeof buildManualGuideDefinition>) => {
  const toolset = def.tools![0] as { type: string; default_config: { enabled: boolean }; configs: { name: string; enabled: boolean }[] };
  return toolset;
};

describe('models', () => {
  it('uses Sonnet 5.5 for the Manual Guide and Haiku 5.5 for both helpers', () => {
    expect(MODELS).toEqual({
      manualGuide: 'claude-sonnet-5-5',
      safetyTriage: 'claude-haiku-5-5',
      redactor: 'claude-haiku-5-5',
    });
    expect(buildManualGuideDefinition({ triage: 'a', redactor: 'b' }).model).toBe('claude-sonnet-5-5');
    expect(buildSubagentDefinition('triage').model).toBe('claude-haiku-5-5');
    expect(buildSubagentDefinition('redactor').model).toBe('claude-haiku-5-5');
  });
});

describe('Manual Guide definition', () => {
  const def = buildManualGuideDefinition({ triage: 'agent_triage', redactor: 'agent_redactor' });

  it('can only read the manual: read, glob and grep on; everything else off', () => {
    const toolset = toolConfig(def);
    expect(toolset.type).toBe('agent_toolset_20260401');
    expect(toolset.default_config.enabled).toBe(false);
    const enabled = toolset.configs.filter((c) => c.enabled).map((c) => c.name).sort();
    expect(enabled).toEqual(['glob', 'grep', 'read']);
    expect(def.tools).toHaveLength(1);
    expect(def.mcp_servers ?? []).toEqual([]);
  });

  it('can delegate only to the two predefined helpers', () => {
    expect(def.multiagent).toEqual({
      type: 'multiagent_20261001',
      subagents: {
        type: 'enabled',
        inline_agents: { type: 'disabled' },
        predefined_agents: ['agent_triage', 'agent_redactor'],
      },
      workflows: { type: 'disabled' },
    });
  });

  it('carries the fixed safety copy and customer care number in its prompt', () => {
    expect(def.system).toContain(EMERGENCY_MESSAGE);
    expect(def.system).toContain(URGENT_LINE);
    expect(def.system).toContain(CUSTOMER_CARE_PHONE);
  });
});

describe('helper definitions', () => {
  it.each(['triage', 'redactor'] as const)('%s has no tools and cannot delegate', (kind) => {
    const def = buildSubagentDefinition(kind);
    expect(def.tools ?? []).toEqual([]);
    expect(def.multiagent ?? null).toBeNull();
  });

  it('names agents so their reports can be recognized', () => {
    expect(buildSubagentDefinition('triage').name).toBe('Safety Triage');
    expect(buildSubagentDefinition('redactor').name).toBe('Redactor');
    expect(buildManualGuideDefinition({ triage: 'a', redactor: 'b' }).name).toBe('Manual Guide');
  });
});

describe('prompts', () => {
  it.each(['manual-guide', 'safety-triage', 'redactor'])('%s prompt exists and is substantial', (name) => {
    expect(loadPrompt(name).length).toBeGreaterThan(400);
  });

  it('Manual Guide prompt follows the reading rule (Option A)', () => {
    const p = loadPrompt('manual-guide');
    expect(p).toMatch(/−, 0, \+ and \+\+/);
    expect(p).toMatch(/never place/i);
    expect(p).toMatch(/never ask .*age or sex/i);
  });

  it('Manual Guide hands the exchange to the Redactor as JSON the app can read', () => {
    expect(loadPrompt('manual-guide')).toContain('{"patient_message": "<the patient\'s message, word for word>", "reply": "<your complete reply>"}');
    expect(loadPrompt('redactor')).toContain('"patient_message"');
  });

  it('Triage prompt asks for JSON with the four levels', () => {
    const p = loadPrompt('safety-triage');
    for (const level of ['emergency', 'urgent', 'out_of_scope', 'in_manual']) expect(p).toContain(level);
    expect(p).toContain('{"level"');
  });

  it('Redactor prompt keeps manual warnings and removes what the patient revealed', () => {
    const p = loadPrompt('redactor');
    expect(p).toContain('[health detail removed]');
    expect(p).toMatch(/pacemaker/);
    expect(p).toContain('{"user"');
  });

  it('prompt files hold placeholders, never their own copy of the safety wording', () => {
    const raw = readFileSync(path.resolve('agents/manual-guide.md'), 'utf8');
    expect(raw).toContain('{{EMERGENCY_MESSAGE}}');
    expect(raw).not.toContain(EMERGENCY_MESSAGE);
    expect(loadPrompt('manual-guide')).not.toContain('{{');
  });
});
