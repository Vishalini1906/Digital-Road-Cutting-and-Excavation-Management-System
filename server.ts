import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  canTransitionApplicationStatus,
  generateApplicationNumber,
  generateComplaintNumber,
  mapComplaintCategoryToDepartmentCode,
  mapWorkTypeToDepartmentCode,
} from './src/utils/workflow';
import {
  hashPassword,
  sanitizeProfile,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './src/utils/serverAuth';
import type {
  ApplicationStatus,
  ComplaintCategory,
  ComplaintStatus,
  Profile,
  RestorationVerificationStatus,
  UserRole,
} from './src/types/domain';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const RAW_SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
let SUPABASE_URL = RAW_SUPABASE_URL;
let SUPABASE_URL_IS_DASHBOARD = false;
if (RAW_SUPABASE_URL) {
  try {
    const parsed = new URL(RAW_SUPABASE_URL);
    if (parsed.hostname === 'supabase.com') {
      SUPABASE_URL_IS_DASHBOARD = true;
    } else {
      SUPABASE_URL = parsed.origin;
    }
  } catch {
    // Keep raw value so diagnostic reports invalid URL
  }
}
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const VITE_MAPBOX_ACCESS_TOKEN = (process.env.VITE_MAPBOX_ACCESS_TOKEN || '').trim();
const SUPER_ADMIN_PASSCODE = (process.env.SUPER_ADMIN_PASSCODE || '').trim();
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

const SAFE_PROFILE_COLUMNS =
  'id, email, full_name, organization_name, phone, role, department_id, is_active, email_verified, created_at, updated_at';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface LocalAuthRecord {
  profile: Profile;
  passwordHash: string;
}

// In-memory store for custom register/login when Supabase credentials are not yet configured
const localAuthUsers = new Map<string, LocalAuthRecord>();

function getSupabaseAdmin(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || SUPABASE_URL_IS_DASHBOARD) return null;
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueTokenForProfile(profile: Profile): string {
  return signSessionToken(
    {
      sub: profile.id,
      role: profile.role,
      exp: Date.now() + SESSION_TTL_MS,
    },
    SESSION_SECRET,
  );
}

async function verifyCaller(
  req: Request,
  admin: SupabaseClient | null,
): Promise<{ profile: Profile } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token, SESSION_SECRET);
  if (!payload) return null;

  if (admin) {
    const { data: profile } = await admin
      .from('profiles')
      .select(SAFE_PROFILE_COLUMNS)
      .eq('id', payload.sub)
      .maybeSingle();

    if (!profile || !profile.is_active) return null;
    return { profile: profile as Profile };
  }

  for (const record of localAuthUsers.values()) {
    if (record.profile.id === payload.sub && record.profile.is_active) {
      return { profile: record.profile };
    }
  }
  return null;
}

