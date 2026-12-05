import { z } from 'zod';
import { isEmergencyNumber, normalizeEthiopianPhone } from '@/lib/phone';

/** Zod schemas for request bodies (shapes in web/lib/contract.ts). */

export const language = z.enum(['en', 'am', 'om', 'ti']);

export const phone = z
  .string()
  .max(32)
  .transform((v, ctx) => {
    const p = isEmergencyNumber(v) ? null : normalizeEthiopianPhone(v);
    if (!p) {
      ctx.addIssue({ code: 'custom', message: 'phone' });
      return z.NEVER;
    }
    return p;
  });

export const geoPoint = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const pin = z.string().regex(/^\d{4,6}$/);

export const sendOtpBody = z.object({ phone, language });

export const verifyOtpBody = z.object({
  phone,
  code: z.string().regex(/^\d{4,8}$/),
  pin,
  language,
  name: z.string().trim().max(80).optional(),
});

export const saveContactsBody = z.object({
  userId: z.string().uuid(),
  contacts: z
    .array(z.object({ name: z.string().trim().min(1).max(80), phone, order: z.union([z.literal(1), z.literal(2), z.literal(3)]) }))
    .min(1)
    .max(3),
  smsFromPhone: z.boolean().optional(),
});

export const smsFallbackBody = z.object({ phones: z.array(phone).min(1).max(3) });

export const createAlertBody = z.object({
  userId: z.string().uuid(),
  trigger: z.enum(['button', 'power', 'codeword']),
  location: geoPoint.optional(),
  smsFromPhone: z.boolean().optional(),
});

export const alertLocationBody = z.object({
  location: geoPoint,
  recordedAt: z.string().datetime({ offset: true }).optional(),
});

export const alertSafeBody = z.object({
  pin,
  smsFromPhone: z.boolean().optional(),
  smsFailedPhones: z.array(phone).max(3).optional(),
});

export const createReportBody = z.object({
  userId: z.string().uuid().nullable().optional(),
  abuseType: z.enum(['physical', 'sexual', 'emotional', 'economic', 'online']),
  description: z.string().trim().min(1).max(10_000),
  occurredAt: z.string().datetime({ offset: true }),
  location: geoPoint.nullable().optional(),
  locationLabel: z.string().trim().max(200).nullable().optional(),
  consent: z.enum(['record_only', 'want_help']),
  evidencePaths: z
    .array(
      z
        .string()
        .regex(/^reports\/\d{4}-\d{2}-\d{2}\/[a-zA-Z0-9._-]+$/)
        .refine((p) => !p.includes('..') && !p.includes('//'), 'invalid evidence path'),
    )
    .max(10)
    .optional(),
  evidenceTokens: z.array(z.string().min(1).max(512)).max(10).optional(),
});

export const createReferralBody = z
  .object({
    reportId: z.string().uuid().optional(),
    caseCode: z.string().max(12).optional(),
    reportToken: z.string().min(1).max(512).optional(),
    serviceId: z.string().uuid(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((b) => b.reportId || b.caseCode, { message: 'reportId or caseCode' });

export const updateReferralBody = z.object({
  status: z.enum(['received', 'contacted', 'supported', 'closed']),
  note: z.string().trim().max(2000).optional(),
});

export const guideBody = z.object({
  message: z.string().trim().min(1).max(2000),
  language,
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) }))
    .max(30)
    .optional(),
  location: geoPoint.optional(),
});

export const rightsAskBody = z.object({
  text: z.string().trim().min(1).max(2000),
  language,
  location: geoPoint.optional(),
});

export const createLegalQuestionBody = z.object({
  question: z.string().trim().min(5).max(3000),
  language,
  aiAnswer: z.string().trim().max(6000).optional(),
});

export const answerLegalQuestionBody = z.object({
  lawyerAnswer: z.string().trim().min(1).max(6000),
  status: z.enum(['answered', 'referred']).optional(),
});
