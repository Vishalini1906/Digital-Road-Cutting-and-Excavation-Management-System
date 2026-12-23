export type UserRole = 'applicant' | 'officer' | 'department_head' | 'super_admin';

export type ApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CORRECTION_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'WORK_IN_PROGRESS'
  | 'PAUSED'
  | 'RESTORATION_PENDING'
  | 'CLOSED';

export type ComplaintCategory =
  | 'Water leakage'
  | 'Drainage or sewage leakage'
  | 'Unauthorized road digging'
  | 'Open excavation'
  | 'Poor road restoration'
  | 'Road collapse'
  | 'Damaged electrical or telecom infrastructure'
  | 'Open manhole'
  | 'Traffic obstruction'
  | 'Other';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'ASSIGNED'
  | 'UNDER_INVESTIGATION'
  | 'ACTION_IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';

export type RestorationVerificationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'ADDITIONAL_PROOF_REQUIRED';

export type WorkSessionStatus = 'ACTIVE' | 'PAUSED' | 'STOPPED';

export type MapMarkerColor = 'green' | 'red' | 'yellow' | 'grey';

export interface Department {
  id: string;
  code: 'ROAD' | 'WATER' | 'UGD' | 'ELEC' | 'TELECOM';
  name: string;
  description: string;
  head_profile_id: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  organization_name: string | null;
  phone: string | null;
  role: UserRole;
  department_id: string | null;
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
  is_demo?: boolean;
}

export interface ApplicationDocument {
  id: string;
  application_id: string;
  uploaded_by: string | null;
  file_name: string;
  file_type: 'supporting_document' | 'site_photograph';
  storage_path: string;
  public_url: string;
  created_at: string;
}

export interface ExcavationApplication {
  id: string;
  application_number: string;
  applicant_id: string;
  applicant_name: string;
  organization_name: string;
  contact_phone: string;
  project_title: string;
  project_description: string;
  work_type: string;
  department_id: string;
  assigned_officer_id: string | null;
  road_name: string;
  ward_number: string;
  nearby_landmark: string;
  length_m: number;
  width_m: number;
  depth_m: number;
  proposed_start_date: string;
  proposed_end_date: string;
  approved_start_date: string | null;
  min_duration_days: number | null;
  max_duration_days: number | null;
  completion_deadline: string | null;
  work_conditions: string | null;
  review_remarks: string | null;
  latitude: number;
  longitude: number;
  status: ApplicationStatus;
  last_known_latitude: number | null;
  last_known_longitude: number | null;
  last_location_at: string | null;
  created_at: string;
  updated_at: string;
  is_demo?: boolean;
}

export interface WorkSession {
  id: string;
  application_id: string;
  applicant_id: string;
  status: WorkSessionStatus;
  started_at: string;
  paused_at: string | null;
  ended_at: string | null;
  total_active_seconds: number;
}

export interface LocationUpdate {
  id: string;
  work_session_id: string;
  application_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  is_simulated: boolean;
  recorded_at: string;
}

export interface WorkProgress {
  id: string;
  application_id: string;
  submitted_by: string;
  completion_percent: number;
  summary: string;
  photo_url: string | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  complaint_number: string;
  category: ComplaintCategory;
  description: string;
  road_name: string;
  ward_number: string;
  landmark: string;
  latitude: number;
  longitude: number;
  photo_url: string | null;
  reporter_name: string | null;
  reporter_phone: string | null;
  reporter_email: string | null;
  department_id: string;
  assigned_officer_id: string | null;
  status: ComplaintStatus;
  created_at: string;
  updated_at: string;
  is_demo?: boolean;
}

export interface ComplaintUpdate {
  id: string;
  complaint_id: string;
  updated_by: string | null;
  updated_by_name?: string;
  status: ComplaintStatus;
  remarks: string;
  created_at: string;
}

export interface RestorationProof {
  id: string;
  application_id: string;
  submitted_by: string;
  completion_description: string;
  photo_url: string;
  latitude: number;
  longitude: number;
  verification_status: RestorationVerificationStatus;
  verified_by: string | null;
  verification_remarks: string | null;
  submitted_at: string;
  verified_at: string | null;
}

export interface AppNotification {
  id: string;
  recipient_id: string | null;
  recipient_role: UserRole | null;
  department_id: string | null;
  title: string;
  message: string;
  entity_type: 'application' | 'complaint' | 'restoration' | 'system';
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}