async function hasSuperAdmin(admin: SupabaseClient | null): Promise<boolean> {
  if (admin) {
    const { data, error } = await admin
      .from('profiles')
      .select('id')
      .eq('role', 'super_admin')
      .limit(1);
    if (error) return false;
    return (data ?? []).length > 0;
  }
  for (const record of localAuthUsers.values()) {
    if (record.profile.role === 'super_admin') return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/config-status', async (_req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    let supabaseConnected = false;
    let supabaseDiagnostic = SUPABASE_URL_IS_DASHBOARD
      ? 'SUPABASE_URL points to supabase.com dashboard instead of your https://<project-ref>.supabase.co API URL'
      : 'Not configured';

    if (admin) {
      const { error } = await admin.from('departments').select('id').limit(1);
      if (!error) {
        supabaseConnected = true;
        supabaseDiagnostic = 'Connected to Supabase PostgreSQL';
      } else {
        supabaseDiagnostic = error.message;
      }
    }

    const adminExists = supabaseConnected ? await hasSuperAdmin(admin) : false;
    res.json({
      supabaseConfigured: Boolean(admin),
      supabaseConnected,
      supabaseDiagnostic,
      hasDatabaseUrl: Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL),
      adminServiceConfigured: supabaseConnected,
      mapboxConfigured: Boolean(
        VITE_MAPBOX_ACCESS_TOKEN && VITE_MAPBOX_ACCESS_TOKEN.startsWith('pk.'),
      ),
      needsSuperAdminSetup: !SUPER_ADMIN_PASSCODE && !adminExists,
      superAdminPasscodeConfigured: Boolean(SUPER_ADMIN_PASSCODE),
    });
  });

  // One-time Super Admin bootstrap when no SUPER_ADMIN_PASSCODE env var is set and no super_admin exists
  app.post('/api/auth/claim-super-admin', async (req: Request, res: Response) => {
    if (SUPER_ADMIN_PASSCODE) {
      res.status(403).json({
        error: 'Super Admin access is controlled by SUPER_ADMIN_PASSCODE in server environment.',
      });
      return;
    }

    const admin = getSupabaseAdmin();
    if (await hasSuperAdmin(admin)) {
      res.status(403).json({ error: 'Super Admin account has already been initialized.' });
      return;
    }

    const { email, password, full_name, phone } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (
      !normalizedEmail ||
      !normalizedEmail.includes('@') ||
      typeof password !== 'string' ||
      password.length < 8 ||
      typeof full_name !== 'string' ||
      !full_name.trim()
    ) {
      res.status(400).json({
        error: 'Valid email, full name, and an 8+ character password are required.',
      });
      return;
    }

    const passwordHash = hashPassword(password);

    if (admin) {
      const { data: existing } = await admin
        .from('profiles')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const { data: created, error } = await admin
        .from('profiles')
        .insert({
          email: normalizedEmail,
          password_hash: passwordHash,
          full_name: full_name.trim(),
          organization_name: 'Ballari City Municipal Corporation',
          phone: typeof phone === 'string' ? phone.trim() || null : null,
          role: 'super_admin',
          department_id: null,
          is_active: true,
          email_verified: true,
        })
        .select(SAFE_PROFILE_COLUMNS)
        .single();

      if (error || !created) {
        res.status(400).json({ error: error?.message ?? 'Could not initialize Super Admin.' });
        return;
      }

      const safeProfile = sanitizeProfile(created) as Profile;
      const token = issueTokenForProfile(safeProfile);
      res.status(201).json({ token, profile: safeProfile });
      return;
    }

    if (localAuthUsers.has(normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const profile: Profile = {
      id: `admin-${crypto.randomUUID()}`,
      email: normalizedEmail,
      full_name: full_name.trim(),
      organization_name: 'Ballari City Municipal Corporation',
      phone: typeof phone === 'string' ? phone.trim() || null : null,
      role: 'super_admin',
      department_id: null,
      is_active: true,
      email_verified: true,
      created_at: now,
      is_demo: true,
    };
    localAuthUsers.set(normalizedEmail, { profile, passwordHash });
    const token = issueTokenForProfile(profile);
    res.status(201).json({ token, profile });
  });

  // Normal applicant registration (no email confirmation gate)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const { email, password, full_name, organization_name, phone } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (
      !normalizedEmail ||
      !normalizedEmail.includes('@') ||
      typeof password !== 'string' ||
      password.length < 6 ||
      typeof full_name !== 'string' ||
      !full_name.trim() ||
      typeof organization_name !== 'string' ||
      !organization_name.trim()
    ) {
      res.status(400).json({
        error: 'Full name, organization, valid email, and a 6+ character password are required.',
      });
      return;
    }

    const passwordHash = hashPassword(password);
    const admin = getSupabaseAdmin();

    if (admin) {
      const { data: existing } = await admin
        .from('profiles')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existing) {
        res.status(409).json({ error: 'An account with this email is already registered.' });
        return;
      }

      const { data: created, error } = await admin
        .from('profiles')
        .insert({
          email: normalizedEmail,
          password_hash: passwordHash,
          full_name: full_name.trim(),
          organization_name: organization_name.trim(),
          phone: typeof phone === 'string' ? phone.trim() || null : null,
          role: 'applicant',
          department_id: null,
          is_active: true,
          email_verified: true,
        })
        .select(SAFE_PROFILE_COLUMNS)
        .single();

      if (error || !created) {
        res.status(400).json({ error: error?.message ?? 'Failed to register applicant.' });
        return;
      }

      const safeProfile = sanitizeProfile(created) as Profile;
      const token = issueTokenForProfile(safeProfile);
      res.status(201).json({ token, profile: safeProfile });
      return;
    }

    // Local preview registration before Supabase keys are added
    if (localAuthUsers.has(normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email is already registered.' });
      return;
    }

    const now = new Date().toISOString();
    const profile: Profile = {
      id: `app-user-${crypto.randomUUID()}`,
      email: normalizedEmail,
      full_name: full_name.trim(),
      organization_name: organization_name.trim(),
      phone: typeof phone === 'string' ? phone.trim() || null : null,
      role: 'applicant',
      department_id: null,
      is_active: true,
      email_verified: true,
      created_at: now,
      is_demo: true,
    };

    localAuthUsers.set(normalizedEmail, { profile, passwordHash });
    const token = issueTokenForProfile(profile);
    res.status(201).json({ token, profile, isLocalMode: true });
  });

  // Normal email + password login
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const admin = getSupabaseAdmin();

    if (admin) {
      const { data: userRow, error } = await admin
        .from('profiles')
        .select('*')
        .eq('email', normalizedEmail)
        .maybeSingle();

      // Allow env-configured SUPER_ADMIN_PASSCODE override for super_admin
      if (
        SUPER_ADMIN_PASSCODE &&
        constantTimeMatch(password, SUPER_ADMIN_PASSCODE) &&
        (!userRow || userRow.role === 'super_admin')
      ) {
        if (userRow) {
          if (!userRow.is_active) {
            res.status(403).json({ error: 'This account has been deactivated.' });
            return;
          }
          const safe = sanitizeProfile(userRow) as Profile;
          res.json({ token: issueTokenForProfile(safe), profile: safe });
          return;
        }
        const { data: createdAdmin, error: createAdminError } = await admin
          .from('profiles')
          .insert({
            email: normalizedEmail,
            password_hash: hashPassword(password),
            full_name: 'BCMC Commissioner (Super Admin)',
            organization_name: 'Ballari City Municipal Corporation',
            role: 'super_admin',
            is_active: true,
            email_verified: true,
          })
          .select(SAFE_PROFILE_COLUMNS)
          .single();
        if (createAdminError) {
          res.status(500).json({ error: createAdminError.message });
          return;
        }
        if (createdAdmin) {
          const safe = sanitizeProfile(createdAdmin) as Profile;
          res.json({ token: issueTokenForProfile(safe), profile: safe });
          return;
        }
      }

      if (error || !userRow || !verifyPassword(password, userRow.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (!userRow.is_active) {
        res.status(403).json({ error: 'Account is deactivated. Contact the BCMC Super Admin.' });
        return;
      }

      const safeProfile = sanitizeProfile(userRow) as Profile;
      const token = issueTokenForProfile(safeProfile);
      res.json({ token, profile: safeProfile });
      return;
    }

    // Local preview login before Supabase keys are added
    const localRecord = localAuthUsers.get(normalizedEmail);
    if (
      SUPER_ADMIN_PASSCODE &&
      constantTimeMatch(password, SUPER_ADMIN_PASSCODE) &&
      (!localRecord || localRecord.profile.role === 'super_admin')
    ) {
      const profile: Profile = localRecord?.profile ?? {
        id: `admin-${crypto.randomUUID()}`,
        email: normalizedEmail,
        full_name: 'BCMC Commissioner (Super Admin)',
        organization_name: 'Ballari City Municipal Corporation',
        phone: null,
        role: 'super_admin',
        department_id: null,
        is_active: true,
        email_verified: true,
        created_at: new Date().toISOString(),
        is_demo: true,
      };
      if (!localRecord) {
        localAuthUsers.set(normalizedEmail, { profile, passwordHash: hashPassword(password) });
      }
      res.json({ token: issueTokenForProfile(profile), profile, isLocalMode: true });
      return;
    }

    if (!localRecord || !verifyPassword(password, localRecord.passwordHash)) {
      res.status(401).json({
        error:
          'Invalid email or password. Register a new applicant account or select a Demo Role card to preview portals.',
      });
      return;
    }

    if (!localRecord.profile.is_active) {
      res.status(403).json({ error: 'Account is deactivated.' });
      return;
    }

    const token = issueTokenForProfile(localRecord.profile);
    res.json({ token, profile: localRecord.profile, isLocalMode: true });
  });

  // Public departments for Landing Page when live Supabase is connected
  app.get('/api/public/departments', async (_req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const { data, error } = await admin.from('departments').select('*').order('name');
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ departments: data ?? [] });
  });

  // Authenticated portal data loader (role-scoped on server)
  app.get('/api/portal-data', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const { profile } = caller;
    const role = profile.role;

    const deptsPromise = admin.from('departments').select('*').order('name');

    let profilesPromise = admin
      .from('profiles')
      .select(SAFE_PROFILE_COLUMNS)
      .eq('id', profile.id);
    if (role === 'super_admin') {
      profilesPromise = admin
        .from('profiles')
        .select(SAFE_PROFILE_COLUMNS)
        .order('created_at', { ascending: false });
    } else if ((role === 'officer' || role === 'department_head') && profile.department_id) {
      profilesPromise = admin
        .from('profiles')
        .select(SAFE_PROFILE_COLUMNS)
        .or(`id.eq.${profile.id},department_id.eq.${profile.department_id}`);
    }

    let appsQuery = admin
      .from('applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (role === 'applicant') {
      appsQuery = appsQuery.eq('applicant_id', profile.id);
    } else if ((role === 'officer' || role === 'department_head') && profile.department_id) {
      appsQuery = appsQuery.eq('department_id', profile.department_id);
    }

    let complaintsQuery = admin
      .from('complaints')
      .select('*')
      .order('created_at', { ascending: false });
    if ((role === 'officer' || role === 'department_head') && profile.department_id) {
      complaintsQuery = complaintsQuery.eq('department_id', profile.department_id);
    }

    let notificationsQuery = admin
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (role === 'applicant') {
      notificationsQuery = notificationsQuery.eq('recipient_id', profile.id);
    } else if (role !== 'super_admin') {
      if (profile.department_id) {
        if (role === 'department_head') {
          notificationsQuery = notificationsQuery.or(
            `recipient_id.eq.${profile.id},and(recipient_role.eq.department_head,department_id.eq.${profile.department_id}),and(recipient_role.eq.officer,department_id.eq.${profile.department_id})`,
          );
        } else {
          notificationsQuery = notificationsQuery.or(
            `recipient_id.eq.${profile.id},and(recipient_role.eq.${role},department_id.eq.${profile.department_id})`,
          );
        }
      } else {
        notificationsQuery = notificationsQuery.eq('recipient_id', profile.id);
      }
    }

    const auditsPromise =
      role === 'super_admin' || role === 'department_head'
        ? admin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null });

    const [deptsRes, profilesRes, appsRes, cmpsRes, notifsRes, auditsRes] = await Promise.all([
      deptsPromise,
      profilesPromise,
      appsQuery,
      complaintsQuery,
      notificationsQuery,
      auditsPromise,
    ]);

    const primaryError =
      deptsRes.error ||
      profilesRes.error ||
      appsRes.error ||
      cmpsRes.error ||
      notifsRes.error ||
      auditsRes.error;
    if (primaryError) {
      res.status(500).json({ error: `Supabase query failed: ${primaryError.message}` });
      return;
    }

    const apps = appsRes.data ?? [];
    const appIds = apps.map((a: { id: string }) => a.id);
    const cmpIds = (cmpsRes.data ?? []).map((c: { id: string }) => c.id);

    const [docsRes, sessionsRes, locsRes, progRes, restsRes, cmpUpdatesRes] = await Promise.all([
      appIds.length > 0
        ? admin
            .from('application_documents')
            .select('*')
            .in('application_id', appIds)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      appIds.length > 0
        ? admin
            .from('work_sessions')
            .select('*')
            .in('application_id', appIds)
            .order('started_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      appIds.length > 0
        ? admin
            .from('location_updates')
            .select('*')
            .in('application_id', appIds)
            .order('recorded_at', { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [], error: null }),
      appIds.length > 0
        ? admin
            .from('work_progress')
            .select('*')
            .in('application_id', appIds)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      appIds.length > 0
        ? admin
            .from('restoration_proofs')
            .select('*')
            .in('application_id', appIds)
            .order('submitted_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      cmpIds.length > 0
        ? admin
            .from('complaint_updates')
            .select('*')
            .in('complaint_id', cmpIds)
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
    ]);

    const secondaryError =
      docsRes.error ||
      sessionsRes.error ||
      locsRes.error ||
      progRes.error ||
      restsRes.error ||
      cmpUpdatesRes.error;
    if (secondaryError) {
      res.status(500).json({ error: `Supabase detail query failed: ${secondaryError.message}` });
      return;
    }

    res.json({
      departments: deptsRes.data ?? [],
      profiles: profilesRes.data ?? [],
      applications: apps,
      documents: docsRes.data ?? [],
      workSessions: sessionsRes.data ?? [],
      locationUpdates: locsRes.data ?? [],
      workProgress: progRes.data ?? [],
      complaints: cmpsRes.data ?? [],
      complaintUpdates: cmpUpdatesRes.data ?? [],
      restorationProofs: restsRes.data ?? [],
      notifications: notifsRes.data ?? [],
      auditLogs: auditsRes.data ?? [],
    });
  });

  // Upload media to Supabase Storage via server
  app.post('/api/upload', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live storage is not configured.' });
      return;
    }

    const { folder, fileName, contentType, base64Data } = req.body ?? {};
    const allowedMimeTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ]);
    if (
      typeof folder !== 'string' ||
      typeof fileName !== 'string' ||
      typeof contentType !== 'string' ||
      typeof base64Data !== 'string' ||
      !allowedMimeTypes.has(contentType)
    ) {
      res.status(400).json({ error: 'Invalid upload payload or unsupported file type.' });
      return;
    }

    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    if (!safeFolder || safeFolder.includes('..')) {
      res.status(400).json({ error: 'Invalid storage folder.' });
      return;
    }

    // Allow public complaint photo uploads only into complaints folder; all others require auth
    if (!safeFolder.startsWith('complaints')) {
      const caller = await verifyCaller(req, admin);
      if (!caller) {
        res.status(401).json({ error: 'Authentication required for file uploads.' });
        return;
      }
    }

    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.byteLength > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'File size exceeds 4 MB limit.' });
      return;
    }

    const ext = (fileName.split('.').pop() || 'bin').replace(/[^a-zA-Z0-9]/g, '');
    const storagePath = `${safeFolder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { error } = await admin.storage
      .from('excavation-media')
      .upload(storagePath, buffer, { contentType, upsert: false });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const { data } = admin.storage.from('excavation-media').getPublicUrl(storagePath);
    res.status(201).json({ path: storagePath, url: data.publicUrl });
  });

  // Submit new excavation application
  app.post('/api/applications', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'applicant') {
      res.status(403).json({ error: 'Only registered applicants can submit tickets.' });
      return;
    }

    const body = req.body ?? {};
    const [deptsRes, existingAppsRes] = await Promise.all([
      admin.from('departments').select('*'),
      admin.from('applications').select('application_number'),
    ]);
    if (deptsRes.error || existingAppsRes.error) {
      res.status(500).json({
        error: deptsRes.error?.message || existingAppsRes.error?.message || 'Database read failed.',
      });
      return;
    }
    const depts = deptsRes.data;
    const existingApps = existingAppsRes.data;

    const deptCode = mapWorkTypeToDepartmentCode(String(body.work_type ?? ''));
    const resolvedDept =
      (depts ?? []).find((d: { id: string }) => d.id === body.department_id) ??
      (depts ?? []).find((d: { code: string }) => d.code === deptCode) ??
      (depts ?? [])[0];

    if (!resolvedDept) {
      res.status(400).json({ error: 'Department configuration missing in database.' });
      return;
    }

    const appNumber = generateApplicationNumber(
      (existingApps ?? []).map((a: { application_number: string }) => a.application_number),
    );

    const { data: created, error } = await admin
      .from('applications')
      .insert({
        application_number: appNumber,
        applicant_id: caller.profile.id,
        applicant_name: String(body.applicant_name ?? '').trim(),
        organization_name: String(body.organization_name ?? '').trim(),
        contact_phone: String(body.contact_phone ?? '').trim(),
        project_title: String(body.project_title ?? '').trim(),
        project_description: String(body.project_description ?? '').trim(),
        work_type: String(body.work_type ?? '').trim(),
        department_id: resolvedDept.id,
        road_name: String(body.road_name ?? '').trim(),
        ward_number: String(body.ward_number ?? '').trim(),
        nearby_landmark: String(body.nearby_landmark ?? '').trim(),
        length_m: Number(body.length_m),
        width_m: Number(body.width_m),
        depth_m: Number(body.depth_m),
        proposed_start_date: body.proposed_start_date,
        proposed_end_date: body.proposed_end_date,
        latitude: Number(body.latitude),
        longitude: Number(body.longitude),
        status: 'SUBMITTED',
      })
      .select('*')
      .single();

    if (error || !created) {
      res.status(400).json({ error: error?.message ?? 'Failed to save ticket.' });
      return;
    }

    const docs = Array.isArray(body.documents) ? body.documents : [];
    for (const doc of docs) {
      if (doc && typeof doc.public_url === 'string' && typeof doc.file_name === 'string') {
        const { error: docError } = await admin.from('application_documents').insert({
          application_id: created.id,
          uploaded_by: caller.profile.id,
          file_name: doc.file_name,
          file_type:
            doc.file_type === 'site_photograph' ? 'site_photograph' : 'supporting_document',
          storage_path: String(doc.storage_path ?? ''),
          public_url: doc.public_url,
        });
        if (docError) {
          res.status(500).json({ error: `Failed to link document: ${docError.message}` });
          return;
        }
      }
    }

    const { error: notifError } = await admin.from('notifications').insert([
      {
        recipient_role: 'officer',
        department_id: resolvedDept.id,
        title: `New Ticket ${appNumber}`,
        message: `${created.project_title} (${created.road_name}) submitted for review.`,
        entity_type: 'application',
        entity_id: created.id,
      },
      {
        recipient_role: 'department_head',
        department_id: resolvedDept.id,
        title: `Department Pending Permit: ${appNumber}`,
        message: `${created.road_name} (Ward ${created.ward_number}) awaits review.`,
        entity_type: 'application',
        entity_id: created.id,
      },
      {
        recipient_role: 'super_admin',
        department_id: null,
        title: `New Ticket ${appNumber}`,
        message: `Assigned to ${resolvedDept.name}.`,
        entity_type: 'application',
        entity_id: created.id,
      },
    ]);
    if (notifError) {
      res.status(500).json({ error: `Failed to write notifications: ${notifError.message}` });
      return;
    }

    const { error: auditError } = await admin.from('audit_logs').insert({
      actor_id: caller.profile.id,
      actor_name: caller.profile.full_name,
      actor_role: caller.profile.role,
      action: 'APPLICATION_SUBMITTED',
      entity_type: 'application',
      entity_id: appNumber,
      details: { road_name: created.road_name, department: resolvedDept.name },
    });
    if (auditError) {
      res.status(500).json({ error: `Failed to write audit log: ${auditError.message}` });
      return;
    }

    res.status(201).json({ application: created });
  });

  // Applicant resubmits after CORRECTION_REQUIRED
  app.patch('/api/applications/:id/resubmit', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'applicant') {
      res.status(403).json({ error: 'Applicant authentication required.' });
      return;
    }

    const { id } = req.params;
    const { data: appRow } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!appRow || appRow.applicant_id !== caller.profile.id) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const check = canTransitionApplicationStatus(
      appRow.status as ApplicationStatus,
      'SUBMITTED',
      caller.profile.role,
    );
    if (!check.allowed) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const allowed = [
      'project_title',
      'project_description',
      'road_name',
      'ward_number',
      'nearby_landmark',
      'length_m',
      'width_m',
      'depth_m',
      'proposed_start_date',
      'proposed_end_date',
    ];
    const safeUpdates: Record<string, unknown> = {
      status: 'SUBMITTED',
      updated_at: new Date().toISOString(),
    };
    for (const key of allowed) {
      if (req.body && key in req.body) {
        safeUpdates[key] = req.body[key];
      }
    }

    const { error } = await admin.from('applications').update(safeUpdates).eq('id', id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  });

  // Super Admin creates Officer or Department Head accounts (no Supabase Auth dependency)
  app.post('/api/admin/create-official', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({
        error:
          'Server-side Supabase credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured.',
      });
      return;
    }

    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'super_admin') {
      res
        .status(403)
        .json({ error: 'Only an authenticated Super Admin can create official accounts.' });
      return;
    }

    const { email, password, full_name, phone, role, department_id } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (
      !normalizedEmail ||
      !normalizedEmail.includes('@') ||
      typeof password !== 'string' ||
      typeof full_name !== 'string' ||
      !full_name.trim() ||
      (role !== 'officer' && role !== 'department_head') ||
      typeof department_id !== 'string'
    ) {
      res.status(400).json({ error: 'Invalid official account payload.' });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const { data: existing } = await admin
      .from('profiles')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { data: deptsList } = await admin.from('departments').select('id, code');
    const matchedDept = (deptsList ?? []).find(
      (d: { id: string; code: string }) =>
        d.id === department_id || d.code.toUpperCase() === department_id.toUpperCase(),
    );
    if (!matchedDept) {
      res.status(400).json({ error: 'Invalid department selected.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .insert({
        email: normalizedEmail,
        password_hash: passwordHash,
        full_name: full_name.trim(),
        organization_name: 'Ballari City Municipal Corporation',
        phone: typeof phone === 'string' ? phone.trim() || null : null,
        role,
        department_id: matchedDept.id,
        is_active: true,
        email_verified: true,
      })
      .select(SAFE_PROFILE_COLUMNS)
      .single();

    if (profileError || !profile) {
      res.status(400).json({ error: profileError?.message ?? 'Failed to create official account.' });
      return;
    }

    if (role === 'department_head') {
      await admin
        .from('departments')
        .update({ head_profile_id: profile.id })
        .eq('id', matchedDept.id);
    }

    await admin.from('audit_logs').insert({
      actor_id: caller.profile.id,
      actor_name: caller.profile.full_name,
      actor_role: caller.profile.role,
      action: 'CREATE_OFFICIAL_ACCOUNT',
      entity_type: 'profile',
      entity_id: profile.id,
      details: { email: normalizedEmail, role, department_id: matchedDept.id },
    });

    res.status(201).json({ profile: sanitizeProfile(profile) });
  });

  app.patch('/api/admin/profiles/:id/toggle', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin access required.' });
      return;
    }
    const { id } = req.params;
    const { data: target } = await admin
      .from('profiles')
      .select('id, is_active')
      .eq('id', id)
      .maybeSingle();
    if (!target) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const { error: toggleErr } = await admin
      .from('profiles')
      .update({ is_active: !target.is_active })
      .eq('id', id);
    if (toggleErr) {
      res.status(400).json({ error: toggleErr.message });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/departments/:id', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin access required.' });
      return;
    }
    const { id } = req.params;
    const { description, head_profile_id } = req.body ?? {};
    const { error: deptErr } = await admin
      .from('departments')
      .update({
        description: String(description ?? '').trim(),
        head_profile_id: head_profile_id || null,
      })
      .eq('id', id);
    if (deptErr) {
      res.status(400).json({ error: deptErr.message });
      return;
    }
    res.json({ ok: true });
  });

  // Server-validated sensitive application workflow transitions
  app.post('/api/applications/:id/transition', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({
        error: 'Server-side Supabase credentials are not configured.',
      });
      return;
    }

    const caller = await verifyCaller(req, admin);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const { id } = req.params;
    const { targetStatus, updates } = req.body ?? {};
    if (typeof targetStatus !== 'string') {
      res.status(400).json({ error: 'targetStatus is required.' });
      return;
    }

    const { data: application, error: appErr } = await admin
      .from('applications')
      .select('*')
      .eq('id', id)
      .single();

    if (appErr || !application) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const role = caller.profile.role as UserRole;
    if (role === 'applicant' && application.applicant_id !== caller.profile.id) {
      res.status(403).json({ error: 'You do not own this ticket.' });
      return;
    }
    if (
      (role === 'officer' || role === 'department_head') &&
      application.department_id !== caller.profile.department_id
    ) {
      res.status(403).json({ error: 'Ticket belongs to another department.' });
      return;
    }

    const { data: proofs } = await admin
      .from('restoration_proofs')
      .select('verification_status')
      .eq('application_id', id);

    const restorationApproved = (proofs ?? []).some(
      (p: { verification_status: string }) => p.verification_status === 'APPROVED',
    );

    const check = canTransitionApplicationStatus(
      application.status as ApplicationStatus,
      targetStatus as ApplicationStatus,
      role,
      { restorationApproved },
    );

    if (!check.allowed) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const safePayload: Record<string, unknown> = {
      status: targetStatus,
      assigned_officer_id: caller.profile.id,
      updated_at: new Date().toISOString(),
    };

    if (updates && typeof updates === 'object') {
      const allowedFields = [
        'approved_start_date',
        'min_duration_days',
        'max_duration_days',
        'completion_deadline',
        'work_conditions',
        'review_remarks',
      ];
      for (const field of allowedFields) {
        if (field in updates) {
          safePayload[field] = updates[field];
        }
      }
    }

    const { data: updated, error: updateError } = await admin
      .from('applications')
      .update(safePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError) {
      res.status(400).json({ error: updateError.message });
      return;
    }

    await admin.from('notifications').insert({
      recipient_id: application.applicant_id,
      recipient_role: 'applicant',
      department_id: null,
      title: `Ticket ${application.application_number} ${targetStatus.replace('_', ' ')}`,
      message:
        String(safePayload.review_remarks ?? '') ||
        `Your excavation permit for ${application.road_name} is now ${targetStatus.replace('_', ' ')}.`,
      entity_type: 'application',
      entity_id: application.id,
    });

    await admin.from('audit_logs').insert({
      actor_id: caller.profile.id,
      actor_name: caller.profile.full_name,
      actor_role: caller.profile.role,
      action: `APPLICATION_${targetStatus}`,
      entity_type: 'application',
      entity_id: application.application_number,
      details: safePayload,
    });

    res.json({ application: updated });
  });

  // Work session lifecycle (START / PAUSE / RESUME / STOP)
  app.post('/api/applications/:id/work-session', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'applicant') {
      res.status(403).json({ error: 'Applicant authentication required.' });
      return;
    }

    const { id } = req.params;
    const { action, coords } = req.body ?? {};
    if (!['START', 'PAUSE', 'RESUME', 'STOP'].includes(action)) {
      res.status(400).json({ error: 'Invalid work session action.' });
      return;
    }

    const { data: appRow } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!appRow || appRow.applicant_id !== caller.profile.id) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const targetStatus: ApplicationStatus =
      action === 'START' || action === 'RESUME'
        ? 'WORK_IN_PROGRESS'
        : action === 'PAUSE'
          ? 'PAUSED'
          : 'RESTORATION_PENDING';

    const check = canTransitionApplicationStatus(
      appRow.status as ApplicationStatus,
      targetStatus,
      caller.profile.role,
    );
    if (!check.allowed) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const now = new Date().toISOString();
    const lat = Number(coords?.latitude ?? appRow.last_known_latitude ?? appRow.latitude);
    const lng = Number(coords?.longitude ?? appRow.last_known_longitude ?? appRow.longitude);

    const { error: appUpdateErr } = await admin
      .from('applications')
      .update({
        status: targetStatus,
        last_known_latitude: lat,
        last_known_longitude: lng,
        last_location_at: now,
        updated_at: now,
      })
      .eq('id', id);
    if (appUpdateErr) {
      res.status(400).json({ error: appUpdateErr.message });
      return;
    }

    const { data: existingSession, error: sessionQueryErr } = await admin
      .from('work_sessions')
      .select('*')
      .eq('application_id', id)
      .neq('status', 'STOPPED')
      .maybeSingle();
    if (sessionQueryErr) {
      res.status(500).json({ error: sessionQueryErr.message });
      return;
    }

    let sessionId = existingSession?.id;
    if (action === 'START' || !existingSession) {
      const { data: createdSession, error: sessionCreateErr } = await admin
        .from('work_sessions')
        .insert({
          application_id: id,
          applicant_id: caller.profile.id,
          status: 'ACTIVE',
          started_at: now,
        })
        .select('*')
        .single();
      if (sessionCreateErr) {
        res.status(400).json({ error: sessionCreateErr.message });
        return;
      }
      sessionId = createdSession?.id;
    } else {
      const { error: sessionUpdateErr } = await admin
        .from('work_sessions')
        .update({
          status: action === 'PAUSE' ? 'PAUSED' : action === 'RESUME' ? 'ACTIVE' : 'STOPPED',
          paused_at: action === 'PAUSE' ? now : null,
          ended_at: action === 'STOP' ? now : null,
        })
        .eq('id', existingSession.id);
      if (sessionUpdateErr) {
        res.status(400).json({ error: sessionUpdateErr.message });
        return;
      }
    }

    if (sessionId && coords) {
      const { error: locErr } = await admin.from('location_updates').insert({
        work_session_id: sessionId,
        application_id: id,
        latitude: lat,
        longitude: lng,
        accuracy_m: Number(coords.accuracy_m ?? 12),
        is_simulated: Boolean(coords.is_simulated),
        recorded_at: now,
      });
      if (locErr) {
        res.status(400).json({ error: locErr.message });
        return;
      }
    }

    res.json({ ok: true });
  });

  app.post('/api/applications/:id/location', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'applicant') {
      res.status(403).json({ error: 'Applicant authentication required.' });
      return;
    }

    const { id } = req.params;
    const { latitude, longitude, accuracy_m, is_simulated } = req.body ?? {};
    const { data: appRow } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!appRow || appRow.applicant_id !== caller.profile.id) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const { data: session } = await admin
      .from('work_sessions')
      .select('*')
      .eq('application_id', id)
      .eq('status', 'ACTIVE')
      .maybeSingle();

    if (!session) {
      res.status(400).json({ error: 'No active work session.' });
      return;
    }

    const now = new Date().toISOString();
    const { error: locInsertErr } = await admin.from('location_updates').insert({
      work_session_id: session.id,
      application_id: id,
      latitude: Number(latitude),
      longitude: Number(longitude),
      accuracy_m: Number(accuracy_m ?? 10),
      is_simulated: Boolean(is_simulated),
      recorded_at: now,
    });
    if (locInsertErr) {
      res.status(400).json({ error: locInsertErr.message });
      return;
    }
    const { error: locAppErr } = await admin
      .from('applications')
      .update({
        last_known_latitude: Number(latitude),
        last_known_longitude: Number(longitude),
        last_location_at: now,
      })
      .eq('id', id);
    if (locAppErr) {
      res.status(400).json({ error: locAppErr.message });
      return;
    }

    res.json({ ok: true });
  });

  app.post('/api/applications/:id/progress', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'applicant') {
      res.status(403).json({ error: 'Applicant authentication required.' });
      return;
    }

    const { id } = req.params;
    const { completion_percent, summary, photo_url } = req.body ?? {};
    const { data: appRow } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!appRow || appRow.applicant_id !== caller.profile.id) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const { error } = await admin.from('work_progress').insert({
      application_id: id,
      submitted_by: caller.profile.id,
      completion_percent: Number(completion_percent),
      summary: String(summary ?? '').trim(),
      photo_url: photo_url || null,
    });
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(201).json({ ok: true });
  });

  app.post('/api/applications/:id/restoration', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role !== 'applicant') {
      res.status(403).json({ error: 'Applicant authentication required.' });
      return;
    }

    const { id } = req.params;
    const { completion_description, photo_url, latitude, longitude } = req.body ?? {};
    const { data: appRow } = await admin.from('applications').select('*').eq('id', id).maybeSingle();
    if (!appRow || appRow.applicant_id !== caller.profile.id) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const { error } = await admin.from('restoration_proofs').insert({
      application_id: id,
      submitted_by: caller.profile.id,
      completion_description: String(completion_description ?? '').trim(),
      photo_url: String(photo_url ?? ''),
      latitude: Number(latitude),
      longitude: Number(longitude),
      verification_status: 'PENDING',
    });
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    await admin
      .from('applications')
      .update({ status: 'RESTORATION_PENDING', updated_at: new Date().toISOString() })
      .eq('id', id);

    await admin.from('notifications').insert({
      recipient_role: 'officer',
      department_id: appRow.department_id,
      title: `Restoration Proof: ${appRow.application_number}`,
      message: `Road restoration photo uploaded for ${appRow.road_name}. Ready for verification.`,
      entity_type: 'restoration',
      entity_id: appRow.id,
    });

    res.status(201).json({ ok: true });
  });

  app.post('/api/restorations/:id/verify', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role === 'applicant') {
      res.status(403).json({ error: 'Municipal official access required.' });
      return;
    }

    const { id } = req.params;
    const { decision, remarks } = req.body ?? {};
    const validDecisions: RestorationVerificationStatus[] = [
      'APPROVED',
      'REJECTED',
      'ADDITIONAL_PROOF_REQUIRED',
    ];
    if (!validDecisions.includes(decision)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }

    const { data: proof } = await admin
      .from('restoration_proofs')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!proof) {
      res.status(404).json({ error: 'Restoration proof not found.' });
      return;
    }

    const { data: appRow } = await admin
      .from('applications')
      .select('*')
      .eq('id', proof.application_id)
      .maybeSingle();
    if (!appRow) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    if (
      (caller.profile.role === 'officer' || caller.profile.role === 'department_head') &&
      appRow.department_id !== caller.profile.department_id
    ) {
      res.status(403).json({ error: 'Ticket belongs to another department.' });
      return;
    }

    const now = new Date().toISOString();
    const { error } = await admin
      .from('restoration_proofs')
      .update({
        verification_status: decision,
        verified_by: caller.profile.id,
        verification_remarks: String(remarks ?? '').trim(),
        verified_at: now,
      })
      .eq('id', id);

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const nextStatus: ApplicationStatus =
      decision === 'APPROVED' ? 'CLOSED' : 'WORK_IN_PROGRESS';

    await admin
      .from('applications')
      .update({
        status: nextStatus,
        review_remarks: String(remarks ?? '').trim(),
        updated_at: now,
      })
      .eq('id', appRow.id);

    await admin.from('notifications').insert({
      recipient_id: appRow.applicant_id,
      recipient_role: 'applicant',
      department_id: null,
      title: `Restoration ${decision.replace('_', ' ')}: ${appRow.application_number}`,
      message: String(remarks ?? '').trim() || `Restoration reviewed by ${caller.profile.full_name}.`,
      entity_type: 'restoration',
      entity_id: appRow.id,
    });

    await admin.from('audit_logs').insert({
      actor_id: caller.profile.id,
      actor_name: caller.profile.full_name,
      actor_role: caller.profile.role,
      action: `RESTORATION_${decision}`,
      entity_type: 'application',
      entity_id: appRow.application_number,
      details: { remarks: String(remarks ?? '').trim() },
    });

    res.json({ ok: true });
  });

  // Public or authenticated citizen complaint submission
  app.post('/api/complaints', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }

    const body = req.body ?? {};
    const [deptsRes, existingCmpsRes] = await Promise.all([
      admin.from('departments').select('*'),
      admin.from('complaints').select('complaint_number'),
    ]);
    if (deptsRes.error || existingCmpsRes.error) {
      res.status(500).json({
        error: deptsRes.error?.message || existingCmpsRes.error?.message || 'Database read failed.',
      });
      return;
    }
    const depts = deptsRes.data;
    const existingCmps = existingCmpsRes.data;

    const deptCode = mapComplaintCategoryToDepartmentCode(body.category as ComplaintCategory);
    const dept =
      (depts ?? []).find((d: { code: string }) => d.code === deptCode) ?? (depts ?? [])[0];
    if (!dept) {
      res.status(400).json({ error: 'Departments not seeded in database.' });
      return;
    }

    const complaintNumber = generateComplaintNumber(
      (existingCmps ?? []).map((c: { complaint_number: string }) => c.complaint_number),
    );

    const { data: created, error } = await admin
      .from('complaints')
      .insert({
        complaint_number: complaintNumber,
        category: body.category,
        description: String(body.description ?? '').trim(),
        road_name: String(body.road_name ?? '').trim(),
        ward_number: String(body.ward_number ?? '').trim(),
        landmark: String(body.landmark ?? '').trim(),
        latitude: Number(body.latitude),
        longitude: Number(body.longitude),
        photo_url: body.photo_url || null,
        reporter_name: String(body.reporter_name ?? '').trim() || 'Anonymous Citizen',
        reporter_phone: String(body.reporter_phone ?? '').trim() || null,
        reporter_email: String(body.reporter_email ?? '').trim() || null,
        department_id: dept.id,
        status: 'SUBMITTED',
      })
      .select('*')
      .single();

    if (error || !created) {
      res.status(400).json({ error: error?.message ?? 'Failed to register complaint.' });
      return;
    }

    const { error: cmpUpdateErr } = await admin.from('complaint_updates').insert({
      complaint_id: created.id,
      updated_by: null,
      status: 'SUBMITTED',
      remarks: `Registered and assigned to ${dept.name} department.`,
    });
    if (cmpUpdateErr) {
      res.status(500).json({ error: cmpUpdateErr.message });
      return;
    }

    const { error: cmpNotifErr } = await admin.from('notifications').insert([
      {
        recipient_role: 'officer',
        department_id: dept.id,
        title: `New Complaint ${complaintNumber}`,
        message: `${created.category} on ${created.road_name} (Ward ${created.ward_number}).`,
        entity_type: 'complaint',
        entity_id: created.id,
      },
      {
        recipient_role: 'super_admin',
        department_id: null,
        title: `New Complaint ${complaintNumber}`,
        message: `${created.category} routed to ${dept.name}.`,
        entity_type: 'complaint',
        entity_id: created.id,
      },
    ]);
    if (cmpNotifErr) {
      res.status(500).json({ error: cmpNotifErr.message });
      return;
    }

    res.status(201).json({ complaint: created });
  });

  app.patch('/api/complaints/:id/status', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller || caller.profile.role === 'applicant') {
      res.status(403).json({ error: 'Municipal official access required.' });
      return;
    }

    const { id } = req.params;
    const { status, remarks } = req.body ?? {};
    const { data: cmp } = await admin.from('complaints').select('*').eq('id', id).maybeSingle();
    if (!cmp) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    if (
      (caller.profile.role === 'officer' || caller.profile.role === 'department_head') &&
      cmp.department_id !== caller.profile.department_id
    ) {
      res.status(403).json({ error: 'Complaint belongs to another department.' });
      return;
    }

    const now = new Date().toISOString();
    const { error } = await admin
      .from('complaints')
      .update({
        status: status as ComplaintStatus,
        assigned_officer_id: caller.profile.id,
        updated_at: now,
      })
      .eq('id', id);

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const { error: historyErr } = await admin.from('complaint_updates').insert({
      complaint_id: id,
      updated_by: caller.profile.id,
      status: status as ComplaintStatus,
      remarks: String(remarks ?? '').trim() || `Status changed to ${status}.`,
    });
    if (historyErr) {
      res.status(500).json({ error: historyErr.message });
      return;
    }

    res.json({ ok: true });
  });

  app.patch('/api/notifications/read', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const caller = await verifyCaller(req, admin);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const { notifId } = req.body ?? {};
    let readError: { message: string } | null = null;
    if (typeof notifId === 'string' && notifId) {
      const { error } = await admin.from('notifications').update({ is_read: true }).eq('id', notifId);
      readError = error;
    } else if (caller.profile.role === 'super_admin') {
      const { error } = await admin.from('notifications').update({ is_read: true }).eq('is_read', false);
      readError = error;
    } else if (
      (caller.profile.role === 'officer' || caller.profile.role === 'department_head') &&
      caller.profile.department_id
    ) {
      const deptFilter =
        caller.profile.role === 'department_head'
          ? `recipient_id.eq.${caller.profile.id},and(recipient_role.eq.department_head,department_id.eq.${caller.profile.department_id}),and(recipient_role.eq.officer,department_id.eq.${caller.profile.department_id})`
          : `recipient_id.eq.${caller.profile.id},and(recipient_role.eq.officer,department_id.eq.${caller.profile.department_id})`;
      const { error } = await admin
        .from('notifications')
        .update({ is_read: true })
        .eq('is_read', false)
        .or(deptFilter);
      readError = error;
    } else {
      const { error } = await admin
        .from('notifications')
        .update({ is_read: true })
        .eq('recipient_id', caller.profile.id)
        .eq('is_read', false);
      readError = error;
    }
    if (readError) {
      res.status(400).json({ error: readError.message });
      return;
    }
    res.json({ ok: true });
  });

  // Public read-only tracking endpoint when Supabase is live
  app.get('/api/public/track', async (req: Request, res: Response) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({ error: 'Live database is not configured.' });
      return;
    }
    const query = String(req.query.q || '').trim().toUpperCase();
    if (!query) {
      res.status(400).json({ error: 'Tracking ID is required.' });
      return;
    }

    if (query.startsWith('CMP-')) {
      const { data: complaint } = await admin
        .from('complaints')
        .select('*')
        .eq('complaint_number', query)
        .maybeSingle();
      if (!complaint) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }
      const { data: history } = await admin
        .from('complaint_updates')
        .select('*')
        .eq('complaint_id', complaint.id)
        .order('created_at', { ascending: true });
      res.json({ type: 'complaint', record: complaint, history: history ?? [] });
      return;
    }

    const { data: application } = await admin
      .from('applications')
      .select(
        'id, application_number, project_title, organization_name, work_type, department_id, road_name, ward_number, nearby_landmark, status, proposed_start_date, proposed_end_date, approved_start_date, completion_deadline, updated_at',
      )
      .eq('application_number', query)
      .maybeSingle();

    if (!application) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    res.json({ type: 'application', record: application });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.resolve(__dirname, 'dist'))
      ? path.resolve(__dirname, 'dist')
      : path.resolve(__dirname, '..', 'dist');
    if (!fs.existsSync(path.join(distPath, 'index.html'))) {
      console.error(`Production build missing at ${distPath}. Run "npm run build" before starting.`);
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`BCMC Road Cutting Portal running at http://localhost:${PORT}`);
  });
  server.keepAliveTimeout = 120000;
  server.headersTimeout = 120000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
