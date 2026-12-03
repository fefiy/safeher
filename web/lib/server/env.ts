import 'server-only';

/**
 * Server-only environment. Values are read lazily so `next build` works without
 * secrets; a route that needs a missing value answers 503 `not_configured`.
 */
const KEYS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'AFROMESSAGE_TOKEN',
  'AFROMESSAGE_IDENTIFIER_ID',
  'AFROMESSAGE_SENDER',
  'ADDIS_AI_API_KEY',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'SESSION_SECRET',
  'PUBLIC_BASE_URL',
  'RAG_SERVICE_URL',
  'RAG_SERVICE_KEY',
  'DASHBOARD_DEMO',
] as const;

export type EnvKey = (typeof KEYS)[number];

export class NotConfiguredError extends Error {
  constructor(public readonly key: EnvKey) {
    super(`not_configured:${key}`);
  }
}

export function env(key: EnvKey): string | undefined {
  const v = process.env[key]?.trim();
  return v ? v : undefined;
}

export function requireEnv(key: EnvKey): string {
  const v = env(key);
  if (!v) {
    throw new NotConfiguredError(key);
  }
  return v;
}
