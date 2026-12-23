import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  FileSearch,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  BALLARI_CREST_IMAGE,
  BALLARI_HERO_IMAGE,
} from '../data/demoData';
import type {
  Complaint,
  ComplaintCategory,
  ComplaintUpdate,
  ExcavationApplication,
} from '../types/domain';
import {
  BALLARI_CENTER,
  COMPLAINT_CATEGORIES,
  getApplicationMarkerColor,
} from '../utils/workflow';
import { BallariMap } from './BallariMap';
import { ApplicationStatusLabel, ComplaintStatusLabel } from './StatusText';

interface LandingPageProps {
  onOpenAuth: (tab?: 'applicant' | 'official' | 'admin', mode?: 'login' | 'register') => void;
  onEnterPortal: () => void;
}

export function LandingPage({ onOpenAuth, onEnterPortal }: LandingPageProps) {
  const {
    currentUser,
    departments,
    applications,
    complaints,
    complaintUpdates,
    submitComplaint,
    isDemoMode,
    supabaseConfigured,
  } = usePortal();

  // Public Tracking State
  const [trackQuery, setTrackQuery] = useState('RC-2026-0001');
  const [trackMode, setTrackMode] = useState<'permit' | 'complaint'>('permit');
  const [trackedApp, setTrackedApp] = useState<ExcavationApplication | null>(
    () => applications.find((a) => a.application_number === 'RC-2026-0001') ?? null,
  );
  const [trackedComplaint, setTrackedComplaint] = useState<Complaint | null>(null);
  const [trackedComplaintHistory, setTrackedComplaintHistory] = useState<ComplaintUpdate[]>([]);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Public Citizen Complaint Form State
  const [category, setCategory] = useState<ComplaintCategory>('Water leakage');
  const [description, setDescription] = useState('');
  const [roadName, setRoadName] = useState('');
  const [wardNumber, setWardNumber] = useState('');
  const [landmark, setLandmark] = useState('');
  const [lat, setLat] = useState<number>(BALLARI_CENTER.latitude);
  const [lng, setLng] = useState<number>(BALLARI_CENTER.longitude);
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [complaintResult, setComplaintResult] = useState<Complaint | null>(null);
  const [complaintError, setComplaintError] = useState<string | null>(null);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  const handleTrackLookup = async (e?: React.FormEvent, overrideId?: string) => {
    if (e) e.preventDefault();
    const q = (overrideId ?? trackQuery).trim().toUpperCase();
    setTrackError(null);
    setTrackedApp(null);
    setTrackedComplaint(null);
    setTrackedComplaintHistory([]);

    if (!q) {
      setTrackError('Enter a Ticket ID (e.g. RC-2026-0001) or Complaint ID (e.g. CMP-2026-0001).');
      return;
    }

    if (q.startsWith('CMP-')) {
      setTrackMode('complaint');
      const localFound = complaints.find((c) => c.complaint_number.toUpperCase() === q);
      if (localFound) {
        setTrackedComplaint(localFound);
        return;
      }
      if (supabaseConfigured && !isDemoMode) {
        const resp = await fetch(`/api/public/track?q=${encodeURIComponent(q)}`);
        if (resp.ok) {
          const data = await resp.json();
          setTrackedComplaint(data.record as Complaint);
          setTrackedComplaintHistory(Array.isArray(data.history) ? (data.history as ComplaintUpdate[]) : []);
          return;
        }
        if (resp.status >= 500) {
          const errJson = await resp.json().catch(() => ({}));
          setTrackError(errJson.error ?? 'Database lookup error.');
          return;
        }
      }
      setTrackError(`No complaint record found for "${q}".`);
      return;
    }

    setTrackMode('permit');
    const localApp = applications.find((a) => a.application_number.toUpperCase() === q);
    if (localApp) {
      setTrackedApp(localApp);
      return;
    }
    if (supabaseConfigured && !isDemoMode) {
      const resp = await fetch(`/api/public/track?q=${encodeURIComponent(q)}`);
      if (resp.ok) {
        const data = await resp.json();
        setTrackedApp(data.record as ExcavationApplication);
        return;
      }
      if (resp.status >= 500) {
        const errJson = await resp.json().catch(() => ({}));
        setTrackError(errJson.error ?? 'Database lookup error.');
        return;
      }
    }
    setTrackError(`No excavation permit found for "${q}".`);
  };

  const handleSubmitCitizenComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setComplaintError(null);
    setComplaintResult(null);

    if (!description.trim() || !roadName.trim() || !wardNumber.trim() || !landmark.trim()) {
      setComplaintError('Please complete category, description, road name, ward number, and landmark.');
      return;
    }

    setSubmittingComplaint(true);
    const res = await submitComplaint({
      category,
      description,
      road_name: roadName,
      ward_number: wardNumber,
      landmark,
      latitude: lat,
      longitude: lng,
      reporter_name: reporterName,
      reporter_phone: reporterPhone,
      photoFile,
    });
    setSubmittingComplaint(false);

    if (!res.ok || !res.complaint) {
      setComplaintError(res.error ?? 'Could not submit complaint.');
      return;
    }

    setComplaintResult(res.complaint);
    setDescription('');
    setRoadName('');
    setWardNumber('');
    setLandmark('');
    setReporterName('');
    setReporterPhone('');
    setPhotoFile(null);
  };

  const getDeptName = (deptId: string) =>
    departments.find((d) => d.id === deptId)?.name ?? 'Municipal Department';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 clean zones (wordmark, 5 single-line nav links, 1 primary action) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6 lg:px-8">
          <a
            href="#home"
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-800"
          >
            <img
              src={BALLARI_CREST_IMAGE}
              alt="Ballari City Municipal Corporation Emblem"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-md object-contain bg-white"
            />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Ballari City Municipal Corporation
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#home" className="hover:text-[#0F3A6E] transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#services" className="hover:text-[#0F3A6E] transition-colors whitespace-nowrap shrink-0">
              Services
            </a>
            <a href="#track" className="hover:text-[#0F3A6E] transition-colors whitespace-nowrap shrink-0">
              Track Permit
            </a>
            <a href="#report-issue" className="hover:text-[#0F3A6E] transition-colors whitespace-nowrap shrink-0">
              Report Issue
            </a>
            <a href="#about" className="hover:text-[#0F3A6E] transition-colors whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={onEnterPortal}
                className="rounded-lg bg-[#0F3A6E] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0B2D57] transition-colors whitespace-nowrap shrink-0"
              >
                Open Portal
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('applicant', 'login')}
                className="rounded-lg bg-[#0F3A6E] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0B2D57] transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section inspired by reference theme & Ballari Fort skyline */}
      <section id="home" className="relative overflow-hidden bg-[#0D2E5C]">
        <div className="absolute inset-0">
          <img
            src={BALLARI_HERO_IMAGE}
            alt="Ballari City boulevard leading toward Ballari Fort"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(11, 40, 82, 0.96) 0%, rgba(15, 58, 110, 0.86) 46%, rgba(15, 58, 110, 0.28) 100%)',
            }}
          />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-teal-300 uppercase">
              Ballari City Municipal Corporation · Karnataka
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-white leading-[1.12]"
              style={{ fontSize: 'clamp(2.1rem, 4vw, 3.4rem)', textWrap: 'balance' }}
            >
              Digital Road Cutting &amp; Excavation Permission Management System
            </h1>
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-100 max-w-xl">
              A unified digital platform to apply, approve, monitor and manage road-cutting
              permissions, protect underground utilities and ensure proper road restoration in
              Ballari.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  currentUser ? onEnterPortal() : onOpenAuth('applicant', 'register')
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#0EA58B] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0B8E77] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Apply for Permission</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href="#report-issue"
                className="inline-flex items-center gap-2 rounded-lg border border-white/80 bg-[#0D2E5C]/50 px-5 py-3 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Report Damage</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Portal Entry Strip */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0 px-4 sm:px-6 lg:px-8">
          <div className="py-5 sm:pr-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Applicant Portal</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Contractors &amp; utility agencies: apply, track GPS work &amp; upload restoration.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('applicant', 'login')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Applicant Sign In
            </button>
          </div>

          <div className="py-5 sm:px-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Municipal Officials Portal</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Unified portal for Department Officers &amp; Department Heads.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('official', 'login')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Officials Sign In
            </button>
          </div>

          <div className="py-5 sm:pl-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Super Admin Portal</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Commissioner oversight, official account provisioning &amp; city map.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('admin', 'login')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Admin Sign In
            </button>
          </div>
        </div>
      </section>

      {/* Services & 5 Municipal Departments */}
      <section id="services" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#0F3A6E] uppercase tracking-wider">
              Departmental Jurisdiction
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Five Municipal Engineering Departments
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Every excavation permit and citizen complaint is routed automatically to the
              responsible municipal engineering wing for review and field monitoring.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('applicant', 'register')}
            className="text-sm font-semibold text-[#0F3A6E] hover:underline whitespace-nowrap shrink-0"
          >
            Register as Contractor →
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept, index) => (
            <div
              key={dept.id}
              className={`rounded-xl border border-slate-200 bg-white p-6 ${
                index === 0 ? 'md:col-span-2 lg:col-span-1' : ''
              }`}
            >
              <p className="text-xs font-semibold text-[#0EA58B] font-mono-tabular">
                0{index + 1}. {dept.code}
              </p>
              <h3 className="mt-2 font-display text-lg font-bold text-slate-900">{dept.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{dept.description}</p>
            </div>
          ))}

          <div className="rounded-xl border border-slate-200 bg-[#0F3A6E] p-6 text-white flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-teal-300">Mandatory Compliance</p>
              <h3 className="mt-2 font-display text-lg font-bold">
                Restoration Verification Gate
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                No excavation permit can be closed until the contractor uploads geo-tagged road
                restoration photographs and a municipal officer verifies surface compaction.
              </p>
            </div>
            <div className="mt-5">
              <a
                href="#track"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300 hover:text-white"
              >
                <span>Track Permit or Complaint Status</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Public Permit & Complaint Tracking */}
      <section id="track" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold text-[#0F3A6E] uppercase tracking-wider">
                Public Transparency Lookup
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Track Ticket or Complaint
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Enter a Ticket ID (e.g. <span className="font-mono">RC-2026-0001</span>) or a
                Citizen Complaint ID (e.g. <span className="font-mono">CMP-2026-0001</span>) to
                verify permit validity, work window, and department status.
              </p>

              <form onSubmit={handleTrackLookup} className="mt-6 space-y-3">
                <label htmlFor="public-track-input" className="block text-xs font-semibold text-slate-700">
                  Permit or Complaint ID
                </label>
                <div className="flex gap-2">
                  <input
                    id="public-track-input"
                    type="text"
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                    placeholder="RC-2026-0001 or CMP-2026-0001"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 focus:border-[#0F3A6E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F3A6E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2D57] whitespace-nowrap shrink-0"
                  >
                    <FileSearch className="h-4 w-4" aria-hidden="true" />
                    <span>Track</span>
                  </button>
                </div>
              </form>

              {isDemoMode && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Try DEMO IDs:</span>
                  {['RC-2026-0001', 'RC-2026-0006', 'CMP-2026-0001', 'CMP-2026-0002'].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setTrackQuery(sample);
                        handleTrackLookup(undefined, sample);
                      }}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-tabular text-slate-700 hover:border-blue-700 hover:text-blue-900"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
                {trackError && (
                  <p className="text-sm font-medium text-red-700" role="alert">
                    {trackError}
                  </p>
                )}

                {!trackError && trackMode === 'permit' && trackedApp && (
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 font-mono-tabular">
                          {trackedApp.application_number}
                          {trackedApp.is_demo ? ' · DEMO DATA' : ''}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {trackedApp.project_title}
                        </h3>
                      </div>
                      <ApplicationStatusLabel
                        status={trackedApp.status}
                        overdue={getApplicationMarkerColor(trackedApp) === 'red'}
                      />
                    </div>

                    <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                      <div>
                        <dt className="text-xs text-slate-500">Department</dt>
                        <dd className="font-medium text-slate-900">
                          {getDeptName(trackedApp.department_id)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Road &amp; Ward</dt>
                        <dd className="font-medium text-slate-900">
                          {trackedApp.road_name}, Ward {trackedApp.ward_number}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Executing Agency</dt>
                        <dd className="font-medium text-slate-900">{trackedApp.organization_name}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Approved Window</dt>
                        <dd className="font-medium text-slate-900 font-mono-tabular">
                          {trackedApp.approved_start_date && trackedApp.completion_deadline
                            ? `${trackedApp.approved_start_date} to ${trackedApp.completion_deadline}`
                            : `${trackedApp.proposed_start_date} to ${trackedApp.proposed_end_date} (Proposed)`}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}

                {!trackError && trackMode === 'complaint' && trackedComplaint && (
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 font-mono-tabular">
                          {trackedComplaint.complaint_number}
                          {trackedComplaint.is_demo ? ' · DEMO DATA' : ''}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {trackedComplaint.category}
                        </h3>
                      </div>
                      <ComplaintStatusLabel status={trackedComplaint.status} />
                    </div>

                    <p className="mt-3 text-sm text-slate-700">{trackedComplaint.description}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {trackedComplaint.road_name} · Ward {trackedComplaint.ward_number} · Assigned
                      to {getDeptName(trackedComplaint.department_id)}
                    </p>

                    <div className="mt-4 border-t border-slate-200 pt-3">
                      <p className="text-xs font-semibold text-slate-700">Officer Action History</p>
                      <ul className="mt-2 space-y-2">
                        {(trackedComplaintHistory.length > 0
                          ? trackedComplaintHistory
                          : complaintUpdates.filter((u) => u.complaint_id === trackedComplaint.id)
                        ).map((u) => (
                          <li key={u.id} className="text-xs text-slate-600">
                            <span className="font-semibold text-slate-900">
                              {u.status.replace('_', ' ')}
                            </span>{' '}
                            — {u.remarks}{' '}
                            <span className="text-slate-400 font-mono-tabular">
                              ({new Date(u.created_at).toLocaleDateString()})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {!trackError && !trackedApp && !trackedComplaint && (
                  <p className="text-sm text-slate-500">
                    Enter a permit or complaint number on the left to inspect its live status.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Citizen Public Complaint Form (No Login Required) */}
      <section id="report-issue" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#0F3A6E] uppercase tracking-wider">
            Citizen Grievance Redressal · No Login Required
          </p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Report Road Damage, Unauthorized Digging, or Utility Leakage
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Submit an issue directly from any Ballari ward. A unique tracking number is generated
            immediately and assigned to the matching municipal department.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSubmitCitizenComplaint}
            className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            {complaintError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {complaintError}
              </div>
            )}

            {complaintResult && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span>
                    Complaint Registered: <span className="font-mono-tabular">{complaintResult.complaint_number}</span>
                  </span>
                </div>
                <p className="mt-1 text-xs text-emerald-800">
                  Assigned to <strong>{getDeptName(complaintResult.department_id)}</strong>. Save
                  this ID to track resolution in the section above.
                </p>
              </div>
            )}

            <div>
              <label htmlFor="cmp-category" className="block text-xs font-semibold text-slate-700">
                Issue Category *
              </label>
              <select
                id="cmp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F3A6E] focus:outline-none"
              >
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cmp-road" className="block text-xs font-semibold text-slate-700">
                  Road Name *
                </label>
                <input
                  id="cmp-road"
                  type="text"
                  required
                  value={roadName}
                  onChange={(e) => setRoadName(e.target.value)}
                  placeholder="e.g., Station Road"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cmp-ward" className="block text-xs font-semibold text-slate-700">
                  Ward Number *
                </label>
                <input
                  id="cmp-ward"
                  type="text"
                  required
                  value={wardNumber}
                  onChange={(e) => setWardNumber(e.target.value)}
                  placeholder="e.g., 14"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cmp-landmark" className="block text-xs font-semibold text-slate-700">
                Nearby Landmark *
              </label>
              <input
                id="cmp-landmark"
                type="text"
                required
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g., Near Royal Circle"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cmp-desc" className="block text-xs font-semibold text-slate-700">
                Description *
              </label>
              <textarea
                id="cmp-desc"
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the leakage, open trench, or road hazard..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cmp-name" className="block text-xs font-semibold text-slate-700">
                  Your Name (Optional)
                </label>
                <input
                  id="cmp-name"
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cmp-phone" className="block text-xs font-semibold text-slate-700">
                  Phone Number (Optional)
                </label>
                <input
                  id="cmp-phone"
                  type="tel"
                  value={reporterPhone}
                  onChange={(e) => setReporterPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
              <div>
                <label htmlFor="cmp-photo" className="block text-xs font-semibold text-slate-700">
                  Site Photograph (Optional)
                </label>
                <input
                  id="cmp-photo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                />
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-200 text-xs">
                <span className="text-slate-500">Selected GPS:</span>{' '}
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {lat.toFixed(5)}, {lng.toFixed(5)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingComplaint}
              className="w-full rounded-lg bg-[#0EA58B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B8E77] disabled:opacity-60"
            >
              {submittingComplaint ? 'Registering Complaint...' : 'Submit Citizen Complaint'}
            </button>
          </form>

          <div className="lg:col-span-6">
            <BallariMap
              mode="select"
              selectedLat={lat}
              selectedLng={lng}
              onSelectLocation={(newLat, newLng, label) => {
                setLat(newLat);
                setLng(newLng);
                if (label && !roadName) {
                  setRoadName(label.split(' (')[0]);
                }
              }}
              heightClass="h-[520px]"
            />
          </div>
        </div>
      </section>

      {/* About the System */}
      <section id="about" className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#0F3A6E] uppercase tracking-wider">
              About The System
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              End-to-End Accountability From Permit to Road Restoration
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-6">
              <Building2 className="h-5 w-5 text-[#0F3A6E]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                1. Standardized Departmental Review
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Contractors submit exact road dimensions, timelines, and Mapbox coordinates.
                Departmental officers set approved start windows, deadlines, and traffic safety
                conditions.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-6">
              <Compass className="h-5 w-5 text-[#0EA58B]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                2. Live GPS Site Monitoring
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Active work sites broadcast browser GPS coordinates while tracking is active,
                displaying color-coded status markers across Ballari for municipal supervision.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-6">
              <ShieldCheck className="h-5 w-5 text-[#0F3A6E]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                3. Verified Road Restoration
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Permits remain open until geo-tagged restoration photographs are uploaded and
                approved by the assigned officer, preventing incomplete road repairs.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Municipal Footer */}
      <footer className="border-t border-slate-200 bg-slate-900 text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <MapPin className="h-5 w-5 text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-white">
                Ballari City Municipal Corporation · Karnataka
              </p>
              <p className="text-xs text-slate-400">
                Digital Road Cutting &amp; Excavation Permission Management System
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => onOpenAuth('applicant', 'login')}
              className="hover:text-white"
            >
              Applicant Portal
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('official', 'login')}
              className="hover:text-white"
            >
              Officials Portal
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('admin', 'login')}
              className="hover:text-white"
            >
              Super Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
