import { describe, expect, it, vi } from 'vitest';
import { anthropicClientOptions } from '@/lib/agents/client';

const fed = {
  ANTHROPIC_FEDERATION_RULE_ID: 'fdrl_1',
  ANTHROPIC_ORGANIZATION_ID: 'org_1',
  ANTHROPIC_WORKSPACE_ID: 'wrkspc_1',
};

describe('anthropicClientOptions', () => {
  it('signs in through Workload Identity Federation using the Vercel identity token', async () => {
    const makeProvider = vi.fn((cfg: Record<string, unknown>) => ({ cfg }));
    const getToken = vi.fn(async () => 'vercel.jwt');
    const opts = anthropicClientOptions(fed, { getIdentityToken: getToken, makeProvider: makeProvider as never });
    expect(opts.apiKey).toBeNull();
    const cfg = makeProvider.mock.calls[0][0] as Record<string, unknown> & { identityTokenProvider: () => Promise<string> };
    expect(cfg).toMatchObject({
      federationRuleId: 'fdrl_1',
      organizationId: 'org_1',
      workspaceId: 'wrkspc_1',
      baseURL: 'https://api.anthropic.com',
    });
    expect(await cfg.identityTokenProvider()).toBe('vercel.jwt');
    expect(opts.credentials).toBeDefined();
  });

  it('passes a service account id when one is set', () => {
    const makeProvider = vi.fn((cfg: Record<string, unknown>) => ({ cfg }));
    anthropicClientOptions({ ...fed, ANTHROPIC_SERVICE_ACCOUNT_ID: 'svac_1' }, { getIdentityToken: async () => 't', makeProvider: makeProvider as never });
    expect(makeProvider.mock.calls[0][0]).toMatchObject({ serviceAccountId: 'svac_1' });
  });

  it('uses an API key when one is configured', () => {
    const opts = anthropicClientOptions({ ...fed, ANTHROPIC_API_KEY: 'sk-ant-x' }, { getIdentityToken: async () => 't', makeProvider: vi.fn() as never });
    expect(opts).toEqual({ apiKey: 'sk-ant-x' });
  });

  it('explains what is missing when neither is configured', () => {
    expect(() => anthropicClientOptions({}, { getIdentityToken: async () => 't', makeProvider: vi.fn() as never })).toThrow(
      /ANTHROPIC_FEDERATION_RULE_ID/,
    );
  });
});
