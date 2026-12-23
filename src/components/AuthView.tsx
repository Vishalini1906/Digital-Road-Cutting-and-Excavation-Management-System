import { useState } from 'react';
import { ArrowLeft, Building, Eye, EyeOff, Lock, Shield, UserCheck } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  BALLARI_CREST_IMAGE,
  INITIAL_DEPARTMENTS,
  INITIAL_PROFILES,
} from '../data/demoData';

interface AuthViewProps {
  initialTab?: 'applicant' | 'official' | 'admin';
  initialMode?: 'login' | 'register';
  onBackToLanding: () => void;
  onAuthenticated: () => void;
}

export function AuthView({
  initialTab = 'applicant',
  initialMode = 'login',
  onBackToLanding,
  onAuthenticated,
}: AuthViewProps) {
  const {
    supabaseConfigured,
    supabaseKeysPresent,
    supabaseDiagnostic,
    needsSuperAdminSetup,
    loginWithCredentials,
    registerApplicant,
    claimSuperAdmin,
    switchDemoUser,
  } = usePortal();

  const [tab, setTab] = useState<'applicant' | 'official' | 'admin'>(initialTab);
  const [applicantMode, setApplicantMode] = useState<'login' | 'register'>(initialMode);
  const [adminSetupMode, setAdminSetupMode] = useState<boolean>(needsSuperAdminSetup);

  // Form inputs
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    if (tab === 'applicant' && applicantMode === 'register') {
      const res = await registerApplicant({
        email,
        password,
        full_name: fullName,
        organization_name: organizationName,
        phone,
      });
      setSubmitting(false);
      setFeedback(res);
      if (res.ok) {
        onAuthenticated();
      }
      return;
    }

    if (tab === 'admin' && needsSuperAdminSetup && adminSetupMode) {
      const res = await claimSuperAdmin({
        email,
        password,
        full_name: fullName,
        phone,
      });
      setSubmitting(false);
      setFeedback(res);
      if (res.ok) {
        onAuthenticated();
      }
      return;
    }

    const res = await loginWithCredentials(email, password);
    setSubmitting(false);
    setFeedback(res);
    if (res.ok) {
      onAuthenticated();
    }
  };

  const handleDemoSelect = (profileId: string) => {
    switchDemoUser(profileId);
    onAuthenticated();
  };

  const demoApplicants = INITIAL_PROFILES.filter((p) => p.role === 'applicant');
  const demoOfficers = INITIAL_PROFILES.filter(
    (p) => p.role === 'officer' || p.role === 'department_head',
  );
  const demoAdmins = INITIAL_PROFILES.filter((p) => p.role === 'super_admin');

  const getDeptCode = (deptId: string | null) =>
    INITIAL_DEPARTMENTS.find((d) => d.id === deptId)?.code ?? '';

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Public Landing Page</span>
          </button>

          <div className="flex items-center gap-2.5">
            <img
              src={BALLARI_CREST_IMAGE}
              alt="BCMC Crest"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded object-contain bg-white"
            />
            <span className="font-display text-sm font-bold text-slate-900">
              Ballari Municipal Portal Access
            </span>
          </div>
        </div>

        {/* Configuration Status Alert when Supabase DB is not connected */}
        {!supabaseConfigured && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            {supabaseKeysPresent ? (
              <>
                <p className="font-semibold">
                  Supabase Database Permission Check Needed ({supabaseDiagnostic})
                </p>
                <p className="mt-1 leading-relaxed">
                  Your Supabase keys are configured, but PostgreSQL rejected the table query. Run
                  the <code className="font-mono">GRANT</code> statements at the bottom of{' '}
                  <code className="font-mono">/supabase/schema.sql</code> in your Supabase SQL
                  Editor to enable live database access across all portals.
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold">
                  Preview Mode Active — Database Secret Keys Not Added Yet
                </p>
                <p className="mt-1 leading-relaxed">
                  Standard email &amp; password registration and login work immediately below. Once
                  you add <code className="font-mono">SUPABASE_URL</code> and{' '}
                  <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in Secrets, accounts
                  and tickets persist directly to your Supabase PostgreSQL database.
                </p>
              </>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Column: Standard Email & Password Register / Login */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('applicant');
                  setShowPassword(false);
                  setFeedback(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'applicant'
                    ? 'bg-white text-[#0F3A6E] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Applicant Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('official');
                  setShowPassword(false);
                  setFeedback(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'official'
                    ? 'bg-white text-[#0F3A6E] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Officials Portal
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('admin');
                  setAdminSetupMode(needsSuperAdminSetup);
                  setShowPassword(false);
                  setFeedback(null);
                }}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'admin'
                    ? 'bg-white text-[#0F3A6E] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Super Admin
              </button>
            </div>

            <div className="mt-6">
              {tab === 'applicant' && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h1 className="font-display text-xl font-bold text-slate-900">
                      {applicantMode === 'login'
                        ? 'Contractor & Utility Login'
                        : 'Register Applicant Account'}
                    </h1>
                    <p className="mt-1 text-xs text-slate-600">
                      {applicantMode === 'login'
                        ? 'Sign in with your registered email and password.'
                        : 'Create your contractor or utility account for immediate portal access.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setApplicantMode((m) => (m === 'login' ? 'register' : 'login'));
                      setShowPassword(false);
                      setFeedback(null);
                    }}
                    className="text-xs font-semibold text-[#0F3A6E] hover:underline whitespace-nowrap shrink-0"
                  >
                    {applicantMode === 'login' ? 'Create Account' : 'Existing User? Sign In'}
                  </button>
                </div>
              )}

              {tab === 'official' && (
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900">
                    Municipal Officials Portal Login
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Unified login for Department Officers and Department Heads. Public
                    self-registration is disabled; accounts are created by the Super Admin.
                  </p>
                </div>
              )}

              {tab === 'admin' && (
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h1 className="font-display text-xl font-bold text-slate-900">
                      {needsSuperAdminSetup && adminSetupMode
                        ? 'Initialize Super Admin Account'
                        : 'Super Admin Portal Login'}
                    </h1>
                    <p className="mt-1 text-xs text-slate-600">
                      {needsSuperAdminSetup && adminSetupMode
                        ? 'First-time setup: create the Commissioner / Super Admin credentials.'
                        : 'Commissioner & System Administrator login for city-wide oversight.'}
                    </p>
                  </div>
                  {needsSuperAdminSetup && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdminSetupMode((v) => !v);
                        setShowPassword(false);
                        setFeedback(null);
                      }}
                      className="text-xs font-semibold text-[#0F3A6E] hover:underline whitespace-nowrap shrink-0"
                    >
                      {adminSetupMode ? 'Sign In Instead' : 'First-Time Setup'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {feedback && (
              <div
                role="alert"
                className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs ${
                  feedback.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {feedback.message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {((tab === 'applicant' && applicantMode === 'register') ||
                (tab === 'admin' && needsSuperAdminSetup && adminSetupMode)) && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Ramesh Gouda"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                  />
                </div>
              )}

              {tab === 'applicant' && applicantMode === 'register' && (
                <>
                  <div>
                    <label htmlFor="auth-org" className="block text-xs font-semibold text-slate-700">
                      Contractor / Utility Organization *
                    </label>
                    <input
                      id="auth-org"
                      type="text"
                      required
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="e.g., Deccan Infra Pvt Ltd"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="block text-xs font-semibold text-slate-700">
                      Mobile Number *
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98450 00000"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
                  Email Address *
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@organization.in"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F3A6E] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                  Password *
                </label>
                <div className="relative mt-1">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={tab === 'admin' && adminSetupMode ? 8 : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-[#0F3A6E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:text-[#0F3A6E]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0F3A6E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2D57] disabled:opacity-60"
              >
                {submitting
                  ? 'Processing...'
                  : tab === 'applicant' && applicantMode === 'register'
                    ? 'Create Account & Sign In'
                    : tab === 'admin' && needsSuperAdminSetup && adminSetupMode
                      ? 'Create Super Admin & Sign In'
                      : 'Sign In'}
              </button>
            </form>
          </div>

          {/* Right Column: Live Portal Access Info + 1 Single Demo Option */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
            {supabaseConfigured ? (
              <>
                <div className="border-b border-slate-200 pb-4">
                  <p className="text-xs font-bold text-[#0EA58B] uppercase tracking-wider">
                    Live Supabase &amp; Mapbox Active
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                    Ballari Municipal Portal Directory
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    All accounts, excavation tickets, GPS work sessions, restoration proofs,
                    and public complaints persist directly to Supabase PostgreSQL.
                  </p>
                </div>

                <div className="space-y-3 text-xs text-slate-700">
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <UserCheck className="h-4 w-4 text-[#0EA58B]" aria-hidden="true" />
                      <span>Applicant Portal (Self-Registration)</span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      Contractors and utility agencies can create an account on the left and submit
                      road-cutting permits immediately.
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Building className="h-4 w-4 text-[#0F3A6E]" aria-hidden="true" />
                      <span>Municipal Officials Portal (Unified Login)</span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      Department Officers and Department Heads sign in with credentials provisioned
                      by the Super Admin.
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Shield className="h-4 w-4 text-slate-800" aria-hidden="true" />
                      <span>Super Admin Portal</span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      City-wide analytics, live Mapbox site oversight, and Officer / Department Head
                      account provisioning.
                    </p>
                  </div>
                </div>

                {demoApplicants[0] && (
                  <div className="border-t border-slate-200 pt-4">
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Optional Offline Demo Preview (1 Sample Account)
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDemoSelect(demoApplicants[0].id)}
                      className="mt-2 flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left hover:border-[#0F3A6E]"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {demoApplicants[0].full_name} (Demo Contractor)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Explore seeded sample workflows without modifying live database records
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#0F3A6E] whitespace-nowrap">
                        Open Demo →
                      </span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="border-b border-slate-200 pb-4">
                  <p className="text-xs font-bold text-[#0EA58B] uppercase tracking-wider">
                    DEMO DATA · Quick Evaluation Access
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
                    Inspect Portals With Seeded Ballari Records
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Select any sample role below to demonstrate Applicant, Municipal Official, or
                    Super Admin workflows using clearly labeled DEMO DATA.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <UserCheck className="h-4 w-4 text-[#0EA58B]" aria-hidden="true" />
                    <span>Demo Applicants (Contractors &amp; Utilities)</span>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-2">
                    {demoApplicants.slice(0, 3).map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => handleDemoSelect(user.id)}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left hover:border-[#0F3A6E] hover:bg-slate-50"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{user.full_name}</p>
                          <p className="text-[11px] text-slate-500">{user.organization_name}</p>
                        </div>
                        <span className="text-xs font-semibold text-[#0F3A6E] whitespace-nowrap">
                          Enter Demo →
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Building className="h-4 w-4 text-[#0F3A6E]" aria-hidden="true" />
                    <span>Demo Municipal Officials (Officers &amp; Dept Heads)</span>
                  </div>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {demoOfficers.slice(0, 6).map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => handleDemoSelect(user.id)}
                        className="flex flex-col rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-[#0F3A6E] hover:bg-slate-50"
                      >
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {user.full_name}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {user.role === 'department_head' ? 'Dept Head' : 'Officer'} ·{' '}
                          {getDeptCode(user.department_id)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Shield className="h-4 w-4 text-slate-800" aria-hidden="true" />
                    <span>Demo Super Admin</span>
                  </div>
                  <div className="mt-2">
                    {demoAdmins.map((admin) => (
                      <button
                        key={admin.id}
                        type="button"
                        onClick={() => handleDemoSelect(admin.id)}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left hover:border-[#0F3A6E]"
                      >
                        <div className="flex items-center gap-2">
                          <Lock className="h-4 w-4 text-slate-700" aria-hidden="true" />
                          <div>
                            <p className="text-xs font-semibold text-slate-900">{admin.full_name}</p>
                            <p className="text-[11px] text-slate-500">
                              Full City Oversight · Account Provisioning · Analytics
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#0F3A6E] whitespace-nowrap">
                          Enter Demo →
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
