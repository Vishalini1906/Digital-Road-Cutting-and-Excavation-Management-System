import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isMapboxConfigured } from '../lib/supabase';
import {
  DEMO_EXCAVATION_IMAGE,
  DEMO_RESTORATION_IMAGE,
  INITIAL_APPLICATIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_COMPLAINT_UPDATES,
  INITIAL_COMPLAINTS,
  INITIAL_DEPARTMENTS,
  INITIAL_DOCUMENTS,
  INITIAL_LOCATION_UPDATES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROFILES,
  INITIAL_RESTORATION_PROOFS,
  INITIAL_WORK_PROGRESS,
  INITIAL_WORK_SESSIONS,
} from '../data/demoData';
import type {
  AppNotification,
  ApplicationDocument,
  ApplicationStatus,
  AuditLog,
  Complaint,
  ComplaintCategory,
  ComplaintStatus,
  ComplaintUpdate,
  Department,
  ExcavationApplication,
  LocationUpdate,
  Profile,
  RestorationProof,
  RestorationVerificationStatus,
  WorkProgress,
  WorkSession,
} from '../types/domain';
import {
  canTransitionApplicationStatus,
  generateApplicationNumber,
  generateComplaintNumber,
  hasApprovedRestoration,
  mapComplaintCategoryToDepartmentCode,
  mapWorkTypeToDepartmentCode,
} from '../utils/workflow';

const DEMO_STORAGE_KEY = 'bcmc_demo_state_v1';

