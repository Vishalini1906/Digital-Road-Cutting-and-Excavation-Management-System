import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  Map as MapIcon,
  MessageSquareWarning,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { usePortal } from '../context/PortalContext';
import type { ComplaintStatus, ExcavationApplication } from '../types/domain';
import {
  getApplicationMarkerColor,
  isApplicationOverdue,
  validateApprovalTerms,
} from '../utils/workflow';
import { BallariMap } from './BallariMap';
import { PortalShell, type SidebarNavItem } from './PortalShell';
import { ApplicationStatusLabel, ComplaintStatusLabel, RestorationStatusLabel } from './StatusText';

export function OfficialsPortal({ onBackToLanding }: { onBackToLanding: () => void }) {
  const {
    currentUser,
    departments,
    profiles,
    applications,
    documents,
    workProgress,
    locationUpdates,
    complaints,
    restorationProofs,
    reviewApplication,
    updateComplaintStatus,
    verifyRestorationProof,
  } = usePortal();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Officer Approval / Review Form State
  const [approvedStart, setApprovedStart] = useState('2026-12-18');
  const [minDuration, setMinDuration] = useState('4');
  const [maxDuration, setMaxDuration] = useState('10');
  const [deadline, setDeadline] = useState('2026-12-28');
  const [conditions, setConditions] = useState(
    'Provide safety barricades, reflective cones, and restore asphalt flush with road level.',
  );
  const [remarks, setRemarks] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  // Complaint Update State
  const [complaintRemarks, setComplaintRemarks] = useState<Record<string, string>>({});
  const [complaintFeedback, setComplaintFeedback] = useState<string | null>(null);

  // Restoration Verification Remarks
  const [restorationRemarks, setRestorationRemarks] = useState<Record<string, string>>({});
  const [restorationFeedback, setRestorationFeedback] = useState<string | null>(null);

  const isDeptHead = currentUser?.role === 'department_head';
  const myDept = departments.find((d) => d.id === currentUser?.department_id) ?? null;

  const deptApps = useMemo(() => {
    if (!currentUser?.department_id) return applications;
    return applications.filter((a) => a.department_id === currentUser.department_id);
  }, [applications, currentUser]);

  const deptComplaints = useMemo(() => {
    if (!currentUser?.department_id) return complaints;
    return complaints.filter((c) => c.department_id === currentUser.department_id);
  }, [complaints, currentUser]);

  const deptRestorations = useMemo(() => {
    const appIds = new Set(deptApps.map((a) => a.id));
    return restorationProofs.filter((r) => appIds.has(r.application_id));
  }, [deptApps, restorationProofs]);

  const deptOfficers = useMemo(() => {
    if (!currentUser?.department_id) return [];
    return profiles.filter(
      (p) => p.department_id === currentUser.department_id && p.role === 'officer',
    );
  }, [profiles, currentUser]);

  const stats = useMemo(() => {
    const pendingApps = deptApps.filter((a) =>
      ['SUBMITTED', 'UNDER_REVIEW', 'CORRECTION_REQUIRED'].includes(a.status),
    ).length;
    const approvedApps = deptApps.filter((a) => a.status === 'APPROVED').length;
    const activeSites = deptApps.filter((a) =>
      ['WORK_IN_PROGRESS', 'PAUSED'].includes(a.status),
    ).length;
    const overdueWork = deptApps.filter((a) => isApplicationOverdue(a)).length;
    const pendingRestoration = deptRestorations.filter(
      (r) => r.verification_status === 'PENDING',
    ).length;
    const openComplaints = deptComplaints.filter(
      (c) => c.status !== 'RESOLVED' && c.status !== 'CLOSED',
    ).length;
    return {
      pendingApps,
      approvedApps,
      activeSites,
      overdueWork,
      pendingRestoration,
      openComplaints,
    };
  }, [deptApps, deptRestorations, deptComplaints]);

  const chartData = useMemo(() => {
    return [
      { stage: 'Pending', count: stats.pendingApps },
      { stage: 'Approved', count: stats.approvedApps },
      { stage: 'Active', count: stats.activeSites },
      { stage: 'Overdue', count: stats.overdueWork },
      { stage: 'Restoration', count: stats.pendingRestoration },
      { stage: 'Open Issues', count: stats.openComplaints },
    ];
  }, [stats]);

  const filteredApps = useMemo(() => {
    if (statusFilter === 'ALL') return deptApps;
    return deptApps.filter((a) => a.status === statusFilter);
  }, [deptApps, statusFilter]);

  const selectedApp: ExcavationApplication | null =
    deptApps.find((a) => a.id === selectedAppId) ?? filteredApps[0] ?? deptApps[0] ?? null;

  const handleReviewAction = async (
    decision: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CORRECTION_REQUIRED',
  ) => {
    if (!selectedApp) return;
    setReviewFeedback(null);

    if (decision === 'APPROVED') {
      const errs = validateApprovalTerms({
        approved_start_date: approvedStart,
        min_duration_days: Number(minDuration),
        max_duration_days: Number(maxDuration),
        completion_deadline: deadline,
        work_conditions: conditions,
      });
      if (errs.length > 0) {
        setReviewFeedback(errs.join(' '));
        return;
      }
    }

    if ((decision === 'REJECTED' || decision === 'CORRECTION_REQUIRED') && !remarks.trim()) {
      setReviewFeedback('Please enter review remarks explaining the rejection or correction needed.');
      return;
    }

    const res = await reviewApplication(selectedApp.id, decision, {
      approved_start_date: decision === 'APPROVED' ? approvedStart : undefined,
      min_duration_days: decision === 'APPROVED' ? Number(minDuration) : undefined,
      max_duration_days: decision === 'APPROVED' ? Number(maxDuration) : undefined,
      completion_deadline: decision === 'APPROVED' ? deadline : undefined,
      work_conditions: decision === 'APPROVED' ? conditions : undefined,
      review_remarks: remarks.trim() || undefined,
    });

    if (res.ok) {
      setReviewFeedback(
        `Application ${selectedApp.application_number} updated to ${decision.replace('_', ' ')}. Applicant notified.`,
      );
      setRemarks('');
    } else {
      setReviewFeedback(res.error ?? 'Failed to update status.');
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'applications', label: 'Department Tickets', icon: ClipboardCheck, badge: stats.pendingApps },
    { id: 'map', label: 'Active Sites Map', icon: MapIcon, badge: stats.activeSites },
    { id: 'complaints', label: 'Public Complaints', icon: MessageSquareWarning, badge: stats.openComplaints },
    { id: 'restoration', label: 'Verify Restoration', icon: Camera, badge: stats.pendingRestoration },
    ...(isDeptHead
      ? [{ id: 'oversight', label: 'Department Oversight', icon: Users }]
      : []),
  ];

  return (
    <PortalShell
      portalTitle={isDeptHead ? 'Department Head Portal' : 'Municipal Officer Portal'}
      portalSubtitle={myDept?.name ?? 'Municipal Engineering'}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBackToLanding={onBackToLanding}
    >
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Pending Review', value: stats.pendingApps },
              { label: 'Approved', value: stats.approvedApps },
              { label: 'Active Sites', value: stats.activeSites },
              { label: 'Overdue Work', value: stats.overdueWork, danger: stats.overdueWork > 0 },
              { label: 'Pending Restoration', value: stats.pendingRestoration },
              { label: 'Open Complaints', value: stats.openComplaints },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p
                  className={`mt-2 font-display text-2xl font-bold tabular-nums ${
                    kpi.danger ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-sm font-bold text-slate-900">
                {myDept?.name} Workload Overview
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0F3A6E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Priority Action Queue
              </h2>
              <div className="mt-3 divide-y divide-slate-100">
                {deptApps.slice(0, 5).map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setSelectedAppId(app.id);
                      setActiveTab('applications');
                    }}
                    className="flex w-full items-center justify-between gap-2 py-3 text-left hover:bg-slate-50 px-1 rounded"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F3A6E] font-mono-tabular">
                        {app.application_number}
                      </p>
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {app.project_title}
                      </p>
                    </div>
                    <ApplicationStatusLabel
                      status={app.status}
                      overdue={isApplicationOverdue(app)}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'applications' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h2 className="font-display text-sm font-bold text-slate-900">
                {myDept?.name} Tickets ({filteredApps.length})
              </h2>
              <select
                aria-label="Filter tickets by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="CORRECTION_REQUIRED">Correction Required</option>
                <option value="APPROVED">Approved</option>
                <option value="WORK_IN_PROGRESS">Work In Progress</option>
                <option value="RESTORATION_PENDING">Restoration Pending</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => {
                    setSelectedAppId(app.id);
                    setReviewFeedback(null);
                  }}
                  className={`w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between gap-3 ${
                    selectedApp?.id === app.id ? 'bg-blue-50/60' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F3A6E] font-mono-tabular">
                      {app.application_number}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {app.project_title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {app.organization_name} · {app.road_name} (Ward {app.ward_number})
                    </p>
                  </div>
                  <ApplicationStatusLabel
                    status={app.status}
                    overdue={isApplicationOverdue(app)}
                  />
                </button>
              ))}
              {filteredApps.length === 0 && (
                <p className="p-6 text-center text-xs text-slate-500">
                  No tickets match this status filter.
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            {!selectedApp ? (
              <p className="text-sm text-slate-500">Select a ticket on the left to review.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-mono-tabular font-bold text-[#0F3A6E]">
                      {selectedApp.application_number}
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {selectedApp.project_title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {selectedApp.applicant_name} · {selectedApp.organization_name} ·{' '}
                      {selectedApp.contact_phone}
                    </p>
                  </div>
                  <ApplicationStatusLabel
                    status={selectedApp.status}
                    overdue={isApplicationOverdue(selectedApp)}
                  />
                </div>

                <p className="text-sm text-slate-700">{selectedApp.project_description}</p>

                <dl className="grid grid-cols-2 gap-3 text-xs rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <div>
                    <dt className="text-slate-500">Road &amp; Landmark</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedApp.road_name}, Ward {selectedApp.ward_number} ({selectedApp.nearby_landmark})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Excavation Dimensions</dt>
                    <dd className="font-mono-tabular font-semibold text-slate-900">
                      {selectedApp.length_m}m × {selectedApp.width_m}m × {selectedApp.depth_m}m
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Proposed Schedule</dt>
                    <dd className="font-mono-tabular font-semibold text-slate-900">
                      {selectedApp.proposed_start_date} → {selectedApp.proposed_end_date}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Site Coordinates</dt>
                    <dd className="font-mono-tabular font-semibold text-slate-900">
                      {selectedApp.latitude.toFixed(5)}, {selectedApp.longitude.toFixed(5)}
                    </dd>
                  </div>
                </dl>

                {/* Attached Documents */}
                <div>
                  <p className="text-xs font-semibold text-slate-700">Attached Documents &amp; Photos</p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {documents
                      .filter((d) => d.application_id === selectedApp.id)
                      .map((doc) => (
                        <div key={doc.id} className="rounded-lg border border-slate-200 p-2 text-xs">
                          <img
                            src={doc.public_url}
                            alt={doc.file_name}
                            referrerPolicy="no-referrer"
                            className="h-16 w-24 rounded object-cover"
                          />
                          <p className="mt-1 font-medium text-slate-800">{doc.file_name}</p>
                        </div>
                      ))}
                    {documents.filter((d) => d.application_id === selectedApp.id).length === 0 && (
                      <p className="text-xs text-slate-500">No attachments uploaded.</p>
                    )}
                  </div>
                </div>

                {/* Progress & GPS updates for active apps */}
                {workProgress.some((p) => p.application_id === selectedApp.id) && (
                  <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-800">Field Progress Updates</p>
                    {workProgress
                      .filter((p) => p.application_id === selectedApp.id)
                      .map((p) => (
                        <p key={p.id} className="text-xs text-slate-700">
                          <strong>{p.completion_percent}%:</strong> {p.summary}
                        </p>
                      ))}
                  </div>
                )}

                {reviewFeedback && (
                  <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-900">
                    {reviewFeedback}
                  </div>
                )}

                {/* Officer Review & Approval Controls */}
                {['SUBMITTED', 'UNDER_REVIEW', 'CORRECTION_REQUIRED'].includes(selectedApp.status) && (
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Officer Decision &amp; Work Terms
                    </h4>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="rev-start" className="block text-xs font-semibold text-slate-700">
                          Approved Start Date
                        </label>
                        <input
                          id="rev-start"
                          type="date"
                          value={approvedStart}
                          onChange={(e) => setApprovedStart(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label htmlFor="rev-deadline" className="block text-xs font-semibold text-slate-700">
                          Completion Deadline
                        </label>
                        <input
                          id="rev-deadline"
                          type="date"
                          value={deadline}
                          onChange={(e) => setDeadline(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label htmlFor="rev-min" className="block text-xs font-semibold text-slate-700">
                          Min Duration (days)
                        </label>
                        <input
                          id="rev-min"
                          type="number"
                          min="1"
                          value={minDuration}
                          onChange={(e) => setMinDuration(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label htmlFor="rev-max" className="block text-xs font-semibold text-slate-700">
                          Max Duration (days)
                        </label>
                        <input
                          id="rev-max"
                          type="number"
                          min="1"
                          value={maxDuration}
                          onChange={(e) => setMaxDuration(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono-tabular"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="rev-cond" className="block text-xs font-semibold text-slate-700">
                        Basic Work Conditions
                      </label>
                      <textarea
                        id="rev-cond"
                        rows={2}
                        value={conditions}
                        onChange={(e) => setConditions(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label htmlFor="rev-rem" className="block text-xs font-semibold text-slate-700">
                        Review Remarks (required for Rejection / Correction)
                      </label>
                      <input
                        id="rev-rem"
                        type="text"
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Add remarks or correction instructions..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleReviewAction('APPROVED')}
                        className="rounded-lg bg-[#0EA58B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B8E77]"
                      >
                        Approve Permit
                      </button>
                      {selectedApp.status === 'SUBMITTED' && (
                        <button
                          type="button"
                          onClick={() => handleReviewAction('UNDER_REVIEW')}
                          className="rounded-lg bg-[#0F3A6E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B2D57]"
                        >
                          Mark Under Review
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleReviewAction('CORRECTION_REQUIRED')}
                        className="rounded-lg border border-amber-600 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                      >
                        Request Correction
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewAction('REJECTED')}
                        className="rounded-lg border border-red-600 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'map' && (
        <div className="space-y-6">
          <BallariMap
            mode="monitor"
            applications={deptApps}
            departments={departments}
            hideDeptFilter
            heightClass="h-[460px]"
          />

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Recent GPS Location Updates ({myDept?.name})
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Ticket</th>
                    <th className="px-3 py-2 font-semibold">Coordinates</th>
                    <th className="px-3 py-2 font-semibold">Source</th>
                    <th className="px-3 py-2 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {locationUpdates
                    .filter((l) => deptApps.some((a) => a.id === l.application_id))
                    .slice(0, 10)
                    .map((loc) => {
                      const app = deptApps.find((a) => a.id === loc.application_id);
                      return (
                        <tr key={loc.id}>
                          <td className="px-3 py-2 font-mono-tabular font-semibold text-[#0F3A6E]">
                            {app?.application_number}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular">
                            {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                          </td>
                          <td className="px-3 py-2">
                            {loc.is_simulated ? 'SIMULATED (DEMO DATA)' : 'Browser GPS'}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular text-slate-500">
                            {new Date(loc.recorded_at).toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'complaints' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Departmental Public Complaints
          </h2>
          {complaintFeedback && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              {complaintFeedback}
            </div>
          )}

          <div className="space-y-4">
            {deptComplaints.map((cmp) => (
              <div key={cmp.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono-tabular font-bold text-[#0F3A6E]">
                      {cmp.complaint_number}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900">{cmp.category}</h3>
                    <p className="text-xs text-slate-500">
                      {cmp.road_name}, Ward {cmp.ward_number} · Landmark: {cmp.landmark}
                    </p>
                  </div>
                  <ComplaintStatusLabel status={cmp.status} />
                </div>

                <p className="text-xs text-slate-700">{cmp.description}</p>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <select
                    aria-label={`Update status for ${cmp.complaint_number}`}
                    value={cmp.status}
                    onChange={async (e) => {
                      const next = e.target.value as ComplaintStatus;
                      await updateComplaintStatus(
                        cmp.id,
                        next,
                        complaintRemarks[cmp.id] || `Updated to ${next}.`,
                      );
                      setComplaintFeedback(`Updated ${cmp.complaint_number} to ${next}.`);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="SUBMITTED">Submitted</option>
                    <option value="ASSIGNED">Assigned</option>
                    <option value="UNDER_INVESTIGATION">Under Investigation</option>
                    <option value="ACTION_IN_PROGRESS">Action In Progress</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                  <input
                    type="text"
                    value={complaintRemarks[cmp.id] ?? ''}
                    onChange={(e) =>
                      setComplaintRemarks((prev) => ({ ...prev, [cmp.id]: e.target.value }))
                    }
                    placeholder="Officer action note..."
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'restoration' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Road Restoration Verification &amp; Permit Closure
          </h2>
          {restorationFeedback && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <span>{restorationFeedback}</span>
            </div>
          )}

          {deptRestorations.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No restoration submissions in this department yet.
            </p>
          ) : (
            <div className="space-y-4">
              {deptRestorations.map((proof) => {
                const app = deptApps.find((a) => a.id === proof.application_id);
                return (
                  <div
                    key={proof.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-4"
                  >
                    <img
                      src={proof.photo_url}
                      alt="Submitted road restoration"
                      referrerPolicy="no-referrer"
                      className="h-32 w-44 rounded-lg object-cover bg-slate-100 shrink-0"
                    />
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-mono-tabular font-bold text-[#0F3A6E]">
                            {app?.application_number} · {app?.road_name}
                          </p>
                          <h3 className="text-sm font-bold text-slate-900">{app?.project_title}</h3>
                        </div>
                        <RestorationStatusLabel status={proof.verification_status} />
                      </div>
                      <p className="text-xs text-slate-700">{proof.completion_description}</p>
                      <p className="text-[11px] font-mono-tabular text-slate-500">
                        GPS: {proof.latitude.toFixed(5)}, {proof.longitude.toFixed(5)} · Submitted:{' '}
                        {new Date(proof.submitted_at).toLocaleString()}
                      </p>

                      {proof.verification_status === 'PENDING' && (
                        <div className="pt-2 space-y-2">
                          <input
                            type="text"
                            value={restorationRemarks[proof.id] ?? ''}
                            onChange={(e) =>
                              setRestorationRemarks((prev) => ({
                                ...prev,
                                [proof.id]: e.target.value,
                              }))
                            }
                            placeholder="Inspection remarks..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await verifyRestorationProof(
                                  proof.id,
                                  'APPROVED',
                                  restorationRemarks[proof.id] ||
                                    'Compaction and asphalt surface verified.',
                                );
                                if (res.ok) {
                                  setRestorationFeedback(
                                    `Restoration approved and permit ${app?.application_number} CLOSED.`,
                                  );
                                }
                              }}
                              className="rounded-lg bg-[#0EA58B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B8E77]"
                            >
                              Approve Restoration &amp; Close Permit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await verifyRestorationProof(
                                  proof.id,
                                  'ADDITIONAL_PROOF_REQUIRED',
                                  restorationRemarks[proof.id] ||
                                    'Please upload closer compaction & edge-sealing photos.',
                                );
                                setRestorationFeedback('Requested additional restoration proof.');
                              }}
                              className="rounded-lg border border-amber-600 px-3 py-1.5 text-xs font-semibold text-amber-800"
                            >
                              Request Additional Proof
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await verifyRestorationProof(
                                  proof.id,
                                  'REJECTED',
                                  restorationRemarks[proof.id] ||
                                    'Surface leveling unsatisfactory; re-laying required.',
                                );
                                setRestorationFeedback('Restoration rejected.');
                              }}
                              className="rounded-lg border border-red-600 px-3 py-1.5 text-xs font-semibold text-red-700"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'oversight' && isDeptHead && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              Departmental Officers ({myDept?.name})
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Supervise field engineers assigned to permits and citizen grievances in your wing.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Officer Name</th>
                    <th className="px-3 py-2.5 font-semibold">Email</th>
                    <th className="px-3 py-2.5 font-semibold">Assigned Permits</th>
                    <th className="px-3 py-2.5 font-semibold">Assigned Complaints</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deptOfficers.map((off) => (
                    <tr key={off.id}>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{off.full_name}</td>
                      <td className="px-3 py-2.5 text-slate-600">{off.email}</td>
                      <td className="px-3 py-2.5 font-mono-tabular">
                        {deptApps.filter((a) => a.assigned_officer_id === off.id).length}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular">
                        {deptComplaints.filter((c) => c.assigned_officer_id === off.id).length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
