import type {
  ApplicationStatus,
  ComplaintCategory,
  ComplaintStatus,
  Department,
  ExcavationApplication,
  MapMarkerColor,
  RestorationProof,
  UserRole,
} from '../types/domain';

export const BALLARI_CENTER = {
  latitude: 15.1394,
  longitude: 76.9214,
} as const;

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  CORRECTION_REQUIRED: 'Correction Required',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WORK_IN_PROGRESS: 'Work In Progress',
  PAUSED: 'Paused',
  RESTORATION_PENDING: 'Restoration Pending',
  CLOSED: 'Closed',
};

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  SUBMITTED: 'Submitted',
  ASSIGNED: 'Assigned',
  UNDER_INVESTIGATION: 'Under Investigation',
  ACTION_IN_PROGRESS: 'Action In Progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'Water leakage',
  'Drainage or sewage leakage',
  'Unauthorized road digging',
  'Open excavation',
  'Poor road restoration',
  'Road collapse',
  'Damaged electrical or telecom infrastructure',
  'Open manhole',
  'Traffic obstruction',
  'Other',
];

export const WORK_TYPES = [
  'Road Surface Cutting & Culvert',
  'Water Pipeline Trenching',
  'Sewer & Drainage Line',
  'Underground Power Cable Laying',
  'Optical Fiber / Telecom Conduit',
] as const;

export function generateApplicationNumber(existingNumbers: string[], year = 2026): string {
  const prefix = `RC-${year}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const seq = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateComplaintNumber(existingNumbers: string[], year = 2026): string {
  const prefix = `CMP-${year}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const seq = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function mapComplaintCategoryToDepartmentCode(
  category: ComplaintCategory,
): Department['code'] {
  switch (category) {
    case 'Water leakage':
      return 'WATER';
    case 'Drainage or sewage leakage':
    case 'Open manhole':
      return 'UGD';
    case 'Damaged electrical or telecom infrastructure':
      return 'ELEC';
    case 'Unauthorized road digging':
    case 'Open excavation':
    case 'Poor road restoration':
    case 'Road collapse':
    case 'Traffic obstruction':
    case 'Other':
    default:
      return 'ROAD';
  }
}

export function mapWorkTypeToDepartmentCode(workType: string): Department['code'] {
  const normalized = workType.toLowerCase();
  if (normalized.includes('water')) return 'WATER';
  if (normalized.includes('sewer') || normalized.includes('drain')) return 'UGD';
  if (normalized.includes('power') || normalized.includes('electric')) return 'ELEC';
  if (normalized.includes('fiber') || normalized.includes('telecom') || normalized.includes('ofc')) {
    return 'TELECOM';
  }
  return 'ROAD';
}

const ALLOWED_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CORRECTION_REQUIRED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CORRECTION_REQUIRED'],
  CORRECTION_REQUIRED: ['SUBMITTED', 'UNDER_REVIEW'],
  APPROVED: ['WORK_IN_PROGRESS', 'REJECTED'],
  REJECTED: [],
  WORK_IN_PROGRESS: ['PAUSED', 'RESTORATION_PENDING'],
  PAUSED: ['WORK_IN_PROGRESS', 'RESTORATION_PENDING'],
  RESTORATION_PENDING: ['CLOSED', 'WORK_IN_PROGRESS'],
  CLOSED: [],
};

export function canTransitionApplicationStatus(
  from: ApplicationStatus,
  to: ApplicationStatus,
  role: UserRole,
  options?: { restorationApproved?: boolean },
): { allowed: boolean; reason?: string } {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    return {
      allowed: false,
      reason: `Cannot transition ticket from ${from} to ${to}.`,
    };
  }

  // Role gates
  if (['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CORRECTION_REQUIRED'].includes(to)) {
    if (role !== 'officer' && role !== 'department_head' && role !== 'super_admin') {
      return { allowed: false, reason: 'Only municipal officials can review or approve tickets.' };
    }
  }

  if (['WORK_IN_PROGRESS', 'PAUSED', 'RESTORATION_PENDING'].includes(to)) {
    if (role === 'applicant') {
      // Allowed for applicant owning the approved permit
    } else if (role !== 'officer' && role !== 'department_head' && role !== 'super_admin') {
      return { allowed: false, reason: 'Unauthorized role for work execution state change.' };
    }
  }

  // Mandatory restoration verification gate before closing
  if (to === 'CLOSED') {
    if (role !== 'officer' && role !== 'department_head' && role !== 'super_admin') {
      return { allowed: false, reason: 'Only an officer can close a ticket after verification.' };
    }
    if (!options?.restorationApproved) {
      return {
        allowed: false,
        reason: 'Restoration photographs must be verified and approved before closing the ticket.',
      };
    }
  }

  return { allowed: true };
}

