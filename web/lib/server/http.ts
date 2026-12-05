import 'server-only';
import { NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { NotConfiguredError } from './env';

export type ApiErrorCode =
  | 'invalid'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'not_configured'
  | 'upstream'
  | 'server';

const STATUS: Record<ApiErrorCode, number> = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  not_configured: 503,
  upstream: 502,
  server: 500,
};

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly retryAfterSeconds?: number,
  ) {
    super(code);
  }
}

export function json<T>(body: T, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * Wraps a handler: validation errors → 400, ApiError → its status, anything else → 500.
 * Error responses carry only a code. Request bodies (report text, phone numbers) are
 * never logged.
 */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ZodError) {
        return json({ error: 'invalid', fields: err.issues.map((i) => i.path.join('.')) }, 400);
      }
      if (err instanceof ApiError) {
        const res = json({ error: err.code }, STATUS[err.code]);
        if (err.retryAfterSeconds) {
          res.headers.set('Retry-After', String(err.retryAfterSeconds));
        }
        return res;
      }
      if (err instanceof NotConfiguredError) {
        return json({ error: 'not_configured' }, 503);
      }
      // Log only the error type, never the payload.
      console.error('[api] unexpected error:', err instanceof Error ? err.name : typeof err);
      return json({ error: 'server' }, 500);
    }
  };
}

export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError('invalid');
  }
  return schema.parse(body);
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return fwd?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}

export function publicBaseUrl(req: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  return (configured || new URL(req.url).origin).replace(/\/+$/, '');
}

/** Throws if a Supabase call failed; never includes row data. */
export function check<T>(res: { data: T; error: { code?: string } | null }): T {
  if (res.error) {
    if (res.error.code === '23505') {
      throw new ApiError('conflict');
    }
    throw new ApiError('server');
  }
  return res.data;
}

/** Route params in Next 16 are a Promise. */
export type Ctx<P extends Record<string, string>> = { params: Promise<P> };
