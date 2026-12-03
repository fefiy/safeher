import 'server-only';
import { env, requireEnv } from './env';
import { ApiError } from './http';

/** Groq chat completions (OpenAI-compatible) with JSON output. */
const URL = 'https://api.groq.com/openai/v1/chat/completions';
// Checked against GET /openai/v1/models on 2026-11-27; override with GROQ_MODEL.
const DEFAULT_MODEL = 'openai/gpt-oss-120b';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function requestBody(model: string, messages: ChatMessage[], maxTokens: number) {
  const reasoning = model.startsWith('openai/gpt-oss');
  return {
    model,
    messages,
    temperature: 0.2,
    // gpt-oss models think before answering; keep that short and leave room for the JSON.
    ...(reasoning ? { reasoning_effort: 'low', max_completion_tokens: maxTokens + 600 } : { max_tokens: maxTokens }),
    response_format: { type: 'json_object' },
  };
}

export async function groqJson<T>(messages: ChatMessage[], opts: { maxTokens?: number } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${requireEnv('GROQ_API_KEY')}`,
      },
      body: JSON.stringify(requestBody(env('GROQ_MODEL') ?? DEFAULT_MODEL, messages, opts.maxTokens ?? 700)),
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError('upstream');
  }
  if (!res.ok) throw new ApiError('upstream');
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new ApiError('upstream');
  try {
    return JSON.parse(content) as T;
  } catch {
    throw new ApiError('upstream');
  }
}
