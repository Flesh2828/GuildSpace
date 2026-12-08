'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  User,
  Room,
  Reservation,
  ReservationLog,
  InAppNotification,
  BookingSlotPrefill,
  UserRole,
  Guild,
  GuildCategory,
  GuildMember,
  GuildMemberRole,
  GuildAgenda,
  RoomUnavailability,
  IntegrationWebhookConfig,
  ExternalNotificationLog,
  IntegrationEventType,
  ReportAutoSchedule,
} from '@/types';
import { StorageService } from '@/lib/storage';
import { INITIAL_USERS, INITIAL_REPORT_SCHEDULE } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import {
  getRoleDisplayLabel,
  isAdminRole,
  isPengelolaRole,
  mapSupabaseProfileToUser,
  SupabaseAuthUserLike,
} from '@/lib/authHelpers';
import { UII_INSTITUTION_NAME } from '@/lib/uiiDirectory';
import {
  parseReservationQrPayload,
  validateGeofence,
  verifyDynamicQrToken,
  verifyReservationProofToken,
} from '@/lib/qrGeofence';

export interface AdminQrVerifyResult {
  success: boolean;
  action: 'APPROVED' | 'CHECKED_IN' | 'ALREADY_VERIFIED' | 'ERROR';
  message: string;
  reservation?: Reservation;
  roomName?: string;
  requesterRoleLabel?: string;
}

interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

interface UploadDocumentResult {
  url: string;
  fileName: string;
  isRemote: boolean;
}

