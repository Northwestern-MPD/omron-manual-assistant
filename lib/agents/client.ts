/**
 * Builds the Anthropic client. The course workspace uses Workload Identity Federation:
 * the app presents its Vercel identity token and receives a short-lived Claude access token,
 * so there is no API key to store or leak. An API key still works if one is set.
 */
import Anthropic, { type ClientOptions } from '@anthropic-ai/sdk';
import { oidcFederationProvider } from '@anthropic-ai/sdk/lib/credentials/oidc-federation';
import { getVercelOidcToken } from '@vercel/oidc';

type Env = Record<string, string | undefined>;

export interface ClientDeps {
  getIdentityToken: () => Promise<string>;
  makeProvider: typeof oidcFederationProvider;
}

export function anthropicClientOptions(env: Env, deps: ClientDeps): ClientOptions {
  if (env.ANTHROPIC_API_KEY) return { apiKey: env.ANTHROPIC_API_KEY };

  const { ANTHROPIC_FEDERATION_RULE_ID: rule, ANTHROPIC_ORGANIZATION_ID: org } = env;
  if (!rule || !org) {
    throw new Error(
      'No Claude credentials: set ANTHROPIC_FEDERATION_RULE_ID, ANTHROPIC_ORGANIZATION_ID and ANTHROPIC_WORKSPACE_ID (course workspace), or ANTHROPIC_API_KEY.',
    );
  }
  return {
    apiKey: null,
    credentials: deps.makeProvider({
      identityTokenProvider: () => deps.getIdentityToken(),
      federationRuleId: rule,
      organizationId: org,
      workspaceId: env.ANTHROPIC_WORKSPACE_ID,
      serviceAccountId: env.ANTHROPIC_SERVICE_ACCOUNT_ID,
      baseURL: 'https://api.anthropic.com',
      fetch: (...args) => fetch(...args),
    }),
  };
}

export function createAnthropicClient(env: Env = process.env): Anthropic {
  return new Anthropic(anthropicClientOptions(env, { getIdentityToken: getVercelOidcToken, makeProvider: oidcFederationProvider }));
}
