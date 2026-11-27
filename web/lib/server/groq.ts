import 'server-only';
import { env, requireEnv } from './env';
import { ApiError } from './http';

/** Groq chat completions (OpenAI-compatible) with JSON output. */
const URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'llama-3.3-70b-versatile';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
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
      body: JSON.stringify({
        model: env('GROQ_MODEL') ?? DEFAULT_MODEL,
        messages,
        temperature: 0.2,
        max_tokens: opts.maxTokens ?? 700,
        response_format: { type: 'json_object' },
      }),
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
