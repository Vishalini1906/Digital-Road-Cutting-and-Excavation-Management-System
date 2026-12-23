import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionApplicationStatus,
  generateApplicationNumber,
  generateComplaintNumber,
  getApplicationMarkerColor,
  isApplicationOverdue,
  mapComplaintCategoryToDepartmentCode,
  mapWorkTypeToDepartmentCode,
  validateApplicationInput,
  validateApprovalTerms,
} from './workflow';

test('generates sequential RC-2026-XXXX application numbers', () => {
  assert.equal(generateApplicationNumber([]), 'RC-2026-0001');
  assert.equal(
    generateApplicationNumber(['RC-2026-0001', 'RC-2026-0008', 'RC-2025-0099']),
    'RC-2026-0009',
  );
});

test('generates sequential CMP-2026-XXXX complaint numbers', () => {
  assert.equal(generateComplaintNumber([]), 'CMP-2026-0001');
  assert.equal(
    generateComplaintNumber(['CMP-2026-0004', 'CMP-2026-0005']),
    'CMP-2026-0006',
  );
});

test('routes complaint categories and work types to the 5 departments', () => {
  assert.equal(mapComplaintCategoryToDepartmentCode('Water leakage'), 'WATER');
  assert.equal(mapComplaintCategoryToDepartmentCode('Open manhole'), 'UGD');
  assert.equal(
    mapComplaintCategoryToDepartmentCode('Damaged electrical or telecom infrastructure'),
    'ELEC',
  );
  assert.equal(mapComplaintCategoryToDepartmentCode('Unauthorized road digging'), 'ROAD');
  assert.equal(mapWorkTypeToDepartmentCode('Optical Fiber / Telecom Conduit'), 'TELECOM');
  assert.equal(mapWorkTypeToDepartmentCode('Water Pipeline Trenching'), 'WATER');
});

test('enforces restoration verification gate before closing application', () => {
  const denied = canTransitionApplicationStatus('RESTORATION_PENDING', 'CLOSED', 'officer', {
    restorationApproved: false,
  });
  assert.equal(denied.allowed, false);

  const applicantDenied = canTransitionApplicationStatus(
    'RESTORATION_PENDING',
    'CLOSED',
    'applicant',
    { restorationApproved: true },
  );
  assert.equal(applicantDenied.allowed, false);

  const approved = canTransitionApplicationStatus('RESTORATION_PENDING', 'CLOSED', 'officer', {
    restorationApproved: true,
  });
  assert.equal(approved.allowed, true);
});

test('computes correct map marker colors for active, overdue, yellow, and closed sites', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  assert.equal(
    getApplicationMarkerColor(
      { status: 'WORK_IN_PROGRESS', completion_deadline: '2026-12-25' },
      now,
    ),
    'green',
  );
  assert.equal(
    getApplicationMarkerColor(
      { status: 'WORK_IN_PROGRESS', completion_deadline: '2026-12-10' },
      now,
    ),
    'red',
  );
  assert.equal(
    isApplicationOverdue({ status: 'APPROVED', completion_deadline: '2026-12-01' }, now),
    true,
  );
  assert.equal(
    getApplicationMarkerColor({ status: 'APPROVED', completion_deadline: '2026-12-25' }, now),
    'yellow',
  );
  assert.equal(
    getApplicationMarkerColor({ status: 'CLOSED', completion_deadline: '2026-12-01' }, now),
    'grey',
  );
});

test('validates application inputs and approval terms strictly', () => {
  const appErrors = validateApplicationInput({
    applicant_name: '',
    organization_name: 'Bellary Fiber',
    contact_phone: '9876543210',
    project_title: 'Test',
    project_description: 'Desc',
    road_name: 'Station Road',
    ward_number: '12',
    nearby_landmark: 'Royal Circle',
    length_m: 10,
    width_m: 1,
    depth_m: 1.5,
    proposed_start_date: '2026-12-20',
    proposed_end_date: '2026-12-18',
    latitude: null,
    longitude: null,
  });
  assert.equal(appErrors.length, 3);

  const termErrors = validateApprovalTerms({
    approved_start_date: '2026-12-20',
    min_duration_days: 5,
    max_duration_days: 3,
    completion_deadline: '2026-12-19',
    work_conditions: '',
  });
  assert.equal(termErrors.length, 3);
});
