// Website domain types. They mirror the enums in supabase/migrations.

export type Language = 'en' | 'am' | 'om' | 'ti';

export type UserRole =
  | 'survivor'
  | 'frontline'
  | 'case_manager'
  | 'provider'
  | 'org_admin'
  | 'coordinator'
  | 'sysadmin';

export const STAFF_ROLES: UserRole[] = [
  'frontline',
  'case_manager',
  'provider',
  'org_admin',
  'coordinator',
  'sysadmin',
];

/** Stored in services.category (the mobile app's service_category type, extended). */
export type ServiceType =
  | 'one_stop'
  | 'health'
  | 'psychosocial'
  | 'legal'
  | 'police'
  | 'protection'
  | 'shelter'
  | 'association'
  | 'livelihood';

export type Need =
  | 'health'
  | 'psychosocial'
  | 'legal'
  | 'police'
  | 'protection'
  | 'shelter'
  | 'livelihood';

export type Priority = 'critical' | 'high' | 'normal';

export type ReferralStatus =
  | 'suggested'
  | 'sent'
  | 'accepted'
  | 'contacted'
  | 'completed'
  | 'declined'
  | 'paused'
  | 'not_reached'
  // Older mobile values that share the same database type:
  | 'received'
  | 'supported'
  | 'closed';

export type NotificationType =
  | 'case_created'
  | 'referral_received'
  | 'referral_updated'
  | 'need_suggested'
  | 'access_requested'
  | 'access_decided'
  | 'legal_question_asked'
  | 'legal_question_answered'
  | 'referral_escalated'
  | 'message_received'
  | 'onward_requested'
  | 'org_verified'
  | 'service_reviewed';

export type OrgStatus = 'pending' | 'verified' | 'suspended';
export type ReviewStatus = 'proposed' | 'approved' | 'rejected';

export const NEEDS: Need[] = ['health', 'psychosocial', 'legal', 'police', 'protection', 'shelter', 'livelihood'];

/** An organisation as the admin pages show it. */
export interface Organisation {
  id: string;
  name: string;
  type: string | null;
  region: string;
  status: OrgStatus;
  needs: Need[];
  phone: string | null;
  email: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

/** A message in a case thread. referralId null = the survivor <-> case admin thread. */
export interface CaseMessage {
  id: string;
  reportId: string;
  referralId: string | null;
  senderId: string;
  senderLabel: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  mine: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  org_id: string | null;
  service_type: ServiceType | null;
  language: Language;
  safe_contact?: 'in_app_only' | 'email_ok';
}

export interface AppNotification {
  id: string;
  recipient_id: string;
  type: NotificationType;
  report_id: string | null;
  case_code: string | null;
  urgent: boolean;
  read_at: string | null;
  created_at: string;
}

export function isStaffRole(role: UserRole | null | undefined): boolean {
  return !!role && STAFF_ROLES.includes(role);
}

/**
 * Public URL segment for each service category page, and the database categories it shows.
 * The mobile data files police units under `protection`, so the Police page includes both.
 */
export const SERVICE_CATEGORY_SLUGS = {
  'one-stop': ['one_stop'],
  health: ['health'],
  police: ['police', 'protection'],
  counselling: ['psychosocial'],
  legal: ['legal'],
  shelter: ['shelter'],
  associations: ['association', 'livelihood'],
} as const satisfies Record<string, readonly ServiceType[]>;

export type ServiceCategorySlug = keyof typeof SERVICE_CATEGORY_SLUGS;

export function slugForCategory(category: ServiceType): ServiceCategorySlug | null {
  for (const [slug, types] of Object.entries(SERVICE_CATEGORY_SLUGS)) {
    if ((types as readonly string[]).includes(category)) return slug as ServiceCategorySlug;
  }
  return null;
}

export function isCategorySlug(value: string): value is ServiceCategorySlug {
  return value in SERVICE_CATEGORY_SLUGS;
}

/** A service as shown on the website (works with and without the website migrations). */
export interface PublicService {
  id: string;
  slug: string | null;
  name: string;
  category: ServiceType;
  description: string | null;
  address: string | null;
  phone: string | null;
  hours: string | null;
  open24h: boolean;
  languages: Language[];
  lat: number | null;
  lng: number | null;
  lastVerifiedAt: string | null;
  orgId: string | null;
  reviewStatus: ReviewStatus;
}