interface AppContextType {
  currentUser: User;
  allUsers: User[];
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (data: {
    fullName: string;
    phone?: string;
    avatarFile?: File | null;
    resetToGoogleAvatar?: boolean;
  }) => Promise<{ success: boolean; error?: string }>;
  // UII Identity Verification (KTM / KTD + Admin Approval)
  verificationRequests: User[];
  fetchVerificationRequests: () => Promise<void>;
  submitIdentityVerification: (data: {
    requestedRole: 'MAHASISWA' | 'DOSEN';
    fullName: string;
    nimNip: string;
    faculty: string;
    studyProgram: string;
    cohortYear?: string;
    phone?: string;
    idCardFile: File;
  }) => Promise<{ success: boolean; error?: string }>;
  reviewIdentityVerification: (
    targetUserId: string,
    decision: 'APPROVED' | 'REJECTED',
    rejectionReason?: string
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  setCurrentUser: (user: User) => void;
  rooms: Room[];
  reservations: Reservation[];
  logs: ReservationLog[];
  notifications: InAppNotification[];
  unreadNotifCount: number;
  // 1. Guild Hub
  guilds: Guild[];
  createGuild: (data: {
    name: string;
    category: GuildCategory;
    description: string;
    discordWebhookUrl?: string;
    whatsappGroupId?: string;
  }) => { success: boolean; guild?: Guild; error?: string };
  joinGuild: (guildIdOrCode: string) => { success: boolean; guild?: Guild; error?: string };
  leaveGuild: (guildId: string) => { success: boolean; error?: string };
  updateGuildMemberRole: (
    guildId: string,
    targetUserId: string,
    newRole: GuildMemberRole
  ) => { success: boolean; error?: string };
  addGuildAgenda: (
    guildId: string,
    agendaData: Omit<GuildAgenda, 'id' | 'guildId' | 'createdAt' | 'createdBy'>
  ) => { success: boolean; agenda?: GuildAgenda; error?: string };
  // 4. Academic / Sarpras Schedule Sync
  unavailabilities: RoomUnavailability[];
  syncAcademicSchedulesFromSiakad: () => Promise<{ success: boolean; count: number; error?: string }>;
  importAcademicSchedulesCsv: (csvText: string) => Promise<{ success: boolean; count: number; error?: string }>;
  addUnavailability: (block: Omit<RoomUnavailability, 'id' | 'createdAt'>) => Promise<void>;
  removeUnavailability: (id: string) => Promise<void>;
  // 5. WhatsApp & Discord Bot Integrations
  integrations: IntegrationWebhookConfig[];
  externalLogs: ExternalNotificationLog[];
  saveIntegration: (config: IntegrationWebhookConfig) => void;
  dispatchExternalNotification: (
    eventType: IntegrationEventType,
    title: string,
    message: string,
    options?: {
      channelFilter?: 'WHATSAPP' | 'DISCORD';
      guildId?: string;
      forceTest?: boolean;
      overrideConfig?: IntegrationWebhookConfig;
    }
  ) => Promise<{ status: 'SENT' | 'SIMULATED' | 'FAILED'; note?: string; count: number }>;
  // 6. Report Auto-Schedule
  reportSchedule: ReportAutoSchedule;
  saveReportSchedule: (schedule: ReportAutoSchedule) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  selectedRoomForBooking: Room | null;
  setSelectedRoomForBooking: (room: Room | null) => void;
  bookingSlotPrefill: BookingSlotPrefill | null;
  setBookingSlotPrefill: (slot: BookingSlotPrefill | null) => void;
  uploadBookingDocument: (file: File) => Promise<UploadDocumentResult>;
  uploadRoomImage: (file: File) => Promise<UploadDocumentResult>;
  createReservation: (
    data: Omit<Reservation, 'id' | 'status' | 'createdAt' | 'updatedAt'>,
    linkAgenda?: { guildId: string; agendaId: string }
  ) => { success: boolean; error?: string; reservation?: Reservation };
  approveReservation: (id: string, reason?: string) => { success: boolean; error?: string };
  rejectReservation: (id: string, reason: string) => { success: boolean; error?: string };
  cancelReservation: (id: string, reason?: string) => { success: boolean; error?: string };
  checkInReservation: (
    id: string,
    verification?: {
      dynamicQrToken?: string;
      userLat?: number;
      userLng?: number;
    }
  ) => { success: boolean; error?: string; distanceMeters?: number };
  verifyAdminQrScan: (rawQrPayload: string) => Promise<AdminQrVerifyResult>;
  refreshReservationsFromCloud: () => Promise<void>;
  autoOpenQrReservationId: string | null;
  setAutoOpenQrReservationId: (id: string | null) => void;
  expireGhostBooking: (id: string) => { success: boolean; error?: string };
  runAutoReleaseNow: () => number;
  saveRoom: (room: Room) => void;
  toggleRoomStatus: (roomId: string, status: Room['status']) => void;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  toasts: Toast[];
  addToast: (message: string, type?: Toast['type']) => void;
  removeToast: (id: string) => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function mapRemoteRoom(r: Record<string, unknown>): Room {
  const rawFacilities = r.facilities;
  let facilities: string[] = [];
  if (Array.isArray(rawFacilities)) {
    facilities = rawFacilities.map((f) => String(f));
  } else if (typeof rawFacilities === 'string') {
    try {
      const parsed = JSON.parse(rawFacilities);
      if (Array.isArray(parsed)) facilities = parsed.map(String);
    } catch {
      facilities = rawFacilities.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  const opening = String(r.opening_hour || r.openingHour || '08:00').slice(0, 5);
  const closing = String(r.closing_hour || r.closingHour || '17:00').slice(0, 5);

  return {
    id: String(r.id),
    name: String(r.name || 'Ruangan'),
    building: String(r.building || 'Gedung Kampus'),
    floor: Number(r.floor ?? 1),
    capacity: Number(r.capacity ?? 30),
    facilities,
    status: (String(r.status || 'ACTIVE').toUpperCase() as Room['status']),
    openingHour: opening,
    closingHour: closing,
    imageUrl: String(
      r.image_url ||
        r.imageUrl ||
        'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=800&q=80'
    ),
    description: String(r.description || ''),
    roomType: r.room_type ? (String(r.room_type).toUpperCase() as Room['roomType']) : undefined,
    baseKwhPerHour: r.base_kwh_per_hour != null ? Number(r.base_kwh_per_hour) : undefined,
  };
}

function mapRemoteReservation(r: Record<string, unknown>): Reservation {
  const rawNotes = r.notes ? String(r.notes) : '';
  const attachmentMatch = rawNotes.match(/\[Lampiran:\s*([^\]]+)\]/);
  const extractedRef = attachmentMatch?.[1]?.trim() || '';
  const cleanNotes = rawNotes.replace(/\s*\[Lampiran:\s*[^\]]+\]/g, '').trim();

  const remoteAttUrl = r.attachment_url ? String(r.attachment_url).trim() : '';
  const remoteAttName = r.attachment_name ? String(r.attachment_name).trim() : '';

  const resolvedAttUrl =
    remoteAttUrl ||
    (/^(https?:|data:|blob:)/.test(extractedRef) ? extractedRef : undefined);

  let resolvedAttName = remoteAttName || undefined;
  if (!resolvedAttName && extractedRef) {
    if (/^https?:\/\//.test(extractedRef)) {
      const lastSeg = extractedRef.split('/').pop() || 'Lampiran_Dokumen';
      const decoded = (() => {
        try {
          return decodeURIComponent(lastSeg);
        } catch {
          return lastSeg;
        }
      })();
      resolvedAttName = decoded.replace(/^\d{10,}_/, '') || decoded;
    } else {
      resolvedAttName = extractedRef;
    }
  } else if (!resolvedAttName && resolvedAttUrl) {
    const lastSeg = resolvedAttUrl.split('/').pop() || 'Lampiran_Dokumen';
    resolvedAttName = lastSeg.replace(/^\d{10,}_/, '') || lastSeg;
  }

  return {
    id: String(r.id),
    userId: String(r.user_id || ''),
    roomId: String(r.room_id || ''),
    userName: String(r.user_name || ''),
    organization: String(r.organization || ''),
    startTime: String(r.start_time || ''),
    endTime: String(r.end_time || ''),
    purpose: String(r.purpose || ''),
    participantCount: Number(r.participant_count ?? 1),
    additionalFacilities: r.additional_facilities ? String(r.additional_facilities) : '',
    notes: cleanNotes,
    attachmentFileName: resolvedAttName,
    attachmentUrl: resolvedAttUrl,
    status: String(r.status || 'PENDING') as Reservation['status'],
    guildId: r.guild_id ? String(r.guild_id) : undefined,
    checkedInAt: r.checked_in_at ? String(r.checked_in_at) : undefined,
    autoReleasedAt: r.auto_released_at ? String(r.auto_released_at) : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || r.created_at || new Date().toISOString()),
    autoCategory: r.auto_category ? String(r.auto_category) : undefined,
    isSpam: typeof r.is_spam === 'boolean' ? r.is_spam : undefined,
    noShowRiskScore: r.no_show_risk_score != null ? Number(r.no_show_risk_score) : undefined,
    isHighRiskNoShow: typeof r.is_high_risk_noshow === 'boolean' ? r.is_high_risk_noshow : undefined,
    approvalRecommendation: r.approval_recommendation ? String(r.approval_recommendation) : undefined,
    estimatedOccupancyHours:
      r.estimated_occupancy_hours != null ? Number(r.estimated_occupancy_hours) : undefined,
    estimatedEnergyKwh:
      r.estimated_energy_kwh != null ? Number(r.estimated_energy_kwh) : undefined,
    mlInferredAt: r.ml_inferred_at ? String(r.ml_inferred_at) : undefined,
  };
}

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUserState] = useState<User>(INITIAL_USERS[0]);
  const [allUsers, setAllUsers] = useState<User[]>(INITIAL_USERS);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [logs, setLogs] = useState<ReservationLog[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [unavailabilities, setUnavailabilities] = useState<RoomUnavailability[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationWebhookConfig[]>([]);
  const [externalLogs, setExternalLogs] = useState<ExternalNotificationLog[]>([]);
  const [reportSchedule, setReportSchedule] = useState<ReportAutoSchedule>(INITIAL_REPORT_SCHEDULE);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [verificationRequests, setVerificationRequests] = useState<User[]>([]);
  const [selectedRoomForBooking, setSelectedRoomForBooking] = useState<Room | null>(null);
  const [bookingSlotPrefill, setBookingSlotPrefill] = useState<BookingSlotPrefill | null>(null);
  const [autoOpenQrReservationId, setAutoOpenQrReservationId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = React.useCallback(
    (message: string, type: Toast['type'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        removeToast(id);
      }, 4500);
    },
    [removeToast]
  );

  // Load from local storage upon mount
  const refreshData = React.useCallback(() => {
    const loadedUsers = StorageService.getUsers();
    const loadedCurrentUser = StorageService.getCurrentUser();
    const loadedAuth = StorageService.isAuthenticated();
    const loadedRooms = StorageService.getRooms();
    const loadedReservations = StorageService.getReservations();
    const loadedLogs = StorageService.getLogs();
    const loadedNotifications = StorageService.getNotifications(
      loadedCurrentUser.id,
      loadedCurrentUser.role
    );
    const loadedGuilds = StorageService.getGuilds();
    const loadedUnavailabilities = StorageService.getUnavailabilities();
    const loadedIntegrations = StorageService.getIntegrations();
    const loadedExternalLogs = StorageService.getExternalLogs();
    const loadedReportSchedule = StorageService.getReportSchedule();

    setAllUsers(loadedUsers);
    setCurrentUserState(loadedCurrentUser);
    // Hanya izinkan status terautentikasi dari sesi Supabase nyata (bukan sisa sessionStorage mock)
    if (!loadedAuth) {
      setIsAuthenticated(false);
    }
    setRooms(loadedRooms);
    setReservations(loadedReservations);
    setLogs(loadedLogs);
    setNotifications(loadedNotifications);
    setGuilds(loadedGuilds);
    setUnavailabilities(loadedUnavailabilities);
    setIntegrations(loadedIntegrations);
    setExternalLogs(loadedExternalLogs);
    setReportSchedule(loadedReportSchedule);
  }, []);

  // Load & sync rooms from Supabase
  const fetchRoomsFromSupabase = React.useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('rooms')
        .select('*')
        .order('name', { ascending: true });

      if (!error && data && data.length > 0) {
        const mapped = data.map((r) => mapRemoteRoom(r as Record<string, unknown>));
        StorageService.syncRoomsFromRemote(mapped);
        setRooms(StorageService.getRooms());
      }
    } catch (e) {
      console.warn('Supabase rooms sync skipped:', e);
    }
  }, []);

  // Load & sync reservations (including ML columns) from Supabase
  const fetchFromSupabase = React.useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('reservations')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        const mapped = data.map((r) => mapRemoteReservation(r as Record<string, unknown>));
        StorageService.syncFromRemote(mapped);
        setReservations(StorageService.getReservations());
      }
    } catch (e) {
      console.warn('Supabase reservations sync skipped:', e);
    }
  }, []);

  // Load & sync bot_integrations, external_notification_logs, and academic_schedules from Supabase
  const mapSupabaseRowToGuild = React.useCallback((r: Record<string, unknown>): Guild => {
    const id = String(r.id);
    const createdAt = String(r.created_at || new Date().toISOString());
    const rawAgendas = r.agendas;

    let agendas: GuildAgenda[] = [];
    let members: GuildMember[] = [];
    let createdBy = '';

    if (Array.isArray(rawAgendas)) {
      agendas = rawAgendas as GuildAgenda[];
    } else if (rawAgendas && typeof rawAgendas === 'object') {
      const env = rawAgendas as Record<string, unknown>;
      if (Array.isArray(env.items)) agendas = env.items as GuildAgenda[];
      if (Array.isArray(env.members)) members = env.members as GuildMember[];
      if (env.createdBy) createdBy = String(env.createdBy);
    }

    if (members.length === 0 && Array.isArray(r.members)) {
      members = r.members as GuildMember[];
    }

    if (members.length === 0 && r.leader_name) {
      members = [
        {
          id: `gm-leader-${id}`,
          guildId: id,
          userId: createdBy || `leader-${id}`,
          userName: String(r.leader_name),
          userEmail: '',
          role: 'LEADER',
          joinedAt: createdAt,
        },
      ];
    }

    const validCategories: GuildCategory[] = ['UKM', 'HIMPUNAN', 'KOMUNITAS', 'TIM_PROYEK', 'LAB'];
    const rawCategory = String(r.category || 'UKM').toUpperCase() as GuildCategory;
    const category: GuildCategory = validCategories.includes(rawCategory) ? rawCategory : 'UKM';

    return {
      id,
      name: String(r.name || 'Guild Kampus'),
      category,
      description: String(r.description || ''),
      inviteCode: String(r.short_code || id.toUpperCase()),
      discordWebhookUrl: r.discord_channel_name ? String(r.discord_channel_name) : undefined,
      whatsappGroupId: r.whatsapp_group_name ? String(r.whatsapp_group_name) : undefined,
      createdBy: createdBy || members[0]?.userId || 'system',
      createdAt,
      members,
      agendas,
    };
  }, []);

  const upsertGuildToSupabase = React.useCallback((guild: Guild) => {
    const leader = guild.members.find((m) => m.role === 'LEADER') || guild.members[0];
    void supabase
      .from('guilds')
      .upsert(
        {
          id: guild.id,
          name: guild.name,
          short_code: guild.inviteCode,
          category: guild.category,
          description: guild.description,
          leader_name: leader?.userName || '',
          member_count: guild.members.length,
          accent_color: '#0d9488',
          whatsapp_group_name: guild.whatsappGroupId || null,
          discord_channel_name: guild.discordWebhookUrl || null,
          agendas: {
            items: guild.agendas,
            members: guild.members,
            createdBy: guild.createdBy,
          },
          created_at: guild.createdAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .then(({ error }) => {
        if (error) console.warn('Supabase guild upsert error:', error.message);
      });
  }, []);

  const fetchExtrasFromSupabase = React.useCallback(async () => {
    try {
      const [intRes, logRes, acadRes, guildsRes] = await Promise.all([
        supabase.from('bot_integrations').select('*'),
        supabase
          .from('external_notification_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(60),
        supabase
          .from('academic_schedules')
          .select('*')
          .order('start_time', { ascending: true }),
        supabase
          .from('guilds')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      if (!intRes.error && intRes.data && intRes.data.length > 0) {
        const mappedInts: IntegrationWebhookConfig[] = intRes.data
          .filter((r: Record<string, unknown>) => String(r.channel).toUpperCase() === 'DISCORD')
          .map((r: Record<string, unknown>) => ({
            id: String(r.id),
            channel: 'DISCORD' as const,
            guildId: r.guild_id ? String(r.guild_id) : undefined,
            label: String(r.label || ''),
            webhookUrl: String(r.webhook_url || ''),
            targetGroup: String(r.target_group || ''),
            apiKey: r.api_key ? String(r.api_key) : undefined,
            wahaSession: r.waha_session ? String(r.waha_session) : 'default',
            enabled: r.enabled !== false,
            events: Array.isArray(r.events) ? (r.events as IntegrationEventType[]) : [],
            updatedAt: String(r.updated_at || new Date().toISOString()),
          }));
        if (mappedInts.length > 0) {
          StorageService.syncIntegrationsFromRemote(mappedInts);
          setIntegrations(StorageService.getIntegrations());
        }
      }

      if (!logRes.error && logRes.data && logRes.data.length > 0) {
        const mappedLogs: ExternalNotificationLog[] = logRes.data
          .filter((r: Record<string, unknown>) => String(r.channel).toUpperCase() === 'DISCORD')
          .map((r: Record<string, unknown>) => ({
            id: String(r.id),
            channel: 'DISCORD' as const,
            eventType: String(r.event_type || 'GUILD_AGENDA') as IntegrationEventType,
            recipient: String(r.recipient || ''),
            title: String(r.title || ''),
            payloadPreview: String(r.payload_preview || ''),
            status:
              String(r.status).toUpperCase() === 'SENT'
                ? 'SENT'
                : String(r.status).toUpperCase() === 'FAILED'
                ? 'FAILED'
                : 'SIMULATED',
            createdAt: String(r.created_at || new Date().toISOString()),
          }));
        if (mappedLogs.length > 0) {
          StorageService.syncExternalLogsFromRemote(mappedLogs);
          setExternalLogs(StorageService.getExternalLogs());
        }
      }

      if (!acadRes.error && Array.isArray(acadRes.data)) {
        const mappedBlocks: RoomUnavailability[] = acadRes.data.map((r: Record<string, unknown>) => ({
          id: String(r.id),
          roomId: String(r.room_id),
          startTime: String(r.start_time),
          endTime: String(r.end_time),
          reason: String(r.reason || ''),
          source: String(r.source) === 'SARPRAS_MANUAL' ? 'SARPRAS_MANUAL' : 'ACADEMIC_SYNC',
          courseCode: r.course_code ? String(r.course_code) : undefined,
          courseName: r.course_name ? String(r.course_name) : undefined,
          lecturer: r.lecturer ? String(r.lecturer) : undefined,
          semester: r.semester ? String(r.semester) : undefined,
          syncedAt: r.synced_at ? String(r.synced_at) : undefined,
          createdAt: String(r.created_at || new Date().toISOString()),
        }));
        StorageService.syncUnavailabilitiesFromRemote(mappedBlocks);
        setUnavailabilities(StorageService.getUnavailabilities());
      }

      if (!guildsRes.error && guildsRes.data && guildsRes.data.length > 0) {
        const mappedGuilds = guildsRes.data.map((r: Record<string, unknown>) =>
          mapSupabaseRowToGuild(r)
        );
        StorageService.syncGuildsFromRemote(mappedGuilds);
        setGuilds(StorageService.getGuilds());
      }
    } catch (e) {
      console.warn('Supabase extras sync skipped:', e);
    }
  }, [mapSupabaseRowToGuild]);

  const fetchVerificationRequests = React.useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .neq('role', 'admin')
        .order('verification_submitted_at', { ascending: false, nullsFirst: false });

      if (error || !Array.isArray(data)) return;

      const mapped = data.map((row: Record<string, unknown>) =>
        mapSupabaseProfileToUser(
          {
            id: String(row.id),
            email: row.email ? String(row.email) : '',
          },
          row
        )
      );
      setVerificationRequests(mapped);
    } catch (e) {
      console.warn('Gagal mengambil antrean verifikasi UII:', e);
    }
  }, []);

  const loadProfileFromSupabase = React.useCallback(
    async (authUser: SupabaseAuthUserLike): Promise<User> => {
      let profileRow: Record<string, unknown> | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const { data } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authUser.id)
            .maybeSingle();

          if (data) {
            profileRow = data as Record<string, unknown>;
            break;
          }
        } catch {
          // retry briefly in case auth trigger is still committing
        }
        await new Promise((resolve) => setTimeout(resolve, 350));
      }

      const mapped = mapSupabaseProfileToUser(authUser, profileRow);
      StorageService.upsertAuthenticatedUser(mapped);
      setCurrentUserState(mapped);
      setAllUsers(StorageService.getUsers());
      setNotifications(StorageService.getNotifications(mapped.id, mapped.role));
      setIsAuthenticated(true);
      setAuthError(null);
      if (isAdminRole(mapped.role)) {
        void fetchVerificationRequests();
      } else {
        setVerificationRequests([]);
      }
      return mapped;
    },
    [fetchVerificationRequests]
  );

  const refreshProfile = React.useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await loadProfileFromSupabase(data.session.user);
    }
  }, [loadProfileFromSupabase]);

  const submitIdentityVerification = React.useCallback(
    async (data: {
      requestedRole: 'MAHASISWA' | 'DOSEN';
      fullName: string;
      nimNip: string;
      faculty: string;
      studyProgram: string;
      cohortYear?: string;
      phone?: string;
      idCardFile: File;
    }): Promise<{ success: boolean; error?: string }> => {
      const cleanName = data.fullName.trim();
      const cleanNim = data.nimNip.trim();
      if (!cleanName || !cleanNim) {
        return { success: false, error: 'Nama lengkap dan NIM/NIDN wajib diisi.' };
      }

      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(data.idCardFile.type)) {
        return {
          success: false,
          error: 'Format foto KTM/KTD harus JPG, PNG, atau WebP.',
        };
      }
      if (data.idCardFile.size > 5 * 1024 * 1024) {
        return {
          success: false,
          error: 'Ukuran foto KTM/KTD maksimal 5 MB.',
        };
      }

      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      const authUser = sessionData.session?.user;
      if (sessionErr || !authUser) {
        return { success: false, error: 'Sesi login tidak ditemukan. Silakan masuk ulang.' };
      }

      const ext =
        data.idCardFile.type === 'image/png'
          ? 'png'
          : data.idCardFile.type === 'image/webp'
          ? 'webp'
          : 'jpg';
      const ts = Date.now();
      const uploadTargets: Array<{ bucket: string; path: string }> = [
        { bucket: 'identity-cards', path: `${authUser.id}/id_card_${ts}.${ext}` },
        { bucket: 'avatars', path: `${authUser.id}/id_card_${ts}.${ext}` },
        { bucket: 'booking-documents', path: `${authUser.id}_id_card_${ts}.${ext}` },
      ];

      let uploadedPublicUrl = '';
      let lastUploadError = '';
      for (const target of uploadTargets) {
        const { error: uploadErr } = await supabase.storage
          .from(target.bucket)
          .upload(target.path, data.idCardFile, {
            upsert: true,
            contentType: data.idCardFile.type,
            cacheControl: '3600',
          });
        if (!uploadErr) {
          const { data: pubData } = supabase.storage
            .from(target.bucket)
            .getPublicUrl(target.path);
          if (pubData?.publicUrl) {
            uploadedPublicUrl = `${pubData.publicUrl}?t=${ts}`;
            break;
          }
        } else {
          lastUploadError = uploadErr.message;
        }
      }

      if (!uploadedPublicUrl) {
        return {
          success: false,
          error: `Gagal mengunggah foto kartu (${lastUploadError || 'Bucket belum tersedia'}). Jalankan migrasi 20261207_uii_identity_verification.sql di Supabase SQL Editor atau gunakan foto <= 2 MB.`,
        };
      }

      const idCardType = data.requestedRole === 'DOSEN' ? 'KTD' : 'KTM';
      const requestedRoleDb = data.requestedRole === 'DOSEN' ? 'dosen' : 'mahasiswa';
      const deptLabel = `${data.studyProgram} - ${data.faculty}`;

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          full_name: cleanName,
          nim_nip: cleanNim,
          requested_role: requestedRoleDb,
          institution: UII_INSTITUTION_NAME,
          faculty: data.faculty,
          study_program: data.studyProgram,
          cohort_year:
            data.requestedRole === 'MAHASISWA' ? data.cohortYear || null : null,
          department: deptLabel,
          phone: data.phone?.trim() || null,
          id_card_url: uploadedPublicUrl,
          id_card_type: idCardType,
          verification_status: 'PENDING',
          verification_submitted_at: new Date().toISOString(),
          verification_rejection_reason: null,
        })
        .eq('id', authUser.id);

      if (updateErr) {
        const lowerMsg = updateErr.message.toLowerCase();
        const isSchemaMissing =
          lowerMsg.includes('does not exist') ||
          lowerMsg.includes('schema cache') ||
          lowerMsg.includes('column');
        return {
          success: false,
          error: isSchemaMissing
            ? 'Kolom verifikasi pada tabel profiles belum dibuat. Jalankan file SQL 20261207_uii_identity_verification.sql di Supabase Dashboard -> SQL Editor.'
            : `Gagal menyimpan pengajuan verifikasi: ${updateErr.message}`,
        };
      }

      await loadProfileFromSupabase(authUser);
      addToast(
        'Pengajuan berhasil dikirim! Menunggu persetujuan Admin UII.',
        'success'
      );
      return { success: true };
    },
    [loadProfileFromSupabase, addToast]
  );

  const reviewIdentityVerification = React.useCallback(
    async (
      targetUserId: string,
      decision: 'APPROVED' | 'REJECTED',
      rejectionReason?: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (!isAdminRole(currentUser.role)) {
        return {
          success: false,
          error: 'Hanya Admin UII/Sarpras yang berwenang memverifikasi identitas.',
        };
      }

      const { error } = await supabase.rpc('admin_review_identity_verification', {
        p_target_user_id: targetUserId,
        p_decision: decision,
        p_rejection_reason: rejectionReason?.trim() || null,
      });

      if (error) {
        addToast(`Gagal memproses verifikasi: ${error.message}`, 'error');
        return { success: false, error: error.message };
      }

      await fetchVerificationRequests();
      addToast(
        decision === 'APPROVED'
          ? 'Identitas civitas UII disetujui. Akun kini aktif penuh!'
          : 'Pengajuan verifikasi ditolak. Pengguna diminta memperbaiki data.',
        decision === 'APPROVED' ? 'success' : 'warning'
      );
      return { success: true };
    },
    [currentUser.role, fetchVerificationRequests, addToast]
  );

  const updateProfile = React.useCallback(
    async (data: {
      fullName: string;
      phone?: string;
      avatarFile?: File | null;
      resetToGoogleAvatar?: boolean;
    }): Promise<{ success: boolean; error?: string }> => {
      const cleanName = data.fullName.trim();
      if (!cleanName) {
        return { success: false, error: 'Nama tampilan tidak boleh kosong.' };
      }
      if (cleanName.length > 100) {
        return { success: false, error: 'Nama tampilan maksimal 100 karakter.' };
      }
      const cleanPhone = (data.phone ?? '').trim();
      if (cleanPhone.length > 20) {
        return { success: false, error: 'Nomor WhatsApp / Telepon maksimal 20 karakter.' };
      }

      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      const authUser = sessionData.session?.user;
      if (sessionErr || !authUser) {
        return { success: false, error: 'Sesi login tidak ditemukan. Silakan login kembali.' };
      }

      let nextAvatarUrl: string | null | undefined = currentUser.avatarUrl;

      if (data.avatarFile) {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(data.avatarFile.type)) {
          return {
            success: false,
            error: 'Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.',
          };
        }
        if (data.avatarFile.size > 2 * 1024 * 1024) {
          return {
            success: false,
            error: 'Ukuran foto profil maksimal 2MB.',
          };
        }

        const ext =
          data.avatarFile.type === 'image/png'
            ? 'png'
            : data.avatarFile.type === 'image/webp'
            ? 'webp'
            : 'jpg';
        const storagePath = `${authUser.id}/avatar_${Date.now()}.${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(storagePath, data.avatarFile, {
            upsert: true,
            contentType: data.avatarFile.type,
            cacheControl: '3600',
          });

        if (uploadErr) {
          return {
            success: false,
            error: `Gagal mengunggah foto ke bucket avatars: ${uploadErr.message}`,
          };
        }

        const { data: pubData } = supabase.storage.from('avatars').getPublicUrl(storagePath);
        if (!pubData?.publicUrl) {
          return { success: false, error: 'Gagal mendapatkan URL publik foto profil.' };
        }
        nextAvatarUrl = `${pubData.publicUrl}?t=${Date.now()}`;
      } else if (data.resetToGoogleAvatar) {
        const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
        nextAvatarUrl =
          (meta.avatar_url ? String(meta.avatar_url) : null) ||
          (meta.picture ? String(meta.picture) : null);
      }

      const { data: updatedRow, error: updateErr } = await supabase
        .from('profiles')
        .update({
          full_name: cleanName,
          phone: cleanPhone || null,
          avatar_url: nextAvatarUrl ?? null,
        })
        .eq('id', authUser.id)
        .select('*')
        .maybeSingle();

      if (updateErr) {
        return {
          success: false,
          error: `Gagal menyimpan perubahan profil: ${updateErr.message}`,
        };
      }

      const mapped = mapSupabaseProfileToUser(
        authUser,
        (updatedRow as Record<string, unknown> | null) || {
          email: currentUser.email,
          full_name: cleanName,
          avatar_url: nextAvatarUrl ?? null,
          role: currentUser.role.toLowerCase(),
          department: currentUser.department,
          phone: cleanPhone || null,
        }
      );

      StorageService.upsertAuthenticatedUser(mapped);
      setCurrentUserState(mapped);
      setAllUsers(StorageService.getUsers());
      addToast('Profil berhasil diperbarui dan disinkronkan!', 'success');
      return { success: true };
    },
    [currentUser, addToast]
  );

  useEffect(() => {
    let isMounted = true;
    refreshData();

    const isFreshOAuthSession = () =>
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem('guildspace_fresh_oauth') === '1';

    const initSupabaseAuth = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!isMounted) return;

        if (!error && data.session?.user) {
          const mapped = await loadProfileFromSupabase(data.session.user);
          if (
            !isFreshOAuthSession() &&
            !isAdminRole(mapped.role) &&
            mapped.verificationStatus === 'UNVERIFIED'
          ) {
            await supabase.auth.signOut();
            StorageService.logout();
            setIsAuthenticated(false);
          }
          await Promise.all([
            fetchRoomsFromSupabase(),
            fetchFromSupabase(),
            fetchExtrasFromSupabase(),
          ]);
        } else {
          StorageService.logout();
          setIsAuthenticated(false);
          await Promise.all([
            fetchRoomsFromSupabase(),
            fetchFromSupabase(),
            fetchExtrasFromSupabase(),
          ]);
        }
      } catch {
        if (isMounted) {
          StorageService.logout();
          setIsAuthenticated(false);
        }
      } finally {
        if (isMounted) {
          setIsAuthLoading(false);
        }
      }
    };

    void initSupabaseAuth();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'SIGNED_OUT' || !session?.user) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem('guildspace_fresh_oauth');
        }
        StorageService.logout();
        setIsAuthenticated(false);
        setActiveTab('dashboard');
        setIsAuthLoading(false);
        return;
      }

      if (event === 'SIGNED_IN' && typeof window !== 'undefined') {
        window.sessionStorage.setItem('guildspace_fresh_oauth', '1');
      }

      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED' ||
        event === 'INITIAL_SESSION'
      ) {
        const mapped = await loadProfileFromSupabase(session.user);
        if (
          event === 'INITIAL_SESSION' &&
          !isFreshOAuthSession() &&
          !isAdminRole(mapped.role) &&
          mapped.verificationStatus === 'UNVERIFIED'
        ) {
          await supabase.auth.signOut();
          StorageService.logout();
          setIsAuthenticated(false);
        }
        setIsAuthLoading(false);
        void fetchRoomsFromSupabase();
        void fetchFromSupabase();
        void fetchExtrasFromSupabase();
      }
    });

    // Subscribe to realtime changes for reservations (Mobile Flutter <-> Web)
    const reservationsChannel = supabase
      .channel('guildspace_realtime_reservations')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reservations' },
        (payload) => {
          fetchFromSupabase();
          if (payload.eventType === 'INSERT') {
            const p = payload.new as Record<string, unknown>;
            addToast(`Pemesanan baru tersinkronisasi: "${String(p.purpose || p.id)}"`, 'info');
          } else if (payload.eventType === 'UPDATE') {
            const p = payload.new as Record<string, unknown>;
            addToast(`Status reservasi ${String(p.id)} diperbarui: ${String(p.status)}`, 'info');
          }
        }
      )
      .subscribe();

    // Subscribe to realtime changes for rooms
    const roomsChannel = supabase
      .channel('guildspace_realtime_rooms')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms' },
        () => {
          fetchRoomsFromSupabase();
        }
      )
      .subscribe();

    // Subscribe to realtime changes for bot integrations, logs, and academic schedules
    const extrasChannel = supabase
      .channel('guildspace_realtime_extras')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bot_integrations' }, () => {
        void fetchExtrasFromSupabase();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'external_notification_logs' },
        () => {
          void fetchExtrasFromSupabase();
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'academic_schedules' }, () => {
        void fetchExtrasFromSupabase();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guilds' }, () => {
        void fetchExtrasFromSupabase();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void refreshProfile();
        if (isAdminRole(StorageService.getCurrentUser().role)) {
          void fetchVerificationRequests();
        }
      })
      .subscribe();

    // Periodic 15-minute Anti Ghost-Booking Auto-Release sweep (khusus Admin Sarpras agar tidak spam & tersinkronisasi ke Supabase)
    const autoReleaseInterval = setInterval(() => {
      const actor = StorageService.getCurrentUser();
      if (!isAdminRole(actor.role)) return;
      const released = StorageService.runAutoReleaseSweep(actor);
      if (released.length > 0) {
        refreshData();
        addToast(
          `Auto-Release: ${released.length} reservasi dilepas otomatis (tidak check-in > 15 menit).`,
          'warning'
        );
        void supabase
          .from('reservations')
          .update({ status: 'CANCELLED_GHOST' })
          .in(
            'id',
            released.map((r) => r.id)
          );
      }
    }, 30000);

    return () => {
      isMounted = false;
      clearInterval(autoReleaseInterval);
      authSubscription.unsubscribe();
      supabase.removeChannel(reservationsChannel);
      supabase.removeChannel(roomsChannel);
      supabase.removeChannel(extrasChannel);
    };
  }, [
    refreshData,
    loadProfileFromSupabase,
    refreshProfile,
    fetchVerificationRequests,
    fetchRoomsFromSupabase,
    fetchFromSupabase,
    fetchExtrasFromSupabase,
    addToast,
  ]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback`
        : process.env.NEXT_PUBLIC_AUTH_REDIRECT_URL || 'http://localhost:3000/auth/callback';

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      const msg = error.message || 'Gagal memulai login Google OAuth.';
      setAuthError(msg);
      addToast(msg, 'error');
    }
  };

  const dispatchExternalNotification = React.useCallback(
    async (
      eventType: IntegrationEventType,
      title: string,
      message: string,
      options?: {
        channelFilter?: 'WHATSAPP' | 'DISCORD';
        guildId?: string;
        forceTest?: boolean;
        overrideConfig?: IntegrationWebhookConfig;
      }
    ): Promise<{ status: 'SENT' | 'SIMULATED' | 'FAILED'; note?: string; count: number }> => {
      const activeConfigs = options?.overrideConfig
        ? [options.overrideConfig]
        : StorageService.getIntegrations().filter((cfg) => {
            if (cfg.channel !== 'DISCORD') return false;
            if (!options?.forceTest && !cfg.enabled) return false;
            if (options?.channelFilter && cfg.channel !== options.channelFilter) return false;
            if (options?.forceTest) return true;
            return cfg.events.includes(eventType);
          });

      let lastStatus: 'SENT' | 'SIMULATED' | 'FAILED' = 'SIMULATED';
      let lastNote: string | undefined;

      for (const cfg of activeConfigs) {
        let status: 'SENT' | 'SIMULATED' | 'FAILED' = 'SIMULATED';
        let preview =
          cfg.channel === 'DISCORD'
            ? `[Discord Embed -> ${cfg.targetGroup}] **${title}**\n${message}`
            : `[WhatsApp Bot -> ${cfg.targetGroup}] *${title}*\n${message}`;

        try {
          const res = await fetch('/api/integrations/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              channel: cfg.channel,
              webhookUrl: cfg.webhookUrl,
              targetGroup: cfg.targetGroup,
              apiKey: cfg.apiKey,
              wahaSession: cfg.wahaSession,
              eventType,
              title,
              message,
            }),
          });
          const json = await res.json().catch(() => null);
          if (json) {
            status = json.status || (res.ok ? 'SIMULATED' : 'FAILED');
            preview = json.payloadPreview || preview;
            lastNote = json.note || json.error;
          } else if (!res.ok) {
            status = 'FAILED';
            lastNote = `Server mengembalikan HTTP ${res.status}`;
          }
        } catch (err) {
          status = 'FAILED';
          lastNote =
            err instanceof Error ? err.message : 'Gagal menghubungi endpoint notifikasi.';
        }

        lastStatus = status;

        const createdLog = StorageService.appendExternalLog({
          channel: cfg.channel,
          eventType,
          recipient: cfg.targetGroup,
          title,
          payloadPreview: lastNote && status === 'FAILED' ? `${preview}\n\n[Error] ${lastNote}` : preview,
          status,
        });

        void supabase.from('external_notification_logs').upsert({
          id: createdLog.id,
          channel: createdLog.channel,
          event_type: createdLog.eventType,
          recipient: createdLog.recipient,
          title: createdLog.title,
          payload_preview: createdLog.payloadPreview,
          status: createdLog.status,
          created_at: createdLog.createdAt,
        });
      }

      setExternalLogs(StorageService.getExternalLogs());
      return { status: lastStatus, note: lastNote, count: activeConfigs.length };
    },
    []
  );

  const logout = async () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('guildspace_fresh_oauth');
    }
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore remote signout errors
    }
    StorageService.logout();
    setIsAuthenticated(false);
    setActiveTab('dashboard');
    addToast('Anda telah berhasil keluar (Logout).', 'info');
  };

  const setCurrentUser = (user: User) => {
    StorageService.setCurrentUser(user);
    setCurrentUserState(user);
    setNotifications(StorageService.getNotifications(user.id, user.role));
  };

  // Upload dokumen lampiran ke Supabase Storage (booking-documents + fallback bucket gambar)
  const uploadBookingDocument = async (file: File): Promise<UploadDocumentResult> => {
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const ts = Date.now();
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData.session?.user?.id || 'shared';

    const lower = cleanFileName.toLowerCase();
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif)$/i.test(lower);
    const ext = lower.endsWith('.png')
      ? 'png'
      : lower.endsWith('.webp')
      ? 'webp'
      : 'jpg';
    const contentType =
      file.type ||
      (isImage
        ? `image/${ext === 'jpg' ? 'jpeg' : ext}`
        : lower.endsWith('.pdf')
        ? 'application/pdf'
        : 'application/octet-stream');

    const uploadTargets: Array<{ bucket: string; path: string }> = [
      { bucket: 'booking-documents', path: `${uid}/${ts}_${cleanFileName}` },
    ];
    if (isImage) {
      uploadTargets.push(
        { bucket: 'identity-cards', path: `${uid}/doc_${ts}.${ext}` },
        { bucket: 'avatars', path: `${uid}/doc_${ts}.${ext}` }
      );
    }

    for (const target of uploadTargets) {
      try {
        const { error } = await supabase.storage
          .from(target.bucket)
          .upload(target.path, file, {
            upsert: true,
            contentType,
            cacheControl: '3600',
          });

        if (!error) {
          const { data: pubData } = supabase.storage
            .from(target.bucket)
            .getPublicUrl(target.path);

          if (pubData?.publicUrl) {
            return {
              url: `${pubData.publicUrl}?t=${ts}`,
              fileName: file.name,
              isRemote: true,
            };
          }
        }
      } catch {
        // lanjut ke fallback bucket berikutnya
      }
    }

    // Fallback lokal menggunakan Base64 Data URL agar lampiran tetap dapat dilihat Admin meski offline / RLS membatasi
    if (file.size <= 3 * 1024 * 1024 && typeof FileReader !== 'undefined') {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : file.name);
        reader.onerror = () => resolve(typeof URL !== 'undefined' ? URL.createObjectURL(file) : file.name);
        reader.readAsDataURL(file);
      });
      return {
        url: dataUrl,
        fileName: file.name,
        isRemote: false,
      };
    }

    const localUrl = typeof URL !== 'undefined' ? URL.createObjectURL(file) : file.name;
    return {
      url: localUrl,
      fileName: file.name,
      isRemote: false,
    };
  };

  // Upload foto ruangan ke Supabase Storage (fallback ke Base64 terkompresi agar aman di localStorage)
  const uploadRoomImage = async (file: File): Promise<UploadDocumentResult> => {
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `rooms/${Date.now()}_${cleanFileName}`;

    for (const bucket of ['room-images', 'booking-documents']) {
      try {
        const { error } = await supabase.storage
          .from(bucket)
          .upload(storagePath, file, { upsert: true, contentType: file.type || 'image/jpeg' });

        if (!error) {
          const { data: pubData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
          if (pubData?.publicUrl) {
            return {
              url: pubData.publicUrl,
              fileName: file.name,
              isRemote: true,
            };
          }
        }
      } catch {
        // Coba bucket berikutnya atau fallback lokal
      }
    }

    // Fallback: kompres gambar ke max lebar 960px (JPEG 0.82) agar hemat kuota localStorage & DB
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      try {
        const compressedDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const maxWidth = 960;
              const scale = img.width > maxWidth ? maxWidth / img.width : 1;
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(img.width * scale));
              canvas.height = Math.max(1, Math.round(img.height * scale));
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(typeof reader.result === 'string' ? reader.result : '');
                return;
              }
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              resolve(canvas.toDataURL('image/jpeg', 0.82));
            };
            img.onerror = () => reject(new Error('Gagal memproses gambar.'));
            img.src = typeof reader.result === 'string' ? reader.result : '';
          };
          reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
          reader.readAsDataURL(file);
        });

        if (compressedDataUrl) {
          return {
            url: compressedDataUrl,
            fileName: file.name,
            isRemote: false,
          };
        }
      } catch {
        // lanjut ke fallback terakhir
      }
    }

    const fallbackUrl = typeof URL !== 'undefined' ? URL.createObjectURL(file) : '';
    return {
      url: fallbackUrl,
      fileName: file.name,
      isRemote: false,
    };
  };

  const createReservation = (
    data: Omit<Reservation, 'id' | 'status' | 'createdAt' | 'updatedAt'>,
    linkAgenda?: { guildId: string; agendaId: string }
  ) => {
    const res = StorageService.createReservation(data);
    if (res.success && res.reservation) {
      const r = res.reservation;
      if (linkAgenda) {
        StorageService.linkAgendaReservation(linkAgenda.guildId, linkAgenda.agendaId, r.id, r.roomId);
        const linkedGuild = StorageService.getGuilds().find((g) => g.id === linkAgenda.guildId);
        if (linkedGuild) upsertGuildToSupabase(linkedGuild);
      }
      refreshData();
      addToast(`Pengajuan berhasil terkirim! No. ID: ${r.id}`, 'success');

      const roomName = StorageService.getRooms().find((rm) => rm.id === r.roomId)?.name || r.roomId;
      void dispatchExternalNotification(
        'BOOKING_CREATED',
        `Pengajuan Baru ${r.id}`,
        `${r.userName} (${r.organization}) mengajukan ${roomName} untuk "${r.purpose}".`,
        { guildId: r.guildId }
      );

      // Sync ke Supabase termasuk lampiran & kolom ML (selalu tanamkan URL cloud https:// di notes & attachment_url)
      const remoteAttachmentUrl =
        r.attachmentUrl && /^https?:\/\//.test(r.attachmentUrl) ? r.attachmentUrl : null;
      const attachmentRef = remoteAttachmentUrl || r.attachmentFileName || '';
      const strippedNotes = (r.notes || '').replace(/\s*\[Lampiran:\s*[^\]]+\]/g, '').trim();
      const syncedNotes = attachmentRef
        ? `${strippedNotes ? `${strippedNotes}\n` : ''}[Lampiran: ${attachmentRef}]`
        : strippedNotes || null;

      const minimalPayload = {
        id: r.id,
        user_id: r.userId,
        room_id: r.roomId,
        user_name: r.userName,
        organization: r.organization,
        start_time: r.startTime,
        end_time: r.endTime,
        purpose: r.purpose,
        participant_count: r.participantCount,
        additional_facilities: r.additionalFacilities || null,
        notes: syncedNotes,
        status: 'PENDING',
      };

      const basePayload = {
        ...minimalPayload,
        attachment_name: r.attachmentFileName || null,
        attachment_url: remoteAttachmentUrl,
      };

      const fullMlPayload = {
        ...basePayload,
        auto_category: r.autoCategory || null,
        is_spam: r.isSpam ?? false,
        no_show_risk_score: r.noShowRiskScore ?? null,
        is_high_risk_noshow: r.isHighRiskNoShow ?? false,
        approval_recommendation: r.approvalRecommendation || null,
        estimated_occupancy_hours: r.estimatedOccupancyHours ?? null,
        estimated_energy_kwh: r.estimatedEnergyKwh ?? null,
        ml_inferred_at: r.mlInferredAt || null,
      };

      supabase
        .from('reservations')
        .insert(fullMlPayload)
        .then(async ({ error }) => {
          if (error) {
            const { error: baseErr } = await supabase.from('reservations').insert(basePayload);
            if (baseErr) {
              await supabase.from('reservations').insert(minimalPayload);
            }
          }
          fetchFromSupabase();
        });
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const approveReservation = (id: string, reason?: string) => {
    if (!isAdminRole(currentUser.role)) {
      const errMsg = 'Akses ditolak: Hanya Admin Sarpras yang berwenang menyetujui reservasi.';
      addToast(errMsg, 'error');
      return { success: false, error: errMsg };
    }
    const res = StorageService.updateReservationStatus(id, 'APPROVED', currentUser, reason);
    if (res.success) {
      refreshData();
      addToast('Reservasi telah disetujui.', 'success');

      const target = StorageService.getReservations().find((r) => r.id === id);
      const roomName = StorageService.getRooms().find((rm) => rm.id === target?.roomId)?.name || '';
      void dispatchExternalNotification(
        'BOOKING_APPROVED',
        `Reservasi ${id} Disetujui`,
        `Ruangan ${roomName} untuk "${target?.purpose || id}" resmi disetujui. Wajib QR Check-In maksimal 15 menit setelah mulai.`
      );

      supabase
        .from('reservations')
        .update({ status: 'APPROVED' })
        .eq('id', id)
        .then(() => fetchFromSupabase());
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const rejectReservation = (id: string, reason: string) => {
    if (!isAdminRole(currentUser.role)) {
      const errMsg = 'Akses ditolak: Hanya Admin Sarpras yang berwenang menolak reservasi.';
      addToast(errMsg, 'error');
      return { success: false, error: errMsg };
    }
    const res = StorageService.updateReservationStatus(id, 'REJECTED', currentUser, reason);
    if (res.success) {
      refreshData();
      addToast('Pengajuan reservasi telah ditolak.', 'warning');

      void dispatchExternalNotification(
        'BOOKING_REJECTED',
        `Reservasi ${id} Ditolak`,
        `Pengajuan reservasi ${id} ditolak oleh Admin Sarpras. Alasan: ${reason}`
      );

      supabase
        .from('reservations')
        .update({
          status: 'REJECTED',
          notes: `[Ditolak: ${reason}]`,
        })
        .eq('id', id)
        .then(() => fetchFromSupabase());
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const cancelReservation = (id: string, reason?: string) => {
    const res = StorageService.updateReservationStatus(
      id,
      'CANCELLED',
      currentUser,
      reason || 'Dibatalkan oleh pemesan.'
    );
    if (res.success) {
      refreshData();
      addToast('Reservasi berhasil dibatalkan.', 'info');

      supabase
        .from('reservations')
        .update({ status: 'CANCELLED' })
        .eq('id', id)
        .then(() => fetchFromSupabase());
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const checkInReservation = (
    id: string,
    verification?: {
      dynamicQrToken?: string;
      userLat?: number;
      userLng?: number;
    }
  ): { success: boolean; error?: string; distanceMeters?: number } => {
    const target = StorageService.getReservations().find((r) => r.id === id);
    const room = StorageService.getRooms().find((rm) => rm.id === target?.roomId);

    let distanceMeters: number | undefined;

    if (target && verification?.dynamicQrToken) {
      const tokenCheck = verifyDynamicQrToken(target, verification.dynamicQrToken);
      if (!tokenCheck.valid) {
        addToast(tokenCheck.reason || 'Token QR dinamis tidak valid.', 'error');
        return { success: false, error: tokenCheck.reason };
      }
    }

    if (verification?.userLat != null && verification?.userLng != null) {
      const geoCheck = validateGeofence(verification.userLat, verification.userLng, room);
      distanceMeters = geoCheck.distanceMeters;
      if (!geoCheck.valid) {
        addToast(geoCheck.message, 'error');
        return { success: false, error: geoCheck.message, distanceMeters };
      }
    }

    const res = StorageService.checkInReservation(id, currentUser, {
      dynamicQrToken: verification?.dynamicQrToken,
      userLat: verification?.userLat,
      userLng: verification?.userLng,
      distanceMeters,
    });
    if (res.success) {
      refreshData();
      addToast(
        distanceMeters != null
          ? `QR Dinamis & Geofencing (${distanceMeters}m) Terverifikasi! Ruangan Aktif Digunakan.`
          : 'Presensi Fisik Berhasil! Ruangan saat ini Aktif Digunakan.',
        'success'
      );
      void dispatchExternalNotification(
        'CHECK_IN',
        `QR Check-In Berhasil (${id})`,
        `${currentUser.name} berhasil check-in di ${room?.name || 'ruangan'}${
          distanceMeters != null ? ` (radius ${distanceMeters}m terverifikasi)` : ''
        }.`
      );
      supabase
        .from('reservations')
        .update({ status: 'IN_USE' })
        .eq('id', id)
        .then(() => fetchFromSupabase());
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return { ...res, distanceMeters };
  };

  const refreshReservationsFromCloud = React.useCallback(async () => {
    await fetchFromSupabase();
  }, [fetchFromSupabase]);

  const verifyAdminQrScan = async (rawQrPayload: string): Promise<AdminQrVerifyResult> => {
    if (!isAdminRole(currentUser.role)) {
      const errMsg =
        'Akses ditolak: Hanya Admin Sarpras yang berwenang memverifikasi QR reservasi.';
      addToast(errMsg, 'error');
      return { success: false, action: 'ERROR', message: errMsg };
    }

    const parsed = parseReservationQrPayload(rawQrPayload);
    if (!parsed.valid || !parsed.reservationId) {
      const errMsg = parsed.error || 'Format QR tidak dikenali sebagai bukti reservasi GuildSpace.';
      addToast(errMsg, 'error');
      return { success: false, action: 'ERROR', message: errMsg };
    }

    let target = StorageService.getReservations().find(
      (r) => r.id.toLowerCase() === parsed.reservationId!.toLowerCase()
    );

    try {
      const { data: remoteRow } = await supabase
        .from('reservations')
        .select('*')
        .ilike('id', parsed.reservationId)
        .maybeSingle();

      if (remoteRow) {
        const mapped = mapRemoteReservation(remoteRow as Record<string, unknown>);
        StorageService.syncFromRemote([mapped]);
        target = StorageService.getReservations().find((r) => r.id === mapped.id) || mapped;
      }
    } catch (e) {
      console.warn('Supabase reservation lookup for QR scan skipped:', e);
    }

    if (!target) {
      const errMsg = 'Bukti QR tidak valid: Reservasi tidak ditemukan di sistem.';
      addToast(errMsg, 'error');
      return { success: false, action: 'ERROR', message: errMsg };
    }

    const roomName =
      StorageService.getRooms().find((rm) => rm.id === target!.roomId)?.name || target.roomId;

    let requesterUser =
      StorageService.getUsers().find((u) => u.id === target!.userId) ||
      allUsers.find((u) => u.id === target!.userId);

    if (!requesterUser && target.userId) {
      try {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', target.userId)
          .maybeSingle();
        if (profileRow?.role) {
          requesterUser = {
            id: target.userId,
            name: target.userName,
            email: '',
            role: String(profileRow.role).toUpperCase() as UserRole,
            department: '',
          };
        }
      } catch {
        // fallback ke label default jika query profil dilewati
      }
    }

    const requesterRoleLabel = requesterUser
      ? getRoleDisplayLabel(requesterUser.role)
      : 'Mahasiswa / Dosen';

    if (parsed.roomId && parsed.roomId !== target.roomId) {
      const errMsg = 'Bukti QR tidak cocok dengan ruangan pada reservasi ini.';
      addToast(errMsg, 'error');
      return {
        success: false,
        action: 'ERROR',
        message: errMsg,
        reservation: target,
        roomName,
        requesterRoleLabel,
      };
    }

    if (parsed.proofToken) {
      const proofCheck = verifyReservationProofToken(target, parsed.proofToken);
      if (!proofCheck.valid) {
        const errMsg = proofCheck.reason || 'Token bukti QR tidak valid.';
        addToast(errMsg, 'error');
        return {
          success: false,
          action: 'ERROR',
          message: errMsg,
          reservation: target,
          roomName,
          requesterRoleLabel,
        };
      }
    } else if (parsed.dynamicToken) {
      const tokenCheck = verifyDynamicQrToken(target, parsed.dynamicToken);
      if (!tokenCheck.valid) {
        const errMsg = tokenCheck.reason || 'Token QR dinamis kedaluwarsa atau tidak cocok.';
        addToast(errMsg, 'error');
        return {
          success: false,
          action: 'ERROR',
          message: errMsg,
          reservation: target,
          roomName,
          requesterRoleLabel,
        };
      }
    } else if (parsed.source !== 'MANUAL_ID') {
      const errMsg = 'QR tidak menyertakan token verifikasi bukti reservasi.';
      addToast(errMsg, 'error');
      return {
        success: false,
        action: 'ERROR',
        message: errMsg,
        reservation: target,
        roomName,
        requesterRoleLabel,
      };
    }

    const tokenUsed = parsed.proofToken || parsed.dynamicToken || null;

    if (target.status === 'PENDING') {
      const res = StorageService.updateReservationStatus(
        target.id,
        'APPROVED',
        currentUser,
        'Bukti QR Reservasi valid — otomatis disetujui melalui Scan QR Admin.'
      );
      if (!res.success) {
        const errMsg = res.error || 'Gagal menyetujui reservasi.';
        addToast(errMsg, 'error');
        return {
          success: false,
          action: 'ERROR',
          message: errMsg,
          reservation: target,
          roomName,
          requesterRoleLabel,
        };
      }

      try {
        const { error: sbErr } = await supabase
          .from('reservations')
          .update({
            status: 'APPROVED',
            dynamic_qr_token: tokenUsed,
            updated_at: new Date().toISOString(),
          })
          .eq('id', target.id);
        if (sbErr) {
          await supabase.from('reservations').update({ status: 'APPROVED' }).eq('id', target.id);
        }
        await fetchFromSupabase();
      } catch (e) {
        console.warn('Supabase approve via QR sync skipped:', e);
      }

      refreshData();
      const updated =
        StorageService.getReservations().find((r) => r.id === target!.id) || {
          ...target,
          status: 'APPROVED' as const,
        };
      addToast(`Bukti QR valid! Reservasi ${target.id} otomatis disetujui Admin.`, 'success');
      void dispatchExternalNotification(
        'BOOKING_APPROVED',
        `Reservasi ${target.id} Disetujui via QR`,
        `Bukti QR ${target.userName} (${requesterRoleLabel}) untuk ${roomName} terverifikasi dan disetujui langsung oleh Admin.`
      );

      return {
        success: true,
        action: 'APPROVED',
        message: 'Bukti QR valid! Reservasi otomatis disetujui oleh Admin.',
        reservation: updated,
        roomName,
        requesterRoleLabel,
      };
    }

    if (target.status === 'APPROVED') {
      const res = StorageService.checkInReservation(target.id, currentUser, {
        dynamicQrToken: tokenUsed || undefined,
      });
      if (!res.success) {
        const errMsg = res.error || 'Gagal memverifikasi check-in QR.';
        addToast(errMsg, 'error');
        return {
          success: false,
          action: 'ERROR',
          message: errMsg,
          reservation: target,
          roomName,
          requesterRoleLabel,
        };
      }

      const checkedInAt = new Date().toISOString();
      try {
        const { error: sbErr } = await supabase
          .from('reservations')
          .update({
            status: 'IN_USE',
            checked_in_at: checkedInAt,
            dynamic_qr_token: tokenUsed,
            updated_at: checkedInAt,
          })
          .eq('id', target.id);
        if (sbErr) {
          await supabase.from('reservations').update({ status: 'IN_USE' }).eq('id', target.id);
        }
        await fetchFromSupabase();
      } catch (e) {
        console.warn('Supabase check-in via QR sync skipped:', e);
      }

      refreshData();
      const updated =
        StorageService.getReservations().find((r) => r.id === target!.id) || {
          ...target,
          status: 'IN_USE' as const,
          checkedInAt,
        };
      addToast(
        `Check-In QR ${target.id} terverifikasi Admin! Ruangan kini Aktif Digunakan.`,
        'success'
      );
      void dispatchExternalNotification(
        'CHECK_IN',
        `QR Check-In Terverifikasi Admin (${target.id})`,
        `${target.userName} (${requesterRoleLabel}) telah diverifikasi hadir oleh Admin di ${roomName}.`
      );

      return {
        success: true,
        action: 'CHECKED_IN',
        message: 'Check-In QR terverifikasi Admin! Ruangan kini Aktif Digunakan.',
        reservation: updated,
        roomName,
        requesterRoleLabel,
      };
    }

    if (target.status === 'IN_USE') {
      const infoMsg =
        'Reservasi ini sudah diverifikasi sebelumnya dan ruangan sedang Aktif Digunakan.';
      addToast(`Reservasi ${target.id} sudah berstatus Aktif Digunakan.`, 'info');
      return {
        success: true,
        action: 'ALREADY_VERIFIED',
        message: infoMsg,
        reservation: target,
        roomName,
        requesterRoleLabel,
      };
    }

    const errMsg = `Reservasi ${target.id} berstatus ${target.status} dan tidak dapat diverifikasi.`;
    addToast(errMsg, 'error');
    return {
      success: false,
      action: 'ERROR',
      message: errMsg,
      reservation: target,
      roomName,
      requesterRoleLabel,
    };
  };

  const expireGhostBooking = (id: string) => {
    const res = StorageService.expireGhostBooking(id, currentUser);
    if (res.success) {
      refreshData();
      addToast(
        'Auto-Release 15 menit: Reservasi dilepas otomatis (Ghost-Booking Terdeteksi).',
        'warning'
      );
      const target = StorageService.getReservations().find((r) => r.id === id);
      const roomName = StorageService.getRooms().find((rm) => rm.id === target?.roomId)?.name || '';
      void dispatchExternalNotification(
        'AUTO_RELEASE',
        `Auto-Release Ghost Booking (${id})`,
        `Ruangan ${roomName} dilepas otomatis karena tidak ada QR Check-In dalam 15 menit. Slot kini tersedia untuk komunitas lain.`
      );
      supabase
        .from('reservations')
        .update({ status: 'CANCELLED_GHOST' })
        .eq('id', id)
        .then(() => fetchFromSupabase());
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const runAutoReleaseNow = () => {
    const released = StorageService.runAutoReleaseSweep(currentUser);
    if (released.length > 0) {
      refreshData();
      addToast(
        `Auto-Release selesai: ${released.length} jadwal ghost-booking dilepas.`,
        'warning'
      );
      void supabase
        .from('reservations')
        .update({ status: 'CANCELLED_GHOST' })
        .in(
          'id',
          released.map((r) => r.id)
        );
    } else {
      addToast('Pemindaian selesai: Tidak ada booking melewati batas check-in 15 menit.', 'info');
    }
    return released.length;
  };

  // Guild Hub Actions
  const createGuild = (data: {
    name: string;
    category: GuildCategory;
    description: string;
    discordWebhookUrl?: string;
    whatsappGroupId?: string;
  }) => {
    const res = StorageService.createGuild(data, currentUser);
    if (res.success && res.guild) {
      upsertGuildToSupabase(res.guild);
      refreshData();
      addToast(`Guild "${res.guild.name}" berhasil dibuat! Kode: ${res.guild.inviteCode}`, 'success');
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const joinGuild = (guildIdOrCode: string) => {
    const res = StorageService.joinGuild(guildIdOrCode, currentUser);
    if (res.success && res.guild) {
      upsertGuildToSupabase(res.guild);
      refreshData();
      addToast(`Berhasil bergabung ke Guild "${res.guild.name}"!`, 'success');
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const leaveGuild = (guildId: string) => {
    const res = StorageService.leaveGuild(guildId, currentUser.id);
    if (res.success) {
      const updated = StorageService.getGuilds().find((g) => g.id === guildId);
      if (updated) upsertGuildToSupabase(updated);
      refreshData();
      addToast('Anda telah keluar dari Guild.', 'info');
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const updateGuildMemberRole = (
    guildId: string,
    targetUserId: string,
    newRole: GuildMemberRole
  ) => {
    const res = StorageService.updateGuildMemberRole(guildId, targetUserId, newRole);
    if (res.success) {
      const updated = StorageService.getGuilds().find((g) => g.id === guildId);
      if (updated) upsertGuildToSupabase(updated);
      refreshData();
      addToast(`Peran anggota berhasil diperbarui menjadi ${newRole}.`, 'success');
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  const addGuildAgenda = (
    guildId: string,
    agendaData: Omit<GuildAgenda, 'id' | 'guildId' | 'createdAt' | 'createdBy'>
  ) => {
    const res = StorageService.addGuildAgenda(guildId, {
      ...agendaData,
      createdBy: currentUser.id,
    });
    if (res.success && res.agenda && res.guild) {
      upsertGuildToSupabase(res.guild);
      refreshData();
      addToast(`Agenda "${res.agenda.title}" dibagikan ke anggota ${res.guild.name}.`, 'success');
      if (res.agenda.notifyExternal) {
        void dispatchExternalNotification(
          'GUILD_AGENDA',
          `Agenda Guild: ${res.guild.name}`,
          `📅 ${res.agenda.title}\n🕒 ${new Date(res.agenda.startTime).toLocaleString('id-ID')}\n📝 ${res.agenda.description || 'Koordinasi anggota komunitas.'}`,
          { guildId }
        );
      }
    } else if (res.error) {
      addToast(res.error, 'error');
    }
    return res;
  };

  // Academic / Sarpras Sync Actions
  const upsertAcademicBlocksToSupabase = async (
    blocks: RoomUnavailability[]
  ): Promise<{ ok: boolean; error?: string }> => {
    if (blocks.length === 0) return { ok: true };
    try {
      const { error } = await supabase.from('academic_schedules').upsert(
        blocks.map((b) => ({
          id: b.id,
          room_id: b.roomId,
          start_time: b.startTime,
          end_time: b.endTime,
          reason: b.reason,
          source: b.source,
          course_code: b.courseCode || null,
          course_name: b.courseName || null,
          lecturer: b.lecturer || null,
          semester: b.semester || null,
          synced_at: b.syncedAt || null,
          created_at: b.createdAt,
        })),
        { onConflict: 'id' }
      );
      if (error) {
        console.error('Supabase academic_schedules upsert error:', error.message);
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi Supabase.';
      return { ok: false, error: msg };
    }
  };

  const syncAcademicSchedulesFromSiakad = async () => {
    try {
      const res = await fetch('/api/academic-sync');
      const data = await res.json();
      if (res.ok && Array.isArray(data.schedules)) {
        const remoteRes = await upsertAcademicBlocksToSupabase(data.schedules);
        StorageService.syncAcademicSchedules(data.schedules);
        refreshData();
        if (!remoteRes.ok) {
          addToast(
            `Jadwal SIAKAD tersimpan lokal, tetapi gagal sinkron ke Supabase: ${remoteRes.error}`,
            'error'
          );
          return { success: false, count: data.schedules.length, error: remoteRes.error };
        }
        addToast(
          `Sinkronisasi SIAKAD/Sarpras berhasil & tersimpan ke cloud: ${data.schedules.length} jadwal kuliah reguler aktif memblokir ruang.`,
          'success'
        );
        void dispatchExternalNotification(
          'ACADEMIC_SYNC',
          'Sinkronisasi Jadwal SIAKAD/Sarpras Selesai',
          `${data.schedules.length} jadwal kuliah reguler semester aktif telah disinkronkan agar tidak bentrok dengan booking komunitas.`
        );
        return { success: true, count: data.schedules.length };
      }
      return { success: false, count: 0, error: 'Gagal membaca feed SIAKAD.' };
    } catch {
      return { success: false, count: 0, error: 'Koneksi ke endpoint SIAKAD gagal.' };
    }
  };

  const importAcademicSchedulesCsv = async (csvText: string) => {
    try {
      const res = await fetch('/api/academic-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: csvText }),
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.schedules)) {
        const remoteRes = await upsertAcademicBlocksToSupabase(data.schedules);
        StorageService.syncAcademicSchedules(data.schedules);
        refreshData();
        if (!remoteRes.ok) {
          addToast(
            `CSV terimpor lokal, tetapi gagal sinkron ke Supabase: ${remoteRes.error}`,
            'error'
          );
          return { success: false, count: data.schedules.length, error: remoteRes.error };
        }
        addToast(`Berhasil mengimpor & menyimpan ${data.schedules.length} slot jadwal kuliah CSV.`, 'success');
        return { success: true, count: data.schedules.length };
      }
      const errMsg = data.error || 'Format CSV tidak valid.';
      addToast(errMsg, 'error');
      return { success: false, count: 0, error: errMsg };
    } catch {
      const errMsg = 'Gagal mengimpor CSV jadwal akademik.';
      addToast(errMsg, 'error');
      return { success: false, count: 0, error: errMsg };
    }
  };

  const addUnavailability = async (block: Omit<RoomUnavailability, 'id' | 'createdAt'>) => {
    const created = StorageService.addUnavailability(block);
    refreshData();
    if (created) {
      const remoteRes = await upsertAcademicBlocksToSupabase([created]);
      if (!remoteRes.ok) {
        addToast(
          `Blok jadwal tersimpan lokal, tetapi gagal sinkron ke cloud: ${remoteRes.error}`,
          'error'
        );
        return;
      }
    }
    addToast('Blok jadwal Sarpras/Kuliah berhasil ditambahkan & disinkronkan.', 'success');
  };

  const removeUnavailability = async (id: string) => {
    StorageService.removeUnavailability(id);
    refreshData();
    const { error } = await supabase.from('academic_schedules').delete().eq('id', id);
    if (error) {
      addToast(`Gagal menghapus dari cloud Supabase: ${error.message}`, 'error');
      return;
    }
    addToast('Blok jadwal dihapus secara permanen.', 'info');
  };

  // Integrations & Report Schedule Actions
  const saveIntegration = (config: IntegrationWebhookConfig) => {
    StorageService.saveIntegration(config);
    refreshData();
    addToast(`Konfigurasi Bot ${config.channel} "${config.label}" disimpan.`, 'success');

    void supabase.from('bot_integrations').upsert({
      id: config.id,
      channel: config.channel,
      guild_id: config.guildId || null,
      label: config.label,
      webhook_url: config.webhookUrl,
      target_group: config.targetGroup,
      api_key: config.apiKey || null,
      waha_session: config.wahaSession || 'default',
      enabled: config.enabled,
      events: config.events,
      updated_at: new Date().toISOString(),
    });
  };

  const saveReportSchedule = (schedule: ReportAutoSchedule) => {
    StorageService.saveReportSchedule(schedule);
    refreshData();
    addToast('Pengaturan ekspor laporan otomatis Sarpras diperbarui.', 'success');
  };

  const saveRoom = (room: Room) => {
    StorageService.saveRoom(room);
    refreshData();
    addToast(`Data ruangan "${room.name}" berhasil disimpan.`, 'success');

    // Sync room upsert to Supabase `rooms` table (dengan fallback jika kolom ML belum ditambahkan)
    const basePayload = {
      id: room.id,
      name: room.name,
      building: room.building,
      floor: room.floor,
      capacity: room.capacity,
      facilities: room.facilities,
      status: room.status,
      opening_hour: room.openingHour,
      closing_hour: room.closingHour,
      image_url: room.imageUrl,
      description: room.description,
    };

    void (async () => {
      const { error } = await supabase.from('rooms').upsert({
        ...basePayload,
        room_type: room.roomType || 'KELAS',
        base_kwh_per_hour: room.baseKwhPerHour ?? 1.5,
      });
      if (error) {
        await supabase.from('rooms').upsert(basePayload);
      }
      await fetchRoomsFromSupabase();
    })();
  };

  const toggleRoomStatus = (roomId: string, status: Room['status']) => {
    StorageService.toggleRoomStatus(roomId, status);
    refreshData();
    addToast(`Status ruangan diubah menjadi: ${status}`, 'info');

    // Sync room status update to Supabase `rooms` table
    supabase
      .from('rooms')
      .update({ status })
      .eq('id', roomId)
      .then(() => fetchRoomsFromSupabase());
  };

  const markNotificationAsRead = (id: string) => {
    StorageService.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsAsRead = () => {
    StorageService.markAllNotificationsRead(currentUser.id, currentUser.role);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    addToast('Semua notifikasi telah ditandai dibaca.', 'info');
  };

  const resetAllData = () => {
    StorageService.resetAll();
    refreshData();
    addToast('Semua data berhasil direset ke nilai awal sampel.', 'info');
  };

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AppContext.Provider
      value={{
        currentUser,
        allUsers,
        isAuthenticated,
        isAuthLoading,
        authError,
        signInWithGoogle,
        refreshProfile,
        updateProfile,
        verificationRequests,
        fetchVerificationRequests,
        submitIdentityVerification,
        reviewIdentityVerification,
        logout,
        setCurrentUser,
        rooms,
        reservations,
        logs,
        notifications,
        unreadNotifCount,
        guilds,
        createGuild,
        joinGuild,
        leaveGuild,
        updateGuildMemberRole,
        addGuildAgenda,
        unavailabilities,
        syncAcademicSchedulesFromSiakad,
        importAcademicSchedulesCsv,
        addUnavailability,
        removeUnavailability,
        integrations,
        externalLogs,
        saveIntegration,
        dispatchExternalNotification,
        reportSchedule,
        saveReportSchedule,
        activeTab,
        setActiveTab,
        selectedRoomForBooking,
        setSelectedRoomForBooking,
        bookingSlotPrefill,
        setBookingSlotPrefill,
        uploadBookingDocument,
        uploadRoomImage,
        createReservation,
        approveReservation,
        rejectReservation,
        cancelReservation,
        checkInReservation,
        verifyAdminQrScan,
        refreshReservationsFromCloud,
        autoOpenQrReservationId,
        setAutoOpenQrReservationId,
        expireGhostBooking,
        runAutoReleaseNow,
        saveRoom,
        toggleRoomStatus,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        toasts,
        addToast,
        removeToast,
        resetAllData,
      }}
    >
      {children}

      {/* Frosted Glassmorphism Floating Toast Container */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 max-w-md w-[calc(100vw-3rem)] pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start justify-between p-4 rounded-2xl shadow-xl border backdrop-blur-xl text-xs sm:text-sm transition-all duration-300 ${
              toast.type === 'success'
                ? 'bg-white/85 text-emerald-950 border-emerald-300/90 shadow-emerald-900/10'
                : toast.type === 'error'
                ? 'bg-white/85 text-rose-950 border-rose-300/90 shadow-rose-900/10'
                : toast.type === 'warning'
                ? 'bg-white/85 text-amber-950 border-amber-300/90 shadow-amber-900/10'
                : 'bg-white/85 text-slate-900 border-teal-200/90 shadow-slate-900/10'
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                  toast.type === 'success'
                    ? 'bg-emerald-500'
                    : toast.type === 'error'
                    ? 'bg-rose-500'
                    : toast.type === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-teal-600'
                }`}
              />
              <p className="font-semibold leading-relaxed">{toast.message}</p>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-slate-800 ml-3 transition-colors text-xs font-bold"
              aria-label="Tutup notifikasi"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