export function isApplicationOverdue(
  app: Pick<ExcavationApplication, 'status' | 'completion_deadline'>,
  now: Date = new Date(),
): boolean {
  if (!app.completion_deadline) return false;
  if (app.status === 'CLOSED' || app.status === 'REJECTED') return false;
  const deadline = new Date(`${app.completion_deadline}T23:59:59Z`);
  return now.getTime() > deadline.getTime();
}

export function getApplicationMarkerColor(
  app: Pick<ExcavationApplication, 'status' | 'completion_deadline'>,
  now: Date = new Date(),
): MapMarkerColor {
  if (app.status === 'CLOSED' || app.status === 'REJECTED') {
    return 'grey';
  }
  if (isApplicationOverdue(app, now)) {
    return 'red';
  }
  if (app.status === 'WORK_IN_PROGRESS') {
    return 'green';
  }
  if (app.status === 'APPROVED' || app.status === 'PAUSED' || app.status === 'RESTORATION_PENDING') {
    return 'yellow';
  }
  return 'yellow';
}

export function validateApplicationInput(input: {
  applicant_name: string;
  organization_name: string;
  contact_phone: string;
  project_title: string;
  project_description: string;
  road_name: string;
  ward_number: string;
  nearby_landmark: string;
  length_m: number;
  width_m: number;
  depth_m: number;
  proposed_start_date: string;
  proposed_end_date: string;
  latitude: number | null;
  longitude: number | null;
}): string[] {
  const errors: string[] = [];
  if (!input.applicant_name.trim()) errors.push('Applicant name is required.');
  if (!input.organization_name.trim()) errors.push('Organization name is required.');
  if (!input.contact_phone.trim()) errors.push('Contact phone number is required.');
  if (!input.project_title.trim()) errors.push('Project title is required.');
  if (!input.project_description.trim()) errors.push('Project description is required.');
  if (!input.road_name.trim()) errors.push('Road name is required.');
  if (!input.ward_number.trim()) errors.push('Ward number is required.');
  if (!input.nearby_landmark.trim()) errors.push('Nearby landmark is required.');
  if (!(input.length_m > 0 && input.length_m <= 5000)) errors.push('Excavation length must be between 0.1m and 5000m.');
  if (!(input.width_m > 0 && input.width_m <= 50)) errors.push('Excavation width must be between 0.1m and 50m.');
  if (!(input.depth_m > 0 && input.depth_m <= 20)) errors.push('Excavation depth must be between 0.1m and 20m.');
  if (!input.proposed_start_date || !input.proposed_end_date) {
    errors.push('Proposed start and end dates are required.');
  } else if (input.proposed_end_date < input.proposed_start_date) {
    errors.push('Proposed end date cannot be earlier than proposed start date.');
  }
  if (input.latitude === null || input.longitude === null) {
    errors.push('Select an excavation location on the Ballari map.');
  }
  return errors;
}

export function validateApprovalTerms(input: {
  approved_start_date: string;
  min_duration_days: number;
  max_duration_days: number;
  completion_deadline: string;
  work_conditions: string;
}): string[] {
  const errors: string[] = [];
  if (!input.approved_start_date) errors.push('Approved start date is required.');
  if (!(input.min_duration_days > 0)) errors.push('Minimum duration must be at least 1 day.');
  if (!(input.max_duration_days >= input.min_duration_days)) {
    errors.push('Maximum duration must be greater than or equal to minimum duration.');
  }
  if (!input.completion_deadline) {
    errors.push('Completion deadline is required.');
  } else if (input.approved_start_date && input.completion_deadline < input.approved_start_date) {
    errors.push('Completion deadline cannot precede approved start date.');
  }
  if (!input.work_conditions.trim()) errors.push('Basic work conditions are required.');
  return errors;
}

export function hasApprovedRestoration(proofs: RestorationProof[], applicationId: string): boolean {
  return proofs.some(
    (p) => p.application_id === applicationId && p.verification_status === 'APPROVED',
  );
}
