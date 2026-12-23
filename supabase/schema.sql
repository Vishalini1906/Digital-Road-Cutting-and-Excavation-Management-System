-- Ballari City Municipal Corporation
-- Digital Road Cutting & Excavation Permission Management System
-- Complete Supabase PostgreSQL Schema, RLS Policies, Realtime & Storage Setup

create extension if not exists "pgcrypto";

-- 1. DEPARTMENTS
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text unique not null,
  description text not null,
  head_profile_id uuid,
  created_at timestamptz not null default now()
);

-- 2. PROFILES (custom email/password auth, no Supabase Auth dependency)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text,
  full_name text not null,
  organization_name text,
  phone text,
  role text not null check (role in ('applicant', 'officer', 'department_head', 'super_admin')),
  department_id uuid references public.departments(id) on delete set null,
  is_active boolean not null default true,
  email_verified boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from information_schema.table_constraints
    where constraint_name = 'fk_departments_head' and table_name = 'departments'
  ) then
    alter table public.departments
      add constraint fk_departments_head
      foreign key (head_profile_id) references public.profiles(id) on delete set null;
  end if;
end $$;

-- 3. APPLICATIONS
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  application_number text unique not null,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  applicant_name text not null,
  organization_name text not null,
  contact_phone text not null,
  project_title text not null,
  project_description text not null,
  work_type text not null,
  department_id uuid not null references public.departments(id) on delete restrict,
  assigned_officer_id uuid references public.profiles(id) on delete set null,
  road_name text not null,
  ward_number text not null,
  nearby_landmark text not null,
  length_m numeric(8,2) not null check (length_m > 0),
  width_m numeric(8,2) not null check (width_m > 0),
  depth_m numeric(8,2) not null check (depth_m > 0),
  proposed_start_date date not null,
  proposed_end_date date not null,
  approved_start_date date,
  min_duration_days integer check (min_duration_days is null or min_duration_days > 0),
  max_duration_days integer check (max_duration_days is null or max_duration_days > 0),
  completion_deadline date,
  work_conditions text,
  review_remarks text,
  latitude double precision not null,
  longitude double precision not null,
  status text not null check (status in (
    'SUBMITTED',
    'UNDER_REVIEW',
    'CORRECTION_REQUIRED',
    'APPROVED',
    'REJECTED',
    'WORK_IN_PROGRESS',
    'PAUSED',
    'RESTORATION_PENDING',
    'CLOSED'
  )) default 'SUBMITTED',
  last_known_latitude double precision,
  last_known_longitude double precision,
  last_location_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. APPLICATION DOCUMENTS
create table if not exists public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  file_name text not null,
  file_type text not null check (file_type in ('supporting_document', 'site_photograph')),
  storage_path text not null,
  public_url text not null,
  created_at timestamptz not null default now()
);

-- 5. WORK SESSIONS
create table if not exists public.work_sessions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('ACTIVE', 'PAUSED', 'STOPPED')) default 'ACTIVE',
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  ended_at timestamptz,
  total_active_seconds integer not null default 0
);

-- 6. LOCATION UPDATES
create table if not exists public.location_updates (
  id uuid primary key default gen_random_uuid(),
  work_session_id uuid not null references public.work_sessions(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  is_simulated boolean not null default false,
  recorded_at timestamptz not null default now()
);

-- 7. WORK PROGRESS
create table if not exists public.work_progress (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  completion_percent integer not null check (completion_percent >= 0 and completion_percent <= 100),
  summary text not null,
  photo_url text,
  created_at timestamptz not null default now()
);

-- 8. COMPLAINTS
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_number text unique not null,
  category text not null check (category in (
    'Water leakage',
    'Drainage or sewage leakage',
    'Unauthorized road digging',
    'Open excavation',
    'Poor road restoration',
    'Road collapse',
    'Damaged electrical or telecom infrastructure',
    'Open manhole',
    'Traffic obstruction',
    'Other'
  )),
  description text not null,
  road_name text not null,
  ward_number text not null,
  landmark text not null,
  latitude double precision not null,
  longitude double precision not null,
  photo_url text,
  reporter_name text,
  reporter_phone text,
  reporter_email text,
  department_id uuid not null references public.departments(id) on delete restrict,
  assigned_officer_id uuid references public.profiles(id) on delete set null,
  status text not null check (status in (
    'SUBMITTED',
    'ASSIGNED',
    'UNDER_INVESTIGATION',
    'ACTION_IN_PROGRESS',
    'RESOLVED',
    'CLOSED'
  )) default 'SUBMITTED',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. COMPLAINT UPDATES
create table if not exists public.complaint_updates (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id) on delete cascade,
  updated_by uuid references public.profiles(id) on delete set null,
  status text not null,
  remarks text not null,
  created_at timestamptz not null default now()
);

-- 10. RESTORATION PROOFS
create table if not exists public.restoration_proofs (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  completion_description text not null,
  photo_url text not null,
  latitude double precision not null,
  longitude double precision not null,
  verification_status text not null check (verification_status in ('PENDING', 'APPROVED', 'REJECTED', 'ADDITIONAL_PROOF_REQUIRED')) default 'PENDING',
  verified_by uuid references public.profiles(id) on delete set null,
  verification_remarks text,
  submitted_at timestamptz not null default now(),
  verified_at timestamptz
);

-- 11. NOTIFICATIONS
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references public.profiles(id) on delete cascade,
  recipient_role text check (recipient_role in ('applicant', 'officer', 'department_head', 'super_admin')),
  department_id uuid references public.departments(id) on delete cascade,
  title text not null,
  message text not null,
  entity_type text not null check (entity_type in ('application', 'complaint', 'restoration', 'system')),
  entity_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 12. AUDIT LOGS
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ENABLE ROW LEVEL SECURITY
-- All authenticated reads/mutations go through the Express backend (/api/*)
-- using SUPABASE_SERVICE_ROLE_KEY after verifying custom Bearer session tokens.
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.applications enable row level security;
alter table public.application_documents enable row level security;
alter table public.work_sessions enable row level security;
alter table public.location_updates enable row level security;
alter table public.work_progress enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_updates enable row level security;
alter table public.restoration_proofs enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Public read-only access for departments list; all other tables are served via authenticated /api/* routes
drop policy if exists "Public read departments" on public.departments;
create policy "Public read departments" on public.departments for select using (true);

-- SEED FIVE MANDATORY DEPARTMENTS
insert into public.departments (code, name, description) values
  ('ROAD', 'Road & Infrastructure', 'Asphalt road cutting, footpath civil works, median cuts, and arterial road restoration.'),
  ('WATER', 'Water Supply', 'Potable water distribution pipelines, valve chambers, and municipal supply connections.'),
  ('UGD', 'Underground Drainage', 'Sanitary sewer lines, storm water drains, and manhole chamber works.'),
  ('ELEC', 'Electrical', 'Underground HT/LT power cables, street lighting ducts, and transformer feeders.'),
  ('TELECOM', 'Telecom & Utilities', 'Optical fiber cables (OFC), broadband conduits, and city utility ducting.')
on conflict (code) do nothing;

-- STORAGE BUCKET FOR DOCUMENTS & SITE/RESTORATION PHOTOS
insert into storage.buckets (id, name, public)
values ('excavation-media', 'excavation-media', true)
on conflict (id) do nothing;

-- ENSURE SUPABASE API ROLES HAVE TABLE & SEQUENCE PRIVILEGES
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant select on public.departments to anon, authenticated;