interface DemoStoreState {
  departments: Department[];
  profiles: Profile[];
  applications: ExcavationApplication[];
  documents: ApplicationDocument[];
  workSessions: WorkSession[];
  locationUpdates: LocationUpdate[];
  workProgress: WorkProgress[];
  complaints: Complaint[];
  complaintUpdates: ComplaintUpdate[];
  restorationProofs: RestorationProof[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
}

function loadDemoState(): DemoStoreState {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoStoreState;
    }
  } catch {
    // Fallback to initial seed
  }
  return {
    departments: INITIAL_DEPARTMENTS,
    profiles: INITIAL_PROFILES,
    applications: INITIAL_APPLICATIONS,
    documents: INITIAL_DOCUMENTS,
    workSessions: INITIAL_WORK_SESSIONS,
    locationUpdates: INITIAL_LOCATION_UPDATES,
    workProgress: INITIAL_WORK_PROGRESS,
    complaints: INITIAL_COMPLAINTS,
    complaintUpdates: INITIAL_COMPLAINT_UPDATES,
    restorationProofs: INITIAL_RESTORATION_PROOFS,
    notifications: INITIAL_NOTIFICATIONS,
    auditLogs: INITIAL_AUDIT_LOGS,
  };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export interface PortalContextValue {
  supabaseConfigured: boolean;
  supabaseKeysPresent: boolean;
  supabaseDiagnostic: string | null;
  mapboxConfigured: boolean;
  needsSuperAdminSetup: boolean;
  superAdminPasscodeConfigured: boolean;
  isDemoMode: boolean;
  setDemoMode: (enabled: boolean) => void;
  currentUser: Profile | null;
  authLoading: boolean;
  configMessage: string | null;
  liveError: string | null;

  // Data collections
  departments: Department[];
  profiles: Profile[];
  applications: ExcavationApplication[];
  documents: ApplicationDocument[];
  workSessions: WorkSession[];
  locationUpdates: LocationUpdate[];
  workProgress: WorkProgress[];
  complaints: Complaint[];
  complaintUpdates: ComplaintUpdate[];
  restorationProofs: RestorationProof[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];

  // Normal register / login actions (in-memory Bearer token)
  loginWithCredentials: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; message: string }>;
  registerApplicant: (input: {
    email: string;
    password: string;
    full_name: string;
    organization_name: string;
    phone: string;
  }) => Promise<{ ok: boolean; message: string }>;
  claimSuperAdmin: (input: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  switchDemoUser: (profileId: string) => void;
  logout: () => Promise<void>;
  resetDemoData: () => void;

  // Core workflows
  submitApplication: (input: {
    applicant_name: string;
    organization_name: string;
    contact_phone: string;
    project_title: string;
    project_description: string;
    work_type: string;
    department_id: string;
    road_name: string;
    ward_number: string;
    nearby_landmark: string;
    length_m: number;
    width_m: number;
    depth_m: number;
    proposed_start_date: string;
    proposed_end_date: string;
    latitude: number;
    longitude: number;
    supportingDocFile?: File | null;
    sitePhotoFile?: File | null;
  }) => Promise<{ ok: boolean; application?: ExcavationApplication; error?: string }>;

  resubmitCorrectedApplication: (
    appId: string,
    updates: Partial<ExcavationApplication>,
  ) => Promise<{ ok: boolean; error?: string }>;

  reviewApplication: (
    appId: string,
    decision: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CORRECTION_REQUIRED',
    details: {
      approved_start_date?: string;
      min_duration_days?: number;
      max_duration_days?: number;
      completion_deadline?: string;
      work_conditions?: string;
      review_remarks?: string;
    },
  ) => Promise<{ ok: boolean; error?: string }>;

  controlWorkSession: (
    appId: string,
    action: 'START' | 'PAUSE' | 'RESUME' | 'STOP',
    coords?: { latitude: number; longitude: number; accuracy_m?: number; is_simulated?: boolean },
  ) => Promise<{ ok: boolean; error?: string }>;

  recordLocationPing: (
    appId: string,
    coords: { latitude: number; longitude: number; accuracy_m?: number; is_simulated?: boolean },
  ) => Promise<void>;

  submitWorkProgress: (input: {
    application_id: string;
    completion_percent: number;
    summary: string;
    photoFile?: File | null;
  }) => Promise<{ ok: boolean; error?: string }>;

  submitRestorationProof: (input: {
    application_id: string;
    completion_description: string;
    latitude: number;
    longitude: number;
    photoFile?: File | null;
  }) => Promise<{ ok: boolean; error?: string }>;

  verifyRestorationProof: (
    proofId: string,
    decision: Exclude<RestorationVerificationStatus, 'PENDING'>,
    remarks: string,
  ) => Promise<{ ok: boolean; error?: string }>;

  submitComplaint: (input: {
    category: ComplaintCategory;
    description: string;
    road_name: string;
    ward_number: string;
    landmark: string;
    latitude: number;
    longitude: string | number;
    reporter_name?: string;
    reporter_phone?: string;
    reporter_email?: string;
    photoFile?: File | null;
  }) => Promise<{ ok: boolean; complaint?: Complaint; error?: string }>;

  updateComplaintStatus: (
    complaintId: string,
    status: ComplaintStatus,
    remarks: string,
  ) => Promise<{ ok: boolean; error?: string }>;

  createOfficialAccount: (input: {
    email: string;
    password: string;
    full_name: string;
    phone: string;
    role: 'officer' | 'department_head';
    department_id: string;
  }) => Promise<{ ok: boolean; error?: string }>;

  toggleProfileActive: (profileId: string) => Promise<void>;
  updateDepartmentDetails: (
    deptId: string,
    description: string,
    headProfileId: string | null,
  ) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(false);
  const [supabaseKeysPresent, setSupabaseKeysPresent] = useState<boolean>(false);
  const [supabaseDiagnostic, setSupabaseDiagnostic] = useState<string | null>(null);
  const [mapboxConfigured, setMapboxConfigured] = useState<boolean>(() => isMapboxConfigured());
  const [needsSuperAdminSetup, setNeedsSuperAdminSetup] = useState<boolean>(false);
  const [superAdminPasscodeConfigured, setSuperAdminPasscodeConfigured] =
    useState<boolean>(false);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);
  const [demoStore, setDemoStore] = useState<DemoStoreState>(() => loadDemoState());
  const [liveStore, setLiveStore] = useState<DemoStoreState>({
    departments: INITIAL_DEPARTMENTS,
    profiles: [],
    applications: [],
    documents: [],
    workSessions: [],
    locationUpdates: [],
    workProgress: [],
    complaints: [],
    complaintUpdates: [],
    restorationProofs: [],
    notifications: [],
    auditLogs: [],
  });

  // Bearer session token held strictly in React memory (never persisted to localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  useEffect(() => {
    if (isDemoMode) {
      try {
        window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoStore));
      } catch {
        // Ignore storage quota issues
      }
    }
  }, [demoStore, isDemoMode]);

  const refreshConfigStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/config-status');
      if (!resp.ok) {
        setAuthLoading(false);
        return;
      }
      const data = await resp.json();
      const dbReady = Boolean(data.adminServiceConfigured);
      setSupabaseKeysPresent(Boolean(data.supabaseConfigured));
      setSupabaseDiagnostic(typeof data.supabaseDiagnostic === 'string' ? data.supabaseDiagnostic : null);
      setSupabaseConfigured(dbReady);
      setMapboxConfigured(Boolean(data.mapboxConfigured) || isMapboxConfigured());
      setNeedsSuperAdminSetup(Boolean(data.needsSuperAdminSetup));
      setSuperAdminPasscodeConfigured(Boolean(data.superAdminPasscodeConfigured));
      if (dbReady) {
        setIsDemoMode(false);
        const deptResp = await fetch('/api/public/departments');
        if (deptResp.ok) {
          const deptJson = await deptResp.json();
          if (Array.isArray(deptJson.departments) && deptJson.departments.length > 0) {
            setLiveStore((prev) => ({ ...prev, departments: deptJson.departments }));
          }
        }
      }
    } catch {
      // Ignore network errors on initial boot
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshConfigStatus();
  }, [refreshConfigStatus]);

  const fetchLiveTables = useCallback(
    async (overrideToken?: string | null) => {
      const token = overrideToken ?? authToken;
      if (!supabaseConfigured || !token) return;
      try {
        const resp = await fetch('/api/portal-data', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) {
          const errJson = await resp.json().catch(() => ({}));
          setLiveError(errJson.error ?? `Live database sync failed (HTTP ${resp.status}).`);
          return;
        }
        const data = (await resp.json()) as DemoStoreState;
        setLiveError(null);
        setLiveStore(data);
      } catch {
        setLiveError('Unable to reach live database endpoint.');
      }
    },
    [supabaseConfigured, authToken],
  );

  // Poll live portal data every 12 seconds while authenticated against live Supabase
  useEffect(() => {
    if (!supabaseConfigured || isDemoMode || !authToken) return;
    fetchLiveTables(authToken);
    const id = window.setInterval(() => {
      fetchLiveTables(authToken);
    }, 12000);
    return () => window.clearInterval(id);
  }, [supabaseConfigured, isDemoMode, authToken, fetchLiveTables]);

  const activeStore = isDemoMode ? demoStore : liveStore;

  const uploadMediaFile = async (
    folder: string,
    file: File | null | undefined,
    fallbackDemoUrl: string,
    overrideToken?: string | null,
  ): Promise<{ path: string; url: string }> => {
    if (!file) {
      return { path: `demo/${folder}/sample.jpg`, url: fallbackDemoUrl };
    }
    if (!isDemoMode && supabaseConfigured) {
      const base64Data = await fileToBase64(file);
      const token = overrideToken ?? authToken;
      const resp = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          folder,
          fileName: file.name,
          contentType: file.type || 'image/jpeg',
          base64Data,
        }),
      });
      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        throw new Error(errJson.error ?? 'Failed to upload file to Supabase Storage.');
      }
      return (await resp.json()) as { path: string; url: string };
    }
    const objectUrl = URL.createObjectURL(file);
    return { path: `local/${folder}/${file.name}`, url: objectUrl };
  };

  const loginWithCredentials: PortalContextValue['loginWithCredentials'] = async (
    email,
    password,
  ) => {
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.profile || !json.token) {
        return { ok: false, message: json.error ?? 'Invalid email or password.' };
      }

      const profile = json.profile as Profile;
      const token = String(json.token);
      setAuthToken(token);
      setCurrentUser(profile);

      if (supabaseConfigured && !json.isLocalMode) {
        setIsDemoMode(false);
        await fetchLiveTables(token);
      } else {
        setIsDemoMode(true);
        setDemoStore((prev) => ({
          ...prev,
          profiles: prev.profiles.some((p) => p.id === profile.id)
            ? prev.profiles
            : [profile, ...prev.profiles],
        }));
      }

      return { ok: true, message: 'Signed in successfully.' };
    } catch {
      return { ok: false, message: 'Unable to reach authentication server.' };
    }
  };

  const registerApplicant: PortalContextValue['registerApplicant'] = async (input) => {
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: input.email.trim(),
          password: input.password,
          full_name: input.full_name.trim(),
          organization_name: input.organization_name.trim(),
          phone: input.phone.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.profile || !json.token) {
        return { ok: false, message: json.error ?? 'Registration failed.' };
      }

      const profile = json.profile as Profile;
      const token = String(json.token);
      setAuthToken(token);
      setCurrentUser(profile);

      if (supabaseConfigured && !json.isLocalMode) {
        setIsDemoMode(false);
        await fetchLiveTables(token);
      } else {
        setIsDemoMode(true);
        setDemoStore((prev) => ({
          ...prev,
          profiles: [profile, ...prev.profiles.filter((p) => p.email !== profile.email)],
        }));
      }

      return {
        ok: true,
        message: 'Account created and signed in.',
      };
    } catch {
      return { ok: false, message: 'Unable to reach registration server.' };
    }
  };

  const claimSuperAdmin: PortalContextValue['claimSuperAdmin'] = async (input) => {
    try {
      const resp = await fetch('/api/auth/claim-super-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const json = await resp.json();
      if (!resp.ok || !json.profile || !json.token) {
        return { ok: false, message: json.error ?? 'Failed to initialize Super Admin.' };
      }

      const profile = json.profile as Profile;
      const token = String(json.token);
      setAuthToken(token);
      setCurrentUser(profile);
      setNeedsSuperAdminSetup(false);

      if (supabaseConfigured) {
        setIsDemoMode(false);
        await fetchLiveTables(token);
      } else {
        setIsDemoMode(true);
        setDemoStore((prev) => ({
          ...prev,
          profiles: [profile, ...prev.profiles],
        }));
      }

      return { ok: true, message: 'Super Admin account initialized.' };
    } catch {
      return { ok: false, message: 'Unable to reach server.' };
    }
  };

  const switchDemoUser = useCallback(
    (profileId: string) => {
      const found = demoStore.profiles.find((p) => p.id === profileId) ?? null;
      setAuthToken(null);
      setIsDemoMode(true);
      setCurrentUser(found);
    },
    [demoStore.profiles],
  );

  const logout = async () => {
    setAuthToken(null);
    setCurrentUser(null);
    setLiveError(null);
    if (supabaseConfigured) {
      setIsDemoMode(false);
      setLiveStore((prev) => ({
        departments: prev.departments,
        profiles: [],
        applications: [],
        documents: [],
        workSessions: [],
        locationUpdates: [],
        workProgress: [],
        complaints: [],
        complaintUpdates: [],
        restorationProofs: [],
        notifications: [],
        auditLogs: [],
      }));
    }
  };

  const resetDemoData = () => {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
    const fresh: DemoStoreState = {
      departments: INITIAL_DEPARTMENTS,
      profiles: INITIAL_PROFILES,
      applications: INITIAL_APPLICATIONS,
      documents: INITIAL_DOCUMENTS,
      workSessions: INITIAL_WORK_SESSIONS,
      locationUpdates: INITIAL_LOCATION_UPDATES,
      workProgress: INITIAL_WORK_PROGRESS,
      complaints: INITIAL_COMPLAINTS,
      complaintUpdates: INITIAL_COMPLAINT_UPDATES,
      restorationProofs: INITIAL_RESTORATION_PROOFS,
      notifications: INITIAL_NOTIFICATIONS,
      auditLogs: INITIAL_AUDIT_LOGS,
    };
    setDemoStore(fresh);
    if (currentUser) {
      setCurrentUser(fresh.profiles.find((p) => p.id === currentUser.id) ?? fresh.profiles[0]);
    }
  };

  const submitApplication: PortalContextValue['submitApplication'] = async (input) => {
    if (!currentUser) {
      return { ok: false, error: 'You must sign in as an applicant first.' };
    }
    const now = new Date().toISOString();
    const deptCode = mapWorkTypeToDepartmentCode(input.work_type);
    const resolvedDept =
      activeStore.departments.find((d) => d.id === input.department_id) ??
      activeStore.departments.find((d) => d.code === deptCode) ??
      activeStore.departments[0];

    if (!isDemoMode && supabaseConfigured && authToken) {
      try {
        const docsPayload: Array<{
          file_name: string;
          file_type: 'supporting_document' | 'site_photograph';
          storage_path: string;
          public_url: string;
        }> = [];

        if (input.supportingDocFile) {
          const uploaded = await uploadMediaFile(
            `applications/docs`,
            input.supportingDocFile,
            DEMO_EXCAVATION_IMAGE,
          );
          docsPayload.push({
            file_name: input.supportingDocFile.name,
            file_type: 'supporting_document',
            storage_path: uploaded.path,
            public_url: uploaded.url,
          });
        }

        if (input.sitePhotoFile) {
          const uploaded = await uploadMediaFile(
            `applications/photos`,
            input.sitePhotoFile,
            DEMO_EXCAVATION_IMAGE,
          );
          docsPayload.push({
            file_name: input.sitePhotoFile.name,
            file_type: 'site_photograph',
            storage_path: uploaded.path,
            public_url: uploaded.url,
          });
        }

        const resp = await fetch('/api/applications', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            applicant_name: input.applicant_name,
            organization_name: input.organization_name,
            contact_phone: input.contact_phone,
            project_title: input.project_title,
            project_description: input.project_description,
            work_type: input.work_type,
            department_id: resolvedDept.id,
            road_name: input.road_name,
            ward_number: input.ward_number,
            nearby_landmark: input.nearby_landmark,
            length_m: input.length_m,
            width_m: input.width_m,
            depth_m: input.depth_m,
            proposed_start_date: input.proposed_start_date,
            proposed_end_date: input.proposed_end_date,
            latitude: input.latitude,
            longitude: input.longitude,
            documents: docsPayload,
          }),
        });
        const json = await resp.json();
        if (!resp.ok || !json.application) {
          return { ok: false, error: json.error ?? 'Failed to save ticket.' };
        }

        await fetchLiveTables();
        return { ok: true, application: json.application as ExcavationApplication };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to submit ticket.',
        };
      }
    }

    const appNumber = generateApplicationNumber(
      activeStore.applications.map((a) => a.application_number),
    );
    const newId = `app-${Date.now()}`;
    const newApp: ExcavationApplication = {
      id: newId,
      application_number: appNumber,
      applicant_id: currentUser.id,
      applicant_name: input.applicant_name.trim(),
      organization_name: input.organization_name.trim(),
      contact_phone: input.contact_phone.trim(),
      project_title: input.project_title.trim(),
      project_description: input.project_description.trim(),
      work_type: input.work_type,
      department_id: resolvedDept.id,
      assigned_officer_id: null,
      road_name: input.road_name.trim(),
      ward_number: input.ward_number.trim(),
      nearby_landmark: input.nearby_landmark.trim(),
      length_m: input.length_m,
      width_m: input.width_m,
      depth_m: input.depth_m,
      proposed_start_date: input.proposed_start_date,
      proposed_end_date: input.proposed_end_date,
      approved_start_date: null,
      min_duration_days: null,
      max_duration_days: null,
      completion_deadline: null,
      work_conditions: null,
      review_remarks: null,
      latitude: input.latitude,
      longitude: input.longitude,
      status: 'SUBMITTED',
      last_known_latitude: null,
      last_known_longitude: null,
      last_location_at: null,
      created_at: now,
      updated_at: now,
      is_demo: true,
    };

    const docsToAdd: ApplicationDocument[] = [];
    if (input.supportingDocFile) {
      const uploaded = await uploadMediaFile('docs', input.supportingDocFile, DEMO_EXCAVATION_IMAGE);
      docsToAdd.push({
        id: `doc-${Date.now()}-1`,
        application_id: newId,
        uploaded_by: currentUser.id,
        file_name: input.supportingDocFile.name,
        file_type: 'supporting_document',
        storage_path: uploaded.path,
        public_url: uploaded.url,
        created_at: now,
      });
    }
    if (input.sitePhotoFile) {
      const uploaded = await uploadMediaFile('photos', input.sitePhotoFile, DEMO_EXCAVATION_IMAGE);
      docsToAdd.push({
        id: `doc-${Date.now()}-2`,
        application_id: newId,
        uploaded_by: currentUser.id,
        file_name: input.sitePhotoFile.name,
        file_type: 'site_photograph',
        storage_path: uploaded.path,
        public_url: uploaded.url,
        created_at: now,
      });
    }

    setDemoStore((prev) => ({
      ...prev,
      applications: [newApp, ...prev.applications],
      documents: [...docsToAdd, ...prev.documents],
      notifications: [
        {
          id: `notif-${Date.now()}-off`,
          recipient_id: null,
          recipient_role: 'officer',
          department_id: resolvedDept.id,
          title: `New Ticket ${appNumber}`,
          message: `${newApp.project_title} submitted by ${newApp.organization_name}.`,
          entity_type: 'application',
          entity_id: newId,
          is_read: false,
          created_at: now,
        },
        {
          id: `notif-${Date.now()}-hod`,
          recipient_id: null,
          recipient_role: 'department_head',
          department_id: resolvedDept.id,
          title: `Department Pending Permit: ${appNumber}`,
          message: `${newApp.road_name} (Ward ${newApp.ward_number}) awaits officer review.`,
          entity_type: 'application',
          entity_id: newId,
          is_read: false,
          created_at: now,
        },
        {
          id: `notif-${Date.now()}-sa`,
          recipient_id: null,
          recipient_role: 'super_admin',
          department_id: null,
          title: `New Ticket ${appNumber}`,
          message: `Routed to ${resolvedDept.name}.`,
          entity_type: 'application',
          entity_id: newId,
          is_read: false,
          created_at: now,
        },
        ...prev.notifications,
      ],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actor_id: currentUser.id,
          actor_name: currentUser.full_name,
          actor_role: currentUser.role,
          action: 'APPLICATION_SUBMITTED',
          entity_type: 'application',
          entity_id: appNumber,
          details: { road_name: newApp.road_name, department: resolvedDept.name },
          created_at: now,
        },
        ...prev.auditLogs,
      ],
    }));

    return { ok: true, application: newApp };
  };

  const resubmitCorrectedApplication: PortalContextValue['resubmitCorrectedApplication'] = async (
    appId,
    updates,
  ) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const now = new Date().toISOString();
    if (!isDemoMode && supabaseConfigured && authToken) {
      const resp = await fetch(`/api/applications/${appId}/resubmit`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error ?? 'Resubmit failed.' };
      await fetchLiveTables();
      return { ok: true };
    }

    setDemoStore((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a.id === appId ? { ...a, ...updates, status: 'SUBMITTED', updated_at: now } : a,
      ),
    }));
    return { ok: true };
  };

  const reviewApplication: PortalContextValue['reviewApplication'] = async (
    appId,
    decision,
    details,
  ) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const app = activeStore.applications.find((a) => a.id === appId);
    if (!app) return { ok: false, error: 'Ticket not found.' };

    const check = canTransitionApplicationStatus(app.status, decision, currentUser.role);
    if (!check.allowed) return { ok: false, error: check.reason };

    const now = new Date().toISOString();

    if (!isDemoMode && supabaseConfigured && authToken) {
      const resp = await fetch(`/api/applications/${appId}/transition`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          targetStatus: decision,
          updates: details,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        return { ok: false, error: json.error ?? 'Failed to update ticket.' };
      }

      await fetchLiveTables();
      return { ok: true };
    }

    setDemoStore((prev) => ({
      ...prev,
      applications: prev.applications.map((item) =>
        item.id === appId
          ? {
              ...item,
              status: decision,
              assigned_officer_id: currentUser.id,
              approved_start_date: details.approved_start_date ?? item.approved_start_date,
              min_duration_days: details.min_duration_days ?? item.min_duration_days,
              max_duration_days: details.max_duration_days ?? item.max_duration_days,
              completion_deadline: details.completion_deadline ?? item.completion_deadline,
              work_conditions: details.work_conditions ?? item.work_conditions,
              review_remarks: details.review_remarks ?? item.review_remarks,
              updated_at: now,
            }
          : item,
      ),
      notifications: [
        {
          id: `notif-${Date.now()}`,
          recipient_id: app.applicant_id,
          recipient_role: 'applicant',
          department_id: null,
          title: `Ticket ${app.application_number} ${decision.replace('_', ' ')}`,
          message:
            details.review_remarks ||
            `Status updated to ${decision.replace('_', ' ')} by ${currentUser.full_name}.`,
          entity_type: 'application',
          entity_id: app.id,
          is_read: false,
          created_at: now,
        },
        ...prev.notifications,
      ],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actor_id: currentUser.id,
          actor_name: currentUser.full_name,
          actor_role: currentUser.role,
          action: `APPLICATION_${decision}`,
          entity_type: 'application',
          entity_id: app.application_number,
          details: details as Record<string, unknown>,
          created_at: now,
        },
        ...prev.auditLogs,
      ],
    }));

    return { ok: true };
  };

  const controlWorkSession: PortalContextValue['controlWorkSession'] = async (
    appId,
    action,
    coords,
  ) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const app = activeStore.applications.find((a) => a.id === appId);
    if (!app) return { ok: false, error: 'Ticket not found.' };

    const targetStatus: ApplicationStatus =
      action === 'START' || action === 'RESUME'
        ? 'WORK_IN_PROGRESS'
        : action === 'PAUSE'
          ? 'PAUSED'
          : 'RESTORATION_PENDING';

    const check = canTransitionApplicationStatus(app.status, targetStatus, currentUser.role);
    if (!check.allowed) return { ok: false, error: check.reason };

    const now = new Date().toISOString();
    const lat = coords?.latitude ?? app.last_known_latitude ?? app.latitude;
    const lng = coords?.longitude ?? app.last_known_longitude ?? app.longitude;

    if (!isDemoMode && supabaseConfigured && authToken) {
      const resp = await fetch(`/api/applications/${appId}/work-session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ action, coords }),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error ?? 'Work session update failed.' };
      await fetchLiveTables();
      return { ok: true };
    }

    setDemoStore((prev) => {
      const existingSession = prev.workSessions.find(
        (s) => s.application_id === appId && s.status !== 'STOPPED',
      );
      let nextSessions = prev.workSessions;
      const sessionId = existingSession?.id ?? `ws-${Date.now()}`;

      if (action === 'START' || !existingSession) {
        const newSession: WorkSession = {
          id: sessionId,
          application_id: appId,
          applicant_id: currentUser.id,
          status: 'ACTIVE',
          started_at: now,
          paused_at: null,
          ended_at: null,
          total_active_seconds: 0,
        };
        nextSessions = [newSession, ...prev.workSessions];
      } else {
        nextSessions = prev.workSessions.map((s) =>
          s.id === existingSession.id
            ? {
                ...s,
                status: action === 'PAUSE' ? 'PAUSED' : action === 'RESUME' ? 'ACTIVE' : 'STOPPED',
                paused_at: action === 'PAUSE' ? now : null,
                ended_at: action === 'STOP' ? now : null,
                total_active_seconds: s.total_active_seconds + 120,
              }
            : s,
        );
      }

      const nextLocs = coords
        ? [
            {
              id: `loc-${Date.now()}`,
              work_session_id: sessionId,
              application_id: appId,
              latitude: lat,
              longitude: lng,
              accuracy_m: coords.accuracy_m ?? 10,
              is_simulated: Boolean(coords.is_simulated),
              recorded_at: now,
            },
            ...prev.locationUpdates,
          ]
        : prev.locationUpdates;

      return {
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === appId
            ? {
                ...a,
                status: targetStatus,
                last_known_latitude: lat,
                last_known_longitude: lng,
                last_location_at: now,
                updated_at: now,
              }
            : a,
        ),
        workSessions: nextSessions,
        locationUpdates: nextLocs,
      };
    });

    return { ok: true };
  };

  const recordLocationPing: PortalContextValue['recordLocationPing'] = async (appId, coords) => {
    const now = new Date().toISOString();
    const session = activeStore.workSessions.find(
      (s) => s.application_id === appId && s.status === 'ACTIVE',
    );
    if (!session) return;

    if (!isDemoMode && supabaseConfigured && authToken) {
      await fetch(`/api/applications/${appId}/location`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(coords),
      });
      await fetchLiveTables();
      return;
    }

    setDemoStore((prev) => ({
      ...prev,
      locationUpdates: [
        {
          id: `loc-${Date.now()}`,
          work_session_id: session.id,
          application_id: appId,
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy_m: coords.accuracy_m ?? 10,
          is_simulated: Boolean(coords.is_simulated),
          recorded_at: now,
        },
        ...prev.locationUpdates,
      ],
      applications: prev.applications.map((a) =>
        a.id === appId
          ? {
              ...a,
              last_known_latitude: coords.latitude,
              last_known_longitude: coords.longitude,
              last_location_at: now,
            }
          : a,
      ),
    }));
  };

  const submitWorkProgress: PortalContextValue['submitWorkProgress'] = async (input) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const now = new Date().toISOString();
    try {
      const uploaded = input.photoFile
        ? await uploadMediaFile(`progress/${input.application_id}`, input.photoFile, DEMO_EXCAVATION_IMAGE)
        : null;

      if (!isDemoMode && supabaseConfigured && authToken) {
        const resp = await fetch(`/api/applications/${input.application_id}/progress`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            completion_percent: input.completion_percent,
            summary: input.summary,
            photo_url: uploaded?.url ?? null,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) return { ok: false, error: json.error ?? 'Failed to save progress.' };
        await fetchLiveTables();
        return { ok: true };
      }

      setDemoStore((prev) => ({
        ...prev,
        workProgress: [
          {
            id: `wp-${Date.now()}`,
            application_id: input.application_id,
            submitted_by: currentUser.id,
            completion_percent: input.completion_percent,
            summary: input.summary.trim(),
            photo_url: uploaded?.url ?? null,
            created_at: now,
          },
          ...prev.workProgress,
        ],
      }));
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to upload progress update.',
      };
    }
  };

  const submitRestorationProof: PortalContextValue['submitRestorationProof'] = async (input) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const app = activeStore.applications.find((a) => a.id === input.application_id);
    if (!app) return { ok: false, error: 'Ticket not found.' };

    const now = new Date().toISOString();
    try {
      const uploaded = await uploadMediaFile(
        `restoration/${input.application_id}`,
        input.photoFile,
        DEMO_RESTORATION_IMAGE,
      );

      if (!isDemoMode && supabaseConfigured && authToken) {
        const resp = await fetch(`/api/applications/${input.application_id}/restoration`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            completion_description: input.completion_description,
            photo_url: uploaded.url,
            latitude: input.latitude,
            longitude: input.longitude,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) return { ok: false, error: json.error ?? 'Failed to upload restoration proof.' };
        await fetchLiveTables();
        return { ok: true };
      }

      setDemoStore((prev) => ({
        ...prev,
        restorationProofs: [
          {
            id: `rest-${Date.now()}`,
            application_id: input.application_id,
            submitted_by: currentUser.id,
            completion_description: input.completion_description.trim(),
            photo_url: uploaded.url,
            latitude: input.latitude,
            longitude: input.longitude,
            verification_status: 'PENDING',
            verified_by: null,
            verification_remarks: null,
            submitted_at: now,
            verified_at: null,
          },
          ...prev.restorationProofs,
        ],
        applications: prev.applications.map((a) =>
          a.id === input.application_id ? { ...a, status: 'RESTORATION_PENDING', updated_at: now } : a,
        ),
        notifications: [
          {
            id: `notif-${Date.now()}`,
            recipient_id: null,
            recipient_role: 'officer',
            department_id: app.department_id,
            title: `Restoration Proof: ${app.application_number}`,
            message: `Restoration photographs submitted for ${app.road_name}.`,
            entity_type: 'restoration',
            entity_id: app.id,
            is_read: false,
            created_at: now,
          },
          ...prev.notifications,
        ],
      }));

      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to upload restoration proof.',
      };
    }
  };

  const verifyRestorationProof: PortalContextValue['verifyRestorationProof'] = async (
    proofId,
    decision,
    remarks,
  ) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const proof = activeStore.restorationProofs.find((p) => p.id === proofId);
    if (!proof) return { ok: false, error: 'Restoration proof not found.' };
    const app = activeStore.applications.find((a) => a.id === proof.application_id);
    if (!app) return { ok: false, error: 'Associated ticket not found.' };

    const now = new Date().toISOString();
    const nextAppStatus: ApplicationStatus =
      decision === 'APPROVED' ? 'CLOSED' : 'WORK_IN_PROGRESS';

    if (!isDemoMode && supabaseConfigured && authToken) {
      const resp = await fetch(`/api/restorations/${proofId}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ decision, remarks }),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error ?? 'Verification failed.' };
      await fetchLiveTables();
      return { ok: true };
    }

    const updatedProofs = demoStore.restorationProofs.map((p) =>
      p.id === proofId
        ? {
            ...p,
            verification_status: decision,
            verified_by: currentUser.id,
            verification_remarks: remarks.trim(),
            verified_at: now,
          }
        : p,
    );

    if (nextAppStatus === 'CLOSED') {
      const gate = canTransitionApplicationStatus(app.status, 'CLOSED', currentUser.role, {
        restorationApproved: hasApprovedRestoration(updatedProofs, app.id),
      });
      if (!gate.allowed) return { ok: false, error: gate.reason };
    }

    setDemoStore((prev) => ({
      ...prev,
      restorationProofs: updatedProofs,
      applications: prev.applications.map((a) =>
        a.id === app.id
          ? { ...a, status: nextAppStatus, review_remarks: remarks.trim(), updated_at: now }
          : a,
      ),
      notifications: [
        {
          id: `notif-${Date.now()}`,
          recipient_id: app.applicant_id,
          recipient_role: 'applicant',
          department_id: null,
          title: `Restoration ${decision.replace('_', ' ')}: ${app.application_number}`,
          message:
            decision === 'APPROVED'
              ? `Restoration verified & approved. Permit ${app.application_number} is now CLOSED.`
              : `Restoration review: ${remarks.trim()}`,
          entity_type: 'restoration',
          entity_id: app.id,
          is_read: false,
          created_at: now,
        },
        ...prev.notifications,
      ],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actor_id: currentUser.id,
          actor_name: currentUser.full_name,
          actor_role: currentUser.role,
          action: `RESTORATION_${decision}`,
          entity_type: 'application',
          entity_id: app.application_number,
          details: { remarks },
          created_at: now,
        },
        ...prev.auditLogs,
      ],
    }));

    return { ok: true };
  };

  const submitComplaint: PortalContextValue['submitComplaint'] = async (input) => {
    const now = new Date().toISOString();
    const deptCode = mapComplaintCategoryToDepartmentCode(input.category);
    const dept =
      activeStore.departments.find((d) => d.code === deptCode) ?? activeStore.departments[0];
    try {
      const uploaded = input.photoFile
        ? await uploadMediaFile('complaints', input.photoFile, DEMO_EXCAVATION_IMAGE)
        : null;

      if (!isDemoMode && supabaseConfigured) {
        const resp = await fetch('/api/complaints', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: input.category,
            description: input.description,
            road_name: input.road_name,
            ward_number: input.ward_number,
            landmark: input.landmark,
            latitude: input.latitude,
            longitude: Number(input.longitude),
            photo_url: uploaded?.url ?? null,
            reporter_name: input.reporter_name,
            reporter_phone: input.reporter_phone,
            reporter_email: input.reporter_email,
          }),
        });
        const json = await resp.json();
        if (!resp.ok || !json.complaint) {
          return { ok: false, error: json.error ?? 'Failed to register complaint.' };
        }
        if (authToken) await fetchLiveTables();
        return { ok: true, complaint: json.complaint as Complaint };
      }

      const complaintNumber = generateComplaintNumber(
        activeStore.complaints.map((c) => c.complaint_number),
      );
      const newComplaint: Complaint = {
        id: `cmp-${Date.now()}`,
        complaint_number: complaintNumber,
        category: input.category,
        description: input.description.trim(),
        road_name: input.road_name.trim(),
        ward_number: input.ward_number.trim(),
        landmark: input.landmark.trim(),
        latitude: input.latitude,
        longitude: Number(input.longitude),
        photo_url: uploaded?.url ?? null,
        reporter_name: input.reporter_name?.trim() || 'Anonymous Citizen',
        reporter_phone: input.reporter_phone?.trim() || null,
        reporter_email: input.reporter_email?.trim() || null,
        department_id: dept.id,
        assigned_officer_id: null,
        status: 'SUBMITTED',
        created_at: now,
        updated_at: now,
        is_demo: true,
      };

    setDemoStore((prev) => ({
      ...prev,
      complaints: [newComplaint, ...prev.complaints],
      complaintUpdates: [
        {
          id: `cu-${Date.now()}`,
          complaint_id: newComplaint.id,
          updated_by: null,
          updated_by_name: 'Automated Intake Routing',
          status: 'SUBMITTED',
          remarks: `Registered and assigned to ${dept.name} department.`,
          created_at: now,
        },
        ...prev.complaintUpdates,
      ],
      notifications: [
        {
          id: `notif-${Date.now()}-off`,
          recipient_id: null,
          recipient_role: 'officer',
          department_id: dept.id,
          title: `New Complaint ${complaintNumber}`,
          message: `${input.category} on ${input.road_name} (Ward ${input.ward_number}).`,
          entity_type: 'complaint',
          entity_id: newComplaint.id,
          is_read: false,
          created_at: now,
        },
        {
          id: `notif-${Date.now()}-sa`,
          recipient_id: null,
          recipient_role: 'super_admin',
          department_id: null,
          title: `New Complaint ${complaintNumber}`,
          message: `${input.category} routed to ${dept.name}.`,
          entity_type: 'complaint',
          entity_id: newComplaint.id,
          is_read: false,
          created_at: now,
        },
        ...prev.notifications,
      ],
      }));

      return { ok: true, complaint: newComplaint };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to register complaint.',
      };
    }
  };

  const updateComplaintStatus: PortalContextValue['updateComplaintStatus'] = async (
    complaintId,
    status,
    remarks,
  ) => {
    if (!currentUser) return { ok: false, error: 'Sign in required.' };
    const now = new Date().toISOString();

    if (!isDemoMode && supabaseConfigured && authToken) {
      const resp = await fetch(`/api/complaints/${complaintId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status, remarks }),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error ?? 'Failed to update complaint.' };
      await fetchLiveTables();
      return { ok: true };
    }

    setDemoStore((prev) => ({
      ...prev,
      complaints: prev.complaints.map((c) =>
        c.id === complaintId
          ? { ...c, status, assigned_officer_id: currentUser.id, updated_at: now }
          : c,
      ),
      complaintUpdates: [
        ...prev.complaintUpdates,
        {
          id: `cu-${Date.now()}`,
          complaint_id: complaintId,
          updated_by: currentUser.id,
          updated_by_name: currentUser.full_name,
          status,
          remarks: remarks.trim() || `Status updated to ${status.replace('_', ' ')}.`,
          created_at: now,
        },
      ],
    }));
    return { ok: true };
  };

  const createOfficialAccount: PortalContextValue['createOfficialAccount'] = async (input) => {
    if (!currentUser || currentUser.role !== 'super_admin') {
      return { ok: false, error: 'Only Super Admin can create official accounts.' };
    }

    if (!isDemoMode && supabaseConfigured && authToken) {
      const resp = await fetch('/api/admin/create-official', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(input),
      });
      const json = await resp.json();
      if (!resp.ok) return { ok: false, error: json.error ?? 'Failed to create official.' };
      await fetchLiveTables();
      return { ok: true };
    }

    const now = new Date().toISOString();
    const newId = `${input.role}-${Date.now()}`;
    const newProfile: Profile = {
      id: newId,
      email: input.email.trim(),
      full_name: input.full_name.trim(),
      organization_name: 'Ballari City Municipal Corporation',
      phone: input.phone.trim(),
      role: input.role,
      department_id: input.department_id,
      is_active: true,
      email_verified: true,
      created_at: now,
      is_demo: true,
    };

    setDemoStore((prev) => ({
      ...prev,
      profiles: [newProfile, ...prev.profiles],
      departments:
        input.role === 'department_head'
          ? prev.departments.map((d) =>
              d.id === input.department_id ? { ...d, head_profile_id: newId } : d,
            )
          : prev.departments,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actor_id: currentUser.id,
          actor_name: currentUser.full_name,
          actor_role: currentUser.role,
          action: 'CREATE_OFFICIAL_ACCOUNT',
          entity_type: 'profile',
          entity_id: newId,
          details: { email: newProfile.email, role: input.role, department_id: input.department_id },
          created_at: now,
        },
        ...prev.auditLogs,
      ],
    }));

    return { ok: true };
  };

  const toggleProfileActive = async (profileId: string) => {
    if (!isDemoMode && supabaseConfigured && authToken) {
      await fetch(`/api/admin/profiles/${profileId}/toggle`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await fetchLiveTables();
      return;
    }
    setDemoStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === profileId ? { ...p, is_active: !p.is_active } : p,
      ),
    }));
  };

  const updateDepartmentDetails = async (
    deptId: string,
    description: string,
    headProfileId: string | null,
  ) => {
    if (!isDemoMode && supabaseConfigured && authToken) {
      await fetch(`/api/admin/departments/${deptId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ description, head_profile_id: headProfileId }),
      });
      await fetchLiveTables();
      return;
    }
    setDemoStore((prev) => ({
      ...prev,
      departments: prev.departments.map((d) =>
        d.id === deptId ? { ...d, description, head_profile_id: headProfileId } : d,
      ),
    }));
  };

  const markNotificationRead = async (notifId: string) => {
    if (!isDemoMode && supabaseConfigured && authToken) {
      await fetch('/api/notifications/read', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ notifId }),
      });
      await fetchLiveTables();
      return;
    }
    setDemoStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notifId ? { ...n, is_read: true } : n,
      ),
    }));
  };

  const markAllNotificationsRead = async () => {
    if (!isDemoMode && supabaseConfigured && authToken) {
      await fetch('/api/notifications/read', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({}),
      });
      await fetchLiveTables();
      return;
    }
    setDemoStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, is_read: true })),
    }));
  };

  const configMessage = useMemo(() => {
    if (supabaseKeysPresent && !supabaseConfigured) {
      return `Supabase keys detected, but PostgreSQL check returned: "${supabaseDiagnostic ?? 'connection error'}". Running in DEMO DATA fallback until database permissions are granted.`;
    }
    const missing: string[] = [];
    if (!supabaseConfigured) missing.push('SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY');
    if (!mapboxConfigured) missing.push('VITE_MAPBOX_ACCESS_TOKEN');
    if (missing.length === 0) return null;
    return `Environment keys not configured (${missing.join(', ')}). Running in DEMO DATA mode with normal register/login and simulated GPS coordinates.`;
  }, [supabaseConfigured, supabaseKeysPresent, supabaseDiagnostic, mapboxConfigured]);

  const value: PortalContextValue = {
    supabaseConfigured,
    supabaseKeysPresent,
    supabaseDiagnostic,
    mapboxConfigured,
    needsSuperAdminSetup,
    superAdminPasscodeConfigured,
    isDemoMode,
    setDemoMode: setIsDemoMode,
    currentUser,
    authLoading,
    configMessage,
    liveError,
    departments: activeStore.departments,
    profiles: activeStore.profiles,
    applications: activeStore.applications,
    documents: activeStore.documents,
    workSessions: activeStore.workSessions,
    locationUpdates: activeStore.locationUpdates,
    workProgress: activeStore.workProgress,
    complaints: activeStore.complaints,
    complaintUpdates: activeStore.complaintUpdates,
    restorationProofs: activeStore.restorationProofs,
    notifications: activeStore.notifications,
    auditLogs: activeStore.auditLogs,
    loginWithCredentials,
    registerApplicant,
    claimSuperAdmin,
    switchDemoUser,
    logout,
    resetDemoData,
    submitApplication,
    resubmitCorrectedApplication,
    reviewApplication,
    controlWorkSession,
    recordLocationPing,
    submitWorkProgress,
    submitRestorationProof,
    verifyRestorationProof,
    submitComplaint,
    updateComplaintStatus,
    createOfficialAccount,
    toggleProfileActive,
    updateDepartmentDetails,
    markNotificationRead,
    markAllNotificationsRead,
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
