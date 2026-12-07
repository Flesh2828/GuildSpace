export type UserRole = 'ADMIN' | 'MAHASISWA' | 'DOSEN' | 'STAF';

export type IdentityVerificationStatus =
  | 'UNVERIFIED'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  phone?: string;
  nimNip?: string;
  avatarUrl?: string;
  password?: string;
  authProvider?: 'EMAIL' | 'GCP_GOOGLE' | 'SUPABASE_AUTH' | 'CAMPUS_SSO';
  ssoVerified?: boolean;
  ssoVerifiedAt?: string;
  // Single-Campus (UII) Identity Verification
  verificationStatus?: IdentityVerificationStatus;
  requestedRole?: 'MAHASISWA' | 'DOSEN';
  institution?: string;
  faculty?: string;
  studyProgram?: string;
  cohortYear?: string;
  idCardUrl?: string;
  idCardType?: 'KTM' | 'KTD';
  verificationSubmittedAt?: string;
  verifiedAt?: string;
  verificationRejectionReason?: string;
}

export type RoomStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
export type RoomType = 'LAB' | 'KELAS' | 'AUDITORIUM' | 'RAPAT';

export interface Room {
  id: string;
  name: string;
  building: string;
  floor: number;
  capacity: number;
  facilities: string[];
  status: RoomStatus;
  openingHour: string; // e.g. "08:00"
  closingHour: string; // e.g. "17:00"
  imageUrl: string;
  description: string;
  roomType?: RoomType;
  baseKwhPerHour?: number;
  // Geofencing coordinates for Anti-Cheat QR Check-in
  latitude?: number;
  longitude?: number;
  geofenceRadiusMeters?: number;
}

export type ReservationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'IN_USE'
  | 'CANCELLED_GHOST';

export type MlCategory = 'AKADEMIK' | 'ORMAWA' | 'SEMINAR' | 'UMUM';
export type MlApprovalRecommendation = 'AUTO_APPROVE' | 'MANUAL_REVIEW' | 'AUTO_REJECT';

export interface Reservation {
  id: string;
  userId: string;
  roomId: string;
  guildId?: string;
  userName: string;
  organization: string;
  startTime: string; // ISO 8601 string
  endTime: string;   // ISO 8601 string
  purpose: string;
  participantCount: number;
  additionalFacilities?: string;
  notes?: string;
  status: ReservationStatus;
  createdAt: string;
  updatedAt: string;
  // Dynamic QR Check-In + Geofencing + Auto-Release fields
  checkedInAt?: string;
  checkInLat?: number;
  checkInLng?: number;
  checkInDistanceMeters?: number;
  dynamicQrToken?: string;
  autoReleasedAt?: string;
  // Lampiran Dokumen / Surat Izin (Supabase Storage)
  attachmentUrl?: string;
  attachmentFileName?: string;
  // Machine Learning Inference Fields (parity with Flutter & Supabase schema)
  autoCategory?: MlCategory | string;
  isSpam?: boolean;
  noShowRiskScore?: number; // 0.000 - 1.000
  isHighRiskNoShow?: boolean;
  approvalRecommendation?: MlApprovalRecommendation | string;
  estimatedOccupancyHours?: number;
  estimatedEnergyKwh?: number;
  mlInferredAt?: string;
}

export interface BookingSlotPrefill {
  date: string;      // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  purpose?: string;
  organization?: string;
  guildId?: string;
  agendaId?: string;
}

export interface ReservationLog {
  id: string;
  reservationId: string;
  adminId: string;
  adminName: string;
  previousStatus: ReservationStatus;
  newStatus: ReservationStatus;
  reason?: string;
  createdAt: string;
}

export type UnavailabilitySource = 'ACADEMIC_SYNC' | 'SARPRAS_MANUAL';

export interface RoomUnavailability {
  id: string;
  roomId: string;
  startTime: string;
  endTime: string;
  reason: string;
  source: UnavailabilitySource;
  courseCode?: string;
  courseName?: string;
  lecturer?: string;
  semester?: string;
  syncedAt?: string;
  createdAt: string;
}

// 1. Guild Hub (Community Management & Agendas)
export type GuildCategory = 'UKM' | 'HIMPUNAN' | 'KOMUNITAS' | 'TIM_PROYEK' | 'LAB';
export type GuildMemberRole = 'LEADER' | 'ADMIN' | 'MEMBER';

export interface GuildMember {
  id: string;
  guildId: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: GuildMemberRole;
  joinedAt: string;
}

export interface GuildAgenda {
  id: string;
  guildId: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  roomId?: string;
  reservationId?: string;
  notifyExternal: boolean;
  createdBy: string;
  createdAt: string;
}

export interface Guild {
  id: string;
  name: string;
  category: GuildCategory;
  description: string;
  inviteCode: string;
  discordWebhookUrl?: string;
  whatsappGroupId?: string;
  createdBy: string;
  createdAt: string;
  members: GuildMember[];
  agendas: GuildAgenda[];
}

// 5. WhatsApp & Discord Bot / Webhook Integrations
export type IntegrationChannel = 'WHATSAPP' | 'DISCORD';
export type IntegrationEventType =
  | 'BOOKING_CREATED'
  | 'BOOKING_APPROVED'
  | 'BOOKING_REJECTED'
  | 'AUTO_RELEASE'
  | 'CHECK_IN'
  | 'GUILD_AGENDA'
  | 'ACADEMIC_SYNC'
  | 'REPORT_SUMMARY';

export interface IntegrationWebhookConfig {
  id: string;
  channel: IntegrationChannel;
  guildId?: string;
  label: string;
  webhookUrl: string;
  targetGroup: string;
  apiKey?: string;
  wahaSession?: string;
  enabled: boolean;
  events: IntegrationEventType[];
  updatedAt: string;
}

export interface ExternalNotificationLog {
  id: string;
  channel: IntegrationChannel;
  eventType: IntegrationEventType;
  recipient: string;
  title: string;
  payloadPreview: string;
  status: 'SENT' | 'SIMULATED' | 'FAILED';
  createdAt: string;
}

// 6. Automated Report Schedule Config
export interface ReportAutoSchedule {
  enabled: boolean;
  frequency: 'WEEKLY' | 'MONTHLY';
  format: 'PDF' | 'EXCEL';
  notifyChannel: 'BOTH' | 'WHATSAPP' | 'DISCORD' | 'NONE';
  lastExportedAt?: string;
}

export interface InAppNotification {
  id: string;
  userId: string;
  reservationId?: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'DANGER';
  isRead: boolean;
  createdAt: string;
}
