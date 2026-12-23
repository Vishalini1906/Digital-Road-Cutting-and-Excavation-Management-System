import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  Navigation,
  Pause,
  Play,
  Square,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import type { ExcavationApplication } from '../types/domain';
import {
  BALLARI_CENTER,
  WORK_TYPES,
  getApplicationMarkerColor,
  mapWorkTypeToDepartmentCode,
  validateApplicationInput,
} from '../utils/workflow';
import { BallariMap } from './BallariMap';
import { PortalShell, type SidebarNavItem } from './PortalShell';
import { ApplicationStatusLabel, ComplaintStatusLabel, RestorationStatusLabel } from './StatusText';

export function ApplicantPortal({ onBackToLanding }: { onBackToLanding: () => void }) {
  const {
    currentUser,
    departments,
    applications,
    documents,
    workSessions,
    locationUpdates,
    workProgress,
    restorationProofs,
    complaints,
    notifications,
    isDemoMode,
    submitApplication,
    resubmitCorrectedApplication,
    controlWorkSession,
    recordLocationPing,
    submitWorkProgress,
    submitRestorationProof,
  } = usePortal();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedAppId, setSelectedAppId] = useState<string>('');

  // New Application Form State
  const [applicantName, setApplicantName] = useState(currentUser?.full_name ?? '');
  const [organizationName, setOrganizationName] = useState(currentUser?.organization_name ?? '');
  const [contactPhone, setContactPhone] = useState(currentUser?.phone ?? '');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [workType, setWorkType] = useState<string>(WORK_TYPES[0]);
  const [departmentId, setDepartmentId] = useState<string>(departments[0]?.id ?? 'dept-road');
  const [roadName, setRoadName] = useState('');
  const [wardNumber, setWardNumber] = useState('');
  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [lengthM, setLengthM] = useState('25');
  const [widthM, setWidthM] = useState('1.2');
  const [depthM, setDepthM] = useState('1.5');
  const [proposedStart, setProposedStart] = useState('2026-12-20');
  const [proposedEnd, setProposedEnd] = useState('2026-12-28');
  const [latitude, setLatitude] = useState<number>(BALLARI_CENTER.latitude);
  const [longitude, setLongitude] = useState<number>(BALLARI_CENTER.longitude);
  const [supportingDoc, setSupportingDoc] = useState<File | null>(null);
  const [sitePhoto, setSitePhoto] = useState<File | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submittingApp, setSubmittingApp] = useState(false);

  // Correction Resubmission State
  const [correctionDesc, setCorrectionDesc] = useState('');

  // GPS & Progress State
  const watchIdRef = useRef<number | null>(null);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState('50');
  const [progressSummary, setProgressSummary] = useState('');
  const [progressPhoto, setProgressPhoto] = useState<File | null>(null);
  const [progressFeedback, setProgressFeedback] = useState<string | null>(null);

  // Restoration State
  const [restorationDesc, setRestorationDesc] = useState('');
  const [restorationPhoto, setRestorationPhoto] = useState<File | null>(null);
  const [restorationLat, setRestorationLat] = useState<number>(BALLARI_CENTER.latitude);
  const [restorationLng, setRestorationLng] = useState<number>(BALLARI_CENTER.longitude);
  const [restorationFeedback, setRestorationFeedback] = useState<string | null>(null);

  // Complaint Search State
  const [complaintSearch, setComplaintSearch] = useState('');

  const myApps = useMemo(() => {
    if (!currentUser) return [];
    return applications.filter((a) => a.applicant_id === currentUser.id);
  }, [applications, currentUser]);

  const activeWorkApps = useMemo(
    () =>
      myApps.filter((a) =>
        ['APPROVED', 'WORK_IN_PROGRESS', 'PAUSED', 'RESTORATION_PENDING'].includes(a.status),
      ),
    [myApps],
  );

  const selectedApp: ExcavationApplication | null =
    myApps.find((a) => a.id === selectedAppId) ?? myApps[0] ?? null;

  const selectedWorkApp: ExcavationApplication | null =
    activeWorkApps.find((a) => a.id === selectedAppId) ?? activeWorkApps[0] ?? null;

  useEffect(() => {
    if (departments.length > 0 && !departments.some((d) => d.id === departmentId)) {
      setDepartmentId(departments[0].id);
    }
  }, [departments, departmentId]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const stats = useMemo(() => {
    const total = myApps.length;
    const pending = myApps.filter((a) =>
      ['SUBMITTED', 'UNDER_REVIEW', 'CORRECTION_REQUIRED'].includes(a.status),
    ).length;
    const approved = myApps.filter((a) => a.status === 'APPROVED').length;
    const active = myApps.filter((a) =>
      ['WORK_IN_PROGRESS', 'PAUSED', 'RESTORATION_PENDING'].includes(a.status),
    ).length;
    const completed = myApps.filter((a) => a.status === 'CLOSED').length;
    return { total, pending, approved, active, completed };
  }, [myApps]);

  const myNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => n.recipient_id === currentUser.id).slice(0, 5);
  }, [notifications, currentUser]);

  const getDeptName = (deptId: string) =>
    departments.find((d) => d.id === deptId)?.name ?? 'Department';

  const handleWorkTypeChange = (nextType: string) => {
    setWorkType(nextType);
    const code = mapWorkTypeToDepartmentCode(nextType);
    const matched = departments.find((d) => d.code === code);
    if (matched) setDepartmentId(matched.id);
  };

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors([]);
    setSubmitSuccess(null);

    const payload = {
      applicant_name: applicantName,
      organization_name: organizationName,
      contact_phone: contactPhone,
      project_title: projectTitle,
      project_description: projectDescription,
      work_type: workType,
      department_id: departmentId,
      road_name: roadName,
      ward_number: wardNumber,
      nearby_landmark: nearbyLandmark,
      length_m: Number(lengthM),
      width_m: Number(widthM),
      depth_m: Number(depthM),
      proposed_start_date: proposedStart,
      proposed_end_date: proposedEnd,
      latitude,
      longitude,
    };

    const errs = validateApplicationInput(payload);
    if (errs.length > 0) {
      setFormErrors(errs);
      return;
    }

    setSubmittingApp(true);
    const res = await submitApplication({
      ...payload,
      supportingDocFile: supportingDoc,
      sitePhotoFile: sitePhoto,
    });
    setSubmittingApp(false);

    if (!res.ok || !res.application) {
      setFormErrors([res.error ?? 'Failed to submit ticket.']);
      return;
    }

    setSubmitSuccess(
      `Ticket ${res.application.application_number} submitted and routed to ${getDeptName(
        res.application.department_id,
      )}.`,
    );
    setSelectedAppId(res.application.id);
    setProjectTitle('');
    setProjectDescription('');
    setRoadName('');
    setWardNumber('');
    setNearbyLandmark('');
    setSupportingDoc(null);
    setSitePhoto(null);
  };

  const startLiveBrowserTracking = (app: ExcavationApplication) => {
    setGpsStatusMsg(null);
    if (!navigator.geolocation) {
      setGpsStatusMsg(
        'Browser Geolocation API is unavailable. Use Demo GPS Ping only for simulated testing.',
      );
      controlWorkSession(app.id, 'START');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy_m: Math.round(pos.coords.accuracy),
          is_simulated: false,
        };
        await controlWorkSession(app.id, 'START', coords);
        setGpsStatusMsg(
          `Browser GPS tracking active (${coords.latitude}, ${coords.longitude} ±${coords.accuracy_m}m). Tracking runs while this browser tab stays open.`,
        );

        watchIdRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            recordLocationPing(app.id, {
              latitude: Number(watchPos.coords.latitude.toFixed(6)),
              longitude: Number(watchPos.coords.longitude.toFixed(6)),
              accuracy_m: Math.round(watchPos.coords.accuracy),
              is_simulated: false,
            });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 15000 },
        );
      },
      async (err) => {
        await controlWorkSession(app.id, 'START');
        setGpsStatusMsg(
          `Work started, but device GPS permission was not granted (${err.message}). Location updates will remain at site coordinates until permission is enabled.`,
        );
      },
      { enableHighAccuracy: true, timeout: 7000 },
    );
  };

  const handleWorkControl = async (
    app: ExcavationApplication,
    action: 'START' | 'PAUSE' | 'RESUME' | 'STOP',
  ) => {
    if (action === 'START') {
      startLiveBrowserTracking(app);
      return;
    }

    if ((action === 'PAUSE' || action === 'STOP') && watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    await controlWorkSession(app.id, action);
    setGpsStatusMsg(
      action === 'PAUSE'
        ? 'Work session paused. Last known GPS location and timestamp are preserved.'
        : action === 'STOP'
          ? 'GPS tracking stopped. Ticket moved to Restoration Pending. Note: background tracking stops when browser closes.'
          : 'Work session resumed.',
    );
  };

  const handleSimulatedGpsPing = async (app: ExcavationApplication) => {
    const baseLat = app.last_known_latitude ?? app.latitude;
    const baseLng = app.last_known_longitude ?? app.longitude;
    const jitterLat = Number((baseLat + (Math.random() - 0.5) * 0.0006).toFixed(6));
    const jitterLng = Number((baseLng + (Math.random() - 0.5) * 0.0006).toFixed(6));
    await recordLocationPing(app.id, {
      latitude: jitterLat,
      longitude: jitterLng,
      accuracy_m: 7.5,
      is_simulated: true,
    });
    setGpsStatusMsg(
      `SIMULATED GPS PING (DEMO DATA): ${jitterLat}, ${jitterLng} recorded at ${new Date().toLocaleTimeString()}`,
    );
  };

  const handleProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkApp || !progressSummary.trim()) return;
    const res = await submitWorkProgress({
      application_id: selectedWorkApp.id,
      completion_percent: Number(progressPercent),
      summary: progressSummary,
      photoFile: progressPhoto,
    });
    if (res.ok) {
      setProgressFeedback('Progress update logged and visible to municipal officers.');
      setProgressSummary('');
      setProgressPhoto(null);
    } else {
      setProgressFeedback(res.error ?? 'Failed to save progress.');
    }
  };

  const handleRestorationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkApp || !restorationDesc.trim()) return;
    const res = await submitRestorationProof({
      application_id: selectedWorkApp.id,
      completion_description: restorationDesc,
      latitude: restorationLat,
      longitude: restorationLng,
      photoFile: restorationPhoto,
    });
    if (res.ok) {
      setRestorationFeedback(
        `Restoration proof submitted for ${selectedWorkApp.application_number}. Awaiting officer verification before closure.`,
      );
      setRestorationDesc('');
      setRestorationPhoto(null);
    } else {
      setRestorationFeedback(res.error ?? 'Failed to upload restoration proof.');
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'apply', label: 'Apply for Permit', icon: FilePlus2 },
    { id: 'applications', label: 'My Tickets', icon: ClipboardList, badge: myApps.length },
    { id: 'gps', label: 'GPS Work Tracking', icon: Navigation },
    { id: 'restoration', label: 'Road Restoration', icon: Camera },
    { id: 'complaints', label: 'Public Complaints', icon: MessageSquareWarning },
  ];

  return (
    <PortalShell
      portalTitle="Applicant Portal"
      portalSubtitle="Contractor & Utility Permits"
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBackToLanding={onBackToLanding}
    >
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[
              { label: 'Total Tickets', value: stats.total },
              { label: 'Pending Review', value: stats.pending },
              { label: 'Approved Permits', value: stats.approved },
              { label: 'Active Work', value: stats.active },
              { label: 'Closed / Completed', value: stats.completed },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Recent Tickets
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('apply')}
                  className="rounded-lg bg-[#0EA58B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B8E77]"
                >
                  + New Ticket
                </button>
              </div>

              {myApps.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No excavation tickets yet. Click &ldquo;+ New Ticket&rdquo; to submit one.
                </div>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {myApps.slice(0, 5).map((app) => (
                    <div key={app.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0F3A6E] font-mono-tabular">
                          {app.application_number}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {app.project_title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {app.road_name} · Ward {app.ward_number} · {getDeptName(app.department_id)}
                        </p>
                      </div>
                      <ApplicationStatusLabel
                        status={app.status}
                        overdue={getApplicationMarkerColor(app) === 'red'}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                Recent Notifications
              </h2>
              {myNotifications.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No recent alerts.</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {myNotifications.map((n) => (
                    <div key={n.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'apply' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleCreateApplication}
            className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Excavation Permission Ticket Form
            </h2>

            {formErrors.length > 0 && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
                {formErrors.map((err) => (
                  <p key={err}>{err}</p>
                ))}
              </div>
            )}

            {submitSuccess && (
              <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="app-name" className="block text-xs font-semibold text-slate-700">
                  Applicant Name *
                </label>
                <input
                  id="app-name"
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="app-phone" className="block text-xs font-semibold text-slate-700">
                  Contact Phone *
                </label>
                <input
                  id="app-phone"
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="app-org" className="block text-xs font-semibold text-slate-700">
                Organization / Contractor Name *
              </label>
              <input
                id="app-org"
                type="text"
                required
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="app-title" className="block text-xs font-semibold text-slate-700">
                Project Title *
              </label>
              <input
                id="app-title"
                type="text"
                required
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g., Station Road OFC Cable Ducting"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="app-desc" className="block text-xs font-semibold text-slate-700">
                Project Description *
              </label>
              <textarea
                id="app-desc"
                rows={2}
                required
                value={projectDescription}
                onChange={(e) => setProjectDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="app-worktype" className="block text-xs font-semibold text-slate-700">
                  Work Type *
                </label>
                <select
                  id="app-worktype"
                  value={workType}
                  onChange={(e) => handleWorkTypeChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {WORK_TYPES.map((wt) => (
                    <option key={wt} value={wt}>
                      {wt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="app-dept" className="block text-xs font-semibold text-slate-700">
                  Assigned Department *
                </label>
                <select
                  id="app-dept"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="app-road" className="block text-xs font-semibold text-slate-700">
                  Road Name *
                </label>
                <input
                  id="app-road"
                  type="text"
                  required
                  value={roadName}
                  onChange={(e) => setRoadName(e.target.value)}
                  placeholder="e.g., Infantry Road"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="app-ward" className="block text-xs font-semibold text-slate-700">
                  Ward No *
                </label>
                <input
                  id="app-ward"
                  type="text"
                  required
                  value={wardNumber}
                  onChange={(e) => setWardNumber(e.target.value)}
                  placeholder="14"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="app-landmark" className="block text-xs font-semibold text-slate-700">
                Nearby Landmark *
              </label>
              <input
                id="app-landmark"
                type="text"
                required
                value={nearbyLandmark}
                onChange={(e) => setNearbyLandmark(e.target.value)}
                placeholder="e.g., Royal Circle"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="app-length" className="block text-xs font-semibold text-slate-700">
                  Length (m) *
                </label>
                <input
                  id="app-length"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={lengthM}
                  onChange={(e) => setLengthM(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="app-width" className="block text-xs font-semibold text-slate-700">
                  Width (m) *
                </label>
                <input
                  id="app-width"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={widthM}
                  onChange={(e) => setWidthM(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="app-depth" className="block text-xs font-semibold text-slate-700">
                  Depth (m) *
                </label>
                <input
                  id="app-depth"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={depthM}
                  onChange={(e) => setDepthM(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="app-start" className="block text-xs font-semibold text-slate-700">
                  Proposed Start *
                </label>
                <input
                  id="app-start"
                  type="date"
                  required
                  value={proposedStart}
                  onChange={(e) => setProposedStart(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="app-end" className="block text-xs font-semibold text-slate-700">
                  Proposed End *
                </label>
                <input
                  id="app-end"
                  type="date"
                  required
                  value={proposedEnd}
                  onChange={(e) => setProposedEnd(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="app-doc" className="block text-xs font-semibold text-slate-700">
                  Supporting Document (PDF/Img)
                </label>
                <input
                  id="app-doc"
                  type="file"
                  onChange={(e) => setSupportingDoc(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>
              <div>
                <label htmlFor="app-photo" className="block text-xs font-semibold text-slate-700">
                  Site Photograph
                </label>
                <input
                  id="app-photo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setSitePhoto(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs flex items-center justify-between">
              <span className="text-slate-600">Pinned Map Coordinates:</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </span>
            </div>

            <button
              type="submit"
              disabled={submittingApp}
              className="w-full rounded-lg bg-[#0F3A6E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2D57] disabled:opacity-60"
            >
              {submittingApp ? 'Submitting Ticket...' : 'Submit Excavation Ticket'}
            </button>
          </form>

          <div className="lg:col-span-6">
            <BallariMap
              mode="select"
              selectedLat={latitude}
              selectedLng={longitude}
              onSelectLocation={(newLat, newLng, label) => {
                setLatitude(newLat);
                setLongitude(newLng);
                if (label && !roadName) setRoadName(label.split(' (')[0]);
              }}
              heightClass="h-[540px]"
            />
          </div>
        </div>
      )}

      {activeTab === 'applications' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ticket ID</th>
                  <th className="px-4 py-3 font-semibold">Project &amp; Road</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Dimensions</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myApps.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono-tabular font-semibold text-[#0F3A6E]">
                      {app.application_number}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{app.project_title}</p>
                      <p className="text-slate-500">
                        {app.road_name} · Ward {app.ward_number}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{getDeptName(app.department_id)}</td>
                    <td className="px-4 py-3 font-mono-tabular text-slate-700">
                      {app.length_m}m × {app.width_m}m × {app.depth_m}m
                    </td>
                    <td className="px-4 py-3">
                      <ApplicationStatusLabel
                        status={app.status}
                        overdue={getApplicationMarkerColor(app) === 'red'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedAppId(app.id)}
                        className="rounded border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedApp && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-mono-tabular font-bold text-[#0F3A6E]">
                    {selectedApp.application_number}
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {selectedApp.project_title}
                  </h3>
                </div>
                <ApplicationStatusLabel
                  status={selectedApp.status}
                  overdue={getApplicationMarkerColor(selectedApp) === 'red'}
                />
              </div>

              <p className="text-sm text-slate-700">{selectedApp.project_description}</p>

              {selectedApp.work_conditions && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950">
                  <strong>Approved Work Conditions:</strong> {selectedApp.work_conditions}{' '}
                  {selectedApp.completion_deadline && (
                    <span className="font-mono-tabular">
                      (Deadline: {selectedApp.completion_deadline})
                    </span>
                  )}
                </div>
              )}

              {selectedApp.review_remarks && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>Officer Remarks:</strong> {selectedApp.review_remarks}
                </div>
              )}

              {selectedApp.status === 'CORRECTION_REQUIRED' && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-900">
                    Resubmit Corrected Ticket Details
                  </p>
                  <textarea
                    rows={2}
                    value={correctionDesc}
                    onChange={(e) => setCorrectionDesc(e.target.value)}
                    placeholder="Provide updated scope / traffic diversion explanation..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!correctionDesc.trim()) return;
                      await resubmitCorrectedApplication(selectedApp.id, {
                        project_description: `${selectedApp.project_description} [Correction Note: ${correctionDesc}]`,
                      });
                      setCorrectionDesc('');
                    }}
                    className="rounded-lg bg-[#0F3A6E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2D57]"
                  >
                    Resubmit for Review
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-slate-700">Uploaded Documents</p>
                  <div className="mt-2 space-y-2">
                    {documents
                      .filter((d) => d.application_id === selectedApp.id)
                      .map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 text-xs"
                        >
                          <img
                            src={doc.public_url}
                            alt={doc.file_name}
                            referrerPolicy="no-referrer"
                            className="h-12 w-16 rounded object-cover bg-slate-100"
                          />
                          <div>
                            <p className="font-semibold text-slate-900">{doc.file_name}</p>
                            <p className="text-slate-500">{doc.file_type.replace('_', ' ')}</p>
                          </div>
                        </div>
                      ))}
                    {documents.filter((d) => d.application_id === selectedApp.id).length === 0 && (
                      <p className="text-xs text-slate-500">No files attached.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'gps' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Live Browser GPS Work Tracking &amp; Progress
                </h2>
                <p className="text-xs text-slate-600">
                  Tracking uses the Browser Geolocation API while your session is active. Location
                  updates pause or stop when you close the browser.
                </p>
              </div>

              <select
                aria-label="Select permit for GPS tracking"
                value={selectedWorkApp?.id ?? ''}
                onChange={(e) => setSelectedAppId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
              >
                {activeWorkApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.application_number} · {a.project_title} ({a.status})
                  </option>
                ))}
              </select>
            </div>

            {!selectedWorkApp || activeWorkApps.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">
                No approved or active permits available for GPS tracking yet.
              </p>
            ) : (
              <>
                {gpsStatusMsg && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
                    {gpsStatusMsg}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {selectedWorkApp.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => handleWorkControl(selectedWorkApp, 'START')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0EA58B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B8E77]"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Start GPS Tracking</span>
                    </button>
                  )}

                  {selectedWorkApp.status === 'WORK_IN_PROGRESS' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleWorkControl(selectedWorkApp, 'PAUSE')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pause Tracking</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWorkControl(selectedWorkApp, 'STOP')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stop &amp; Proceed to Restoration</span>
                      </button>
                      {isDemoMode && (
                        <button
                          type="button"
                          onClick={() => handleSimulatedGpsPing(selectedWorkApp)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Simulate Demo GPS Ping (DEMO DATA)</span>
                        </button>
                      )}
                    </>
                  )}

                  {selectedWorkApp.status === 'PAUSED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleWorkControl(selectedWorkApp, 'RESUME')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0EA58B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B8E77]"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Resume Tracking</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWorkControl(selectedWorkApp, 'STOP')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stop Tracking</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
                  <div>
                    <p className="text-slate-500">Current Work Status</p>
                    <div className="mt-1">
                      <ApplicationStatusLabel
                        status={selectedWorkApp.status}
                        overdue={getApplicationMarkerColor(selectedWorkApp) === 'red'}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-slate-500">Last Known GPS Location</p>
                    <p className="mt-1 font-mono-tabular font-semibold text-slate-900">
                      {selectedWorkApp.last_known_latitude
                        ? `${selectedWorkApp.last_known_latitude.toFixed(5)}, ${selectedWorkApp.last_known_longitude?.toFixed(5)}`
                        : `${selectedWorkApp.latitude.toFixed(5)}, ${selectedWorkApp.longitude.toFixed(5)} (Site Pin)`}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Last Update Timestamp</p>
                    <p className="mt-1 font-mono-tabular text-slate-800">
                      {selectedWorkApp.last_location_at
                        ? new Date(selectedWorkApp.last_location_at).toLocaleString()
                        : 'Not pinged yet'}
                    </p>
                  </div>
                </div>

                {/* Progress Update Form + Location Log */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 pt-2">
                  <form
                    onSubmit={handleProgressSubmit}
                    className="lg:col-span-6 rounded-lg border border-slate-200 p-4 space-y-3"
                  >
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Submit Work Progress Update
                    </h3>
                    {progressFeedback && (
                      <p className="text-xs font-medium text-emerald-700">{progressFeedback}</p>
                    )}
                    <div>
                      <label htmlFor="prog-pct" className="block text-xs font-semibold text-slate-700">
                        Completion Percentage: {progressPercent}%
                      </label>
                      <input
                        id="prog-pct"
                        type="range"
                        min="0"
                        max="100"
                        value={progressPercent}
                        onChange={(e) => setProgressPercent(e.target.value)}
                        className="mt-1 w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="prog-summary" className="block text-xs font-semibold text-slate-700">
                        Progress Summary *
                      </label>
                      <textarea
                        id="prog-summary"
                        rows={2}
                        required
                        value={progressSummary}
                        onChange={(e) => setProgressSummary(e.target.value)}
                        placeholder="Describe trenching, pipe laying, or backfilling progress..."
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="prog-photo" className="block text-xs font-semibold text-slate-700">
                        Site Progress Photo (Optional)
                      </label>
                      <input
                        id="prog-photo"
                        type="file"
                        accept="image/*"
                        onChange={(e) => setProgressPhoto(e.target.files?.[0] ?? null)}
                        className="mt-1 block w-full text-xs text-slate-600"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0F3A6E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2D57]"
                    >
                      Save Progress Update
                    </button>
                  </form>

                  <div className="lg:col-span-6 rounded-lg border border-slate-200 p-4 space-y-3">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      GPS Coordinate Log &amp; Progress History
                    </h3>
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                      {locationUpdates
                        .filter((l) => l.application_id === selectedWorkApp.id)
                        .map((loc) => (
                          <div key={loc.id} className="py-2 flex items-center justify-between gap-2">
                            <span className="font-mono-tabular text-slate-800">
                              {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                              {loc.is_simulated ? ' (DEMO SIMULATED)' : ''}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono-tabular">
                              {new Date(loc.recorded_at).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      {workProgress
                        .filter((p) => p.application_id === selectedWorkApp.id)
                        .map((wp) => (
                          <div key={wp.id} className="py-2">
                            <p className="font-semibold text-slate-900">
                              {wp.completion_percent}% Complete — {wp.summary}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono-tabular">
                              {new Date(wp.created_at).toLocaleString()}
                            </p>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'restoration' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleRestorationSubmit}
            className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Submit Road Restoration Photographs
            </h2>
            <p className="text-xs text-slate-600">
              Permits cannot be closed until an officer verifies and approves your restored road
              surface.
            </p>

            {restorationFeedback && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                {restorationFeedback}
              </div>
            )}

            <div>
              <label htmlFor="rest-app" className="block text-xs font-semibold text-slate-700">
                Select Ticket *
              </label>
              <select
                id="rest-app"
                value={selectedWorkApp?.id ?? ''}
                onChange={(e) => setSelectedAppId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {activeWorkApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.application_number} · {a.road_name} ({a.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rest-desc" className="block text-xs font-semibold text-slate-700">
                Completion &amp; Surface Compaction Description *
              </label>
              <textarea
                id="rest-desc"
                rows={3}
                required
                value={restorationDesc}
                onChange={(e) => setRestorationDesc(e.target.value)}
                placeholder="Describe asphalt/concrete restoration, sub-base compaction, and road markings..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rest-lat" className="block text-xs font-semibold text-slate-700">
                  GPS Latitude *
                </label>
                <input
                  id="rest-lat"
                  type="number"
                  step="0.00001"
                  value={restorationLat}
                  onChange={(e) => setRestorationLat(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="rest-lng" className="block text-xs font-semibold text-slate-700">
                  GPS Longitude *
                </label>
                <input
                  id="rest-lng"
                  type="number"
                  step="0.00001"
                  value={restorationLng}
                  onChange={(e) => setRestorationLng(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rest-photo" className="block text-xs font-semibold text-slate-700">
                Restoration Photograph *
              </label>
              <input
                id="rest-photo"
                type="file"
                accept="image/*"
                onChange={(e) => setRestorationPhoto(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-600"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedWorkApp}
              className="w-full rounded-lg bg-[#0EA58B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B8E77] disabled:opacity-50"
            >
              Upload Restoration Proof
            </button>
          </form>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              Submitted Restoration Proofs
            </h3>
            <div className="space-y-4">
              {restorationProofs
                .filter((rp) => myApps.some((a) => a.id === rp.application_id))
                .map((rp) => {
                  const app = myApps.find((a) => a.id === rp.application_id);
                  return (
                    <div
                      key={rp.id}
                      className="rounded-lg border border-slate-200 p-4 flex flex-col sm:flex-row gap-4"
                    >
                      <img
                        src={rp.photo_url}
                        alt="Restoration proof"
                        referrerPolicy="no-referrer"
                        className="h-24 w-32 rounded-lg object-cover bg-slate-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F3A6E] font-mono-tabular">
                            {app?.application_number}
                          </span>
                          <RestorationStatusLabel status={rp.verification_status} />
                        </div>
                        <p className="text-xs text-slate-700">{rp.completion_description}</p>
                        {rp.verification_remarks && (
                          <p className="text-xs text-slate-500">
                            Officer Note: {rp.verification_remarks}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'complaints' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Track Public Complaints
              </h2>
              <p className="text-xs text-slate-500">
                Monitor citizen complaints across Ballari roads and active work corridors.
              </p>
            </div>
            <input
              type="text"
              value={complaintSearch}
              onChange={(e) => setComplaintSearch(e.target.value)}
              placeholder="Filter by CMP ID or road..."
              aria-label="Filter complaints"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs w-64"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Complaint ID</th>
                  <th className="px-3 py-2.5 font-semibold">Category &amp; Road</th>
                  <th className="px-3 py-2.5 font-semibold">Department</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints
                  .filter(
                    (c) =>
                      !complaintSearch.trim() ||
                      c.complaint_number.toLowerCase().includes(complaintSearch.toLowerCase()) ||
                      c.road_name.toLowerCase().includes(complaintSearch.toLowerCase()),
                  )
                  .map((c) => (
                    <tr key={c.id}>
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold text-[#0F3A6E]">
                        {c.complaint_number}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{c.category}</p>
                        <p className="text-slate-500">
                          {c.road_name} (Ward {c.ward_number})
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{getDeptName(c.department_id)}</td>
                      <td className="px-3 py-2.5">
                        <ComplaintStatusLabel status={c.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
