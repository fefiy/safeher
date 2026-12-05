export type ApiErrorCode = 'network' | 'not_found' | 'invalid' | 'rate_limited' | 'not_configured' | 'server';

/** Error shown to the user; never carries report text or phone numbers. */
export class ApiError extends Error {
  constructor(public readonly code: ApiErrorCode) {
    super(code);
  }
}

/** Maps any thrown error to an ApiErrorCode for i18n lookups (errors.<code>). */
export function errorCode(err: unknown): ApiErrorCode {
  return err instanceof ApiError ? err.code : 'server';
}
