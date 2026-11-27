import type {
  CreateReferralRequest,
  CreateReferralResponse,
  CreateReportRequest,
  CreateReportResponse,
  GeoPoint,
  GetReportByCaseCodeResponse,
  GuideRequest,
  GuideResponse,
  Language,
  NearbyServicesResponse,
  SaveContactsRequest,
  SaveContactsResponse,
  SendOtpRequest,
  SendOtpResponse,
  ServiceCategory,
  SttResponse,
  UploadEvidenceResponse,
  VerifyOtpRequest,
  VerifyOtpResponse,
} from './contract';

/** A local file picked or recorded on the phone, for multipart uploads. */
export interface LocalFile {
  uri: string;
  name: string;
  type: string;
}

export interface SafeHerApi {
  sendOtp(body: SendOtpRequest): Promise<SendOtpResponse>;
  verifyOtp(body: VerifyOtpRequest): Promise<VerifyOtpResponse>;
  saveContacts(body: SaveContactsRequest): Promise<SaveContactsResponse>;
  uploadEvidence(file: LocalFile): Promise<UploadEvidenceResponse>;
  createReport(body: CreateReportRequest): Promise<CreateReportResponse>;
  getReport(caseCode: string): Promise<GetReportByCaseCodeResponse>;
  speechToText(file: LocalFile, language: Language): Promise<SttResponse>;
  nearbyServices(point: GeoPoint, category?: ServiceCategory): Promise<NearbyServicesResponse>;
  createReferral(body: CreateReferralRequest): Promise<CreateReferralResponse>;
  guide(body: GuideRequest): Promise<GuideResponse>;
}
