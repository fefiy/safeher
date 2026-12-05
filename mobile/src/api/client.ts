import axios, { AxiosError } from 'axios';
import { APP_CONFIG } from '../config';
import type {
  CreateLegalQuestionResponse,
  CreateReferralResponse,
  CreateReportResponse,
  GetLegalQuestionResponse,
  GetReportByCaseCodeResponse,
  GuideResponse,
  NearbyServicesResponse,
  RightsAskResponse,
  SaveContactsResponse,
  SendOtpResponse,
  SttResponse,
  UploadEvidenceResponse,
  VerifyOtpResponse,
} from './contract';
import { ApiError } from './errors';
import { mockApi } from './mock';
import { SOS } from '../sos/SOS';
import type { LocalFile, SafeHerApi } from './types';

export { ApiError, errorCode } from './errors';
export type { ApiErrorCode } from './errors';
export type { LocalFile, SafeHerApi } from './types';

const http = axios.create({
  baseURL: APP_CONFIG.apiBaseUrl,
  timeout: APP_CONFIG.requestTimeoutMs,
});

let authToken: string | null = null;
export function setAuthToken(token: string | null) {
  authToken = token;
}

http.interceptors.request.use((cfg) => {
  if (authToken) {
    cfg.headers.set('Authorization', `Bearer ${authToken}`);
  }
  return cfg;
});

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) {
    return err;
  }
  const ax = err as AxiosError;
  if (!ax.response) {
    return new ApiError('network');
  }
  const status = ax.response.status;
  if (status === 404) {
    return new ApiError('not_found');
  }
  if (status === 429) {
    return new ApiError('rate_limited');
  }
  if (status === 503) {
    return new ApiError('not_configured');
  }
  if (status >= 400 && status < 500) {
    return new ApiError('invalid');
  }
  return new ApiError('server');
}

async function call<T>(fn: () => Promise<{ data: T }>): Promise<T> {
  try {
    const res = await fn();
    return res.data;
  } catch (err) {
    throw toApiError(err);
  }
}

function fileForm(file: LocalFile, extra: Record<string, string> = {}) {
  const form = new FormData();
  // React Native's FormData accepts { uri, name, type } objects as files.
  form.append('file', file as unknown as Blob);
  for (const [k, v] of Object.entries(extra)) {
    form.append(k, v);
  }
  return form;
}

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

const realApi: SafeHerApi = {
  sendOtp: (body) => call(() => http.post<SendOtpResponse>('/api/auth/otp', body)),
  verifyOtp: (body) => call(() => http.post<VerifyOtpResponse>('/api/auth/verify', body)),
  saveContacts: async (body) => {
    // New contacts get the "you were added" text from her own SIM when possible:
    // AfroMessage only reaches approved numbers during its beta. Numbers the phone
    // cannot reach are sent through the server instead.
    const smsFromPhone = await SOS.canSendSms();
    const res = await call(() =>
      http.post<SaveContactsResponse>('/api/contacts', { ...body, smsFromPhone }),
    );
    if (smsFromPhone && res.confirmSms?.length) {
      const failed = await SOS.sendSmsBatch(res.confirmSms);
      if (failed.length) {
        await call(() => http.post('/api/contacts/sms-fallback', { phones: failed })).catch(() => {});
      }
    }
    return res;
  },
  uploadEvidence: (file) =>
    call(() => http.post<UploadEvidenceResponse>('/api/evidence', fileForm(file), multipart)),
  createReport: (body) => call(() => http.post<CreateReportResponse>('/api/reports', body)),
  getReport: (caseCode) =>
    call(() =>
      http.get<GetReportByCaseCodeResponse>(`/api/reports/${encodeURIComponent(caseCode)}`),
    ),
  speechToText: (file, language) =>
    call(() => http.post<SttResponse>('/api/stt', fileForm(file, { language }), multipart)),
  nearbyServices: (point, category) =>
    call(() =>
      http.get<NearbyServicesResponse>('/api/services/nearby', {
        params: { lat: point.lat, lng: point.lng, category },
      }),
    ),
  createReferral: (body) => call(() => http.post<CreateReferralResponse>('/api/referrals', body)),
  guide: (body) => call(() => http.post<GuideResponse>('/api/guide', body)),
  // Legal answers can take a while (retrieval + model), so allow longer than usual.
  rightsAsk: (body) =>
    call(() => http.post<RightsAskResponse>('/api/rights/ask', body, { timeout: 40_000 })),
  createLegalQuestion: (body) =>
    call(() => http.post<CreateLegalQuestionResponse>('/api/rights/questions', body)),
  getLegalQuestion: (code) =>
    call(() =>
      http.get<GetLegalQuestionResponse>(`/api/rights/questions/${encodeURIComponent(code)}`),
    ),
};

export const api: SafeHerApi = APP_CONFIG.useMockApi ? mockApi : realApi;

