import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  ClipboardList,
  Eye,
  EyeOff,
  LayoutDashboard,
  Map as MapIcon,
  MessageSquareWarning,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePortal } from '../context/PortalContext';
import { getApplicationMarkerColor, isApplicationOverdue } from '../utils/workflow';
import { BallariMap } from './BallariMap';
import { PortalShell, type SidebarNavItem } from './PortalShell';
import { ApplicationStatusLabel, ComplaintStatusLabel, RestorationStatusLabel } from './StatusText';

const PIE_COLORS = ['#0F3A6E', '#0EA58B', '#D97706', '#DC2626', '#64748B'];

export function SuperAdminPortal({ onBackToLanding }: { onBackToLanding: () => void }) {
  const {
    departments,
    profiles,
    applications,
    complaints,
    restorationProofs,
    auditLogs,
    createOfficialAccount,
    toggleProfileActive,
    updateDepartmentDetails,
  } = usePortal();

  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Official Account Form State
  const [offName, setOffName] = useState('');
  const [offEmail, setOffEmail] = useState('');
  const [offPhone, setOffPhone] = useState('');
  const [offPassword, setOffPassword] = useState('');
  const [showOffPassword, setShowOffPassword] = useState(false);
  const [offRole, setOffRole] = useState<'officer' | 'department_head'>('officer');
  const [offDeptId, setOffDeptId] = useState(departments[0]?.id ?? 'dept-road');
  const [accountMsg, setAccountMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (departments.length > 0 && !departments.some((d) => d.id === offDeptId)) {
      setOffDeptId(departments[0].id);
    }
  }, [departments, offDeptId]);

  const stats = useMemo(() => {
    const totalApplicants = profiles.filter((p) => p.role === 'applicant').length;
    const totalApplications = applications.length;
    const activeSites = applications.filter((a) =>
      ['WORK_IN_PROGRESS', 'PAUSED'].includes(a.status),
    ).length;
    const pendingApprovals = applications.filter((a) =>
      ['SUBMITTED', 'UNDER_REVIEW', 'CORRECTION_REQUIRED'].includes(a.status),
    ).length;
    const totalComplaints = complaints.length;
    const resolvedComplaints = complaints.filter(
      (c) => c.status === 'RESOLVED' || c.status === 'CLOSED',
    ).length;
    return {
      totalApplicants,
      totalApplications,
      activeSites,
      pendingApprovals,
      totalComplaints,
      resolvedComplaints,
    };
  }, [profiles, applications, complaints]);

  const appsByDepartment = useMemo(() => {
    return departments.map((dept) => ({
      name: dept.code,
      fullName: dept.name,
      applications: applications.filter((a) => a.department_id === dept.id).length,
      complaints: complaints.filter((c) => c.department_id === dept.id).length,
    }));
  }, [departments, applications, complaints]);

  const statusDistribution = useMemo(() => {
    const groups = [
      {
        name: 'Active Work',
        value: applications.filter((a) => a.status === 'WORK_IN_PROGRESS').length,
      },
      {
        name: 'Approved',
        value: applications.filter((a) => a.status === 'APPROVED').length,
      },
      {
        name: 'Pending Review',
        value: applications.filter((a) =>
          ['SUBMITTED', 'UNDER_REVIEW', 'CORRECTION_REQUIRED'].includes(a.status),
        ).length,
      },
      {
        name: 'Restoration',
        value: applications.filter((a) => a.status === 'RESTORATION_PENDING').length,
      },
      {
        name: 'Closed',
        value: applications.filter((a) => a.status === 'CLOSED').length,
      },
    ].filter((g) => g.value > 0);
    return groups;
  }, [applications]);

  const getDeptName = (deptId: string | null) =>
    departments.find((d) => d.id === deptId)?.name ?? 'Unassigned';

  const handleCreateOfficial = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountMsg(null);
    if (!offName.trim() || !offEmail.trim() || offPassword.length < 8) {
      setAccountMsg({
        ok: false,
        text: 'Name, email, and an 8+ character password are required.',
      });
      return;
    }

    const res = await createOfficialAccount({
      full_name: offName,
      email: offEmail,
      phone: offPhone,
      password: offPassword,
      role: offRole,
      department_id: offDeptId,
    });

    if (!res.ok) {
      setAccountMsg({ ok: false, text: res.error ?? 'Failed to create official account.' });
      return;
    }

    setAccountMsg({
      ok: true,
      text: `${offRole === 'department_head' ? 'Department Head' : 'Officer'} account created for ${offName}.`,
    });
    setOffName('');
    setOffEmail('');
    setOffPhone('');
    setOffPassword('');
    setShowOffPassword(false);
  };

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
    { id: 'map', label: 'City Excavation Map', icon: MapIcon, badge: stats.activeSites },
    { id: 'applications', label: 'All Tickets', icon: ClipboardList, badge: stats.totalApplications },
    { id: 'officials', label: 'Manage Officials', icon: UserPlus },
    { id: 'applicants', label: 'Manage Applicants', icon: Users, badge: stats.totalApplicants },
    { id: 'departments', label: 'Five Departments', icon: Building2 },
    { id: 'complaints', label: 'Complaints & Restoration', icon: MessageSquareWarning },
    { id: 'logs', label: 'Activity Records', icon: Activity },
  ];

  const officials = profiles.filter((p) => p.role === 'officer' || p.role === 'department_head');
  const applicants = profiles.filter((p) => p.role === 'applicant');

  return (
    <PortalShell
      portalTitle="Super Admin Portal"
      portalSubtitle="BCMC Commissioner Office"
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onBackToLanding={onBackToLanding}
    >
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total Applicants', value: stats.totalApplicants },
              { label: 'Total Tickets', value: stats.totalApplications },
              { label: 'Active Sites', value: stats.activeSites },
              { label: 'Pending Approvals', value: stats.pendingApprovals },
              { label: 'Total Complaints', value: stats.totalComplaints },
              { label: 'Resolved Complaints', value: stats.resolvedComplaints },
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Tickets &amp; Complaints by Department
                </h2>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0F3A6E]" />
                    Tickets
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0EA58B]" />
                    Complaints
                  </span>
                </div>
              </div>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={appsByDepartment} margin={{ top: 8, right: 8, left: -16, bottom: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="applications" name="Tickets" fill="#0F3A6E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="complaints" name="Complaints" fill="#0EA58B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-sm font-bold text-slate-900">
                Permit Status Breakdown
              </h2>
              <div className="mt-2 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                    >
                      {statusDistribution.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-xs">
                {statusDistribution.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 truncate">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="truncate">{entry.name}</span>
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {entry.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'map' && (
        <BallariMap
          mode="monitor"
          applications={applications}
          departments={departments}
          heightClass="h-[540px]"
        />
      )}

      {activeTab === 'applications' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              All City Excavation Tickets
            </h2>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, road, or agency..."
              aria-label="Search all tickets"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs w-64"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Ticket ID</th>
                  <th className="px-3 py-2.5 font-semibold">Project &amp; Agency</th>
                  <th className="px-3 py-2.5 font-semibold">Department</th>
                  <th className="px-3 py-2.5 font-semibold">Road &amp; Ward</th>
                  <th className="px-3 py-2.5 font-semibold">Deadline</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications
                  .filter(
                    (a) =>
                      !searchQuery.trim() ||
                      a.application_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      a.road_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      a.organization_name.toLowerCase().includes(searchQuery.toLowerCase()),
                  )
                  .map((app) => (
                    <tr key={app.id}>
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold text-[#0F3A6E]">
                        {app.application_number}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{app.project_title}</p>
                        <p className="text-slate-500">{app.organization_name}</p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {getDeptName(app.department_id)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {app.road_name} (W-{app.ward_number})
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                        {app.completion_deadline ?? app.proposed_end_date}
                      </td>
                      <td className="px-3 py-2.5">
                        <ApplicationStatusLabel
                          status={app.status}
                          overdue={
                            isApplicationOverdue(app) ||
                            getApplicationMarkerColor(app) === 'red'
                          }
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'officials' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleCreateOfficial}
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Create Officer or Department Head Account
            </h2>
            <p className="text-xs text-slate-600">
              Officials cannot self-register. Accounts created here gain access to their assigned
              department.
            </p>

            {accountMsg && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                  accountMsg.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {accountMsg.text}
              </div>
            )}

            <div>
              <label htmlFor="sa-off-name" className="block text-xs font-semibold text-slate-700">
                Official Full Name *
              </label>
              <input
                id="sa-off-name"
                type="text"
                required
                value={offName}
                onChange={(e) => setOffName(e.target.value)}
                placeholder="e.g., Er. Kiran Patil (AE)"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sa-off-email" className="block text-xs font-semibold text-slate-700">
                Municipal Email *
              </label>
              <input
                id="sa-off-email"
                type="email"
                required
                value={offEmail}
                onChange={(e) => setOffEmail(e.target.value)}
                placeholder="official@ballari.gov.in"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sa-off-phone" className="block text-xs font-semibold text-slate-700">
                Official Phone
              </label>
              <input
                id="sa-off-phone"
                type="tel"
                value={offPhone}
                onChange={(e) => setOffPhone(e.target.value)}
                placeholder="+91 8392 271999"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sa-off-role" className="block text-xs font-semibold text-slate-700">
                  Role *
                </label>
                <select
                  id="sa-off-role"
                  value={offRole}
                  onChange={(e) => setOffRole(e.target.value as 'officer' | 'department_head')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="officer">Officer</option>
                  <option value="department_head">Department Head</option>
                </select>
              </div>
              <div>
                <label htmlFor="sa-off-dept" className="block text-xs font-semibold text-slate-700">
                  Department *
                </label>
                <select
                  id="sa-off-dept"
                  value={offDeptId}
                  onChange={(e) => setOffDeptId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="sa-off-pw" className="block text-xs font-semibold text-slate-700">
                Initial Password (min 8 chars) *
              </label>
              <div className="relative mt-1">
                <input
                  id="sa-off-pw"
                  type={showOffPassword ? 'text' : 'password'}
                  minLength={8}
                  required
                  value={offPassword}
                  onChange={(e) => setOffPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-[#0F3A6E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowOffPassword((prev) => !prev)}
                  aria-label={showOffPassword ? 'Hide initial password' : 'Show initial password'}
                  aria-pressed={showOffPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:text-[#0F3A6E]"
                >
                  {showOffPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#0F3A6E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2D57]"
            >
              Provision Official Account
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Official</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {officials.map((off) => (
                  <tr key={off.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{off.full_name}</p>
                      <p className="text-slate-500">{off.email}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {off.role === 'department_head' ? 'Department Head' : 'Officer'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{getDeptName(off.department_id)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleProfileActive(off.id)}
                        className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                          off.is_active
                            ? 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                            : 'border-red-300 text-red-700 hover:bg-red-50'
                        }`}
                      >
                        {off.is_active ? 'Active' : 'Suspended'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'applicants' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Contractor / Applicant</th>
                <th className="px-4 py-3 font-semibold">Organization</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Tickets</th>
                <th className="px-4 py-3 font-semibold text-right">Account State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {applicants.map((appUser) => (
                <tr key={appUser.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{appUser.full_name}</p>
                    <p className="text-slate-500">{appUser.email}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{appUser.organization_name}</td>
                  <td className="px-4 py-3 font-mono-tabular text-slate-600">{appUser.phone}</td>
                  <td className="px-4 py-3 font-mono-tabular">
                    {applications.filter((a) => a.applicant_id === appUser.id).length}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleProfileActive(appUser.id)}
                      className={`rounded border px-2.5 py-1 font-semibold ${
                        appUser.is_active
                          ? 'border-emerald-300 text-emerald-800'
                          : 'border-red-300 text-red-700'
                      }`}
                    >
                      {appUser.is_active ? 'Verified Active' : 'Suspended'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'departments' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {departments.map((dept) => {
            const deptHeads = profiles.filter((p) => p.role === 'department_head');
            const currentHead = profiles.find((p) => p.id === dept.head_profile_id);
            return (
              <div key={dept.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900">{dept.name}</h3>
                  <span className="font-mono-tabular text-xs font-semibold text-[#0F3A6E]">
                    {dept.code}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{dept.description}</p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Department Head:</span>
                  <select
                    aria-label={`Assign department head for ${dept.name}`}
                    value={dept.head_profile_id ?? ''}
                    onChange={(e) =>
                      updateDepartmentDetails(dept.id, dept.description, e.target.value || null)
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {deptHeads.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                {currentHead && (
                  <p className="text-[11px] text-slate-500">Current HOD: {currentHead.email}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'complaints' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              All Public Complaints ({complaints.length})
            </h2>
            <div className="divide-y divide-slate-100">
              {complaints.map((cmp) => (
                <div key={cmp.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono-tabular font-bold text-[#0F3A6E]">
                      {cmp.complaint_number} · {getDeptName(cmp.department_id)}
                    </p>
                    <p className="text-xs font-semibold text-slate-900">{cmp.category}</p>
                    <p className="text-xs text-slate-500">
                      {cmp.road_name} (Ward {cmp.ward_number})
                    </p>
                  </div>
                  <ComplaintStatusLabel status={cmp.status} />
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900">
              Restoration Submissions ({restorationProofs.length})
            </h2>
            <div className="space-y-3">
              {restorationProofs.map((rp) => {
                const app = applications.find((a) => a.id === rp.application_id);
                return (
                  <div key={rp.id} className="rounded-lg border border-slate-200 p-3 flex gap-3">
                    <img
                      src={rp.photo_url}
                      alt="Restoration submission"
                      referrerPolicy="no-referrer"
                      className="h-16 w-20 rounded object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-mono-tabular font-bold text-[#0F3A6E]">
                        {app?.application_number}
                      </p>
                      <RestorationStatusLabel status={rp.verification_status} />
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                        {rp.completion_description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp</th>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono-tabular text-slate-500">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {log.actor_name} ({log.actor_role})
                  </td>
                  <td className="px-4 py-3 font-mono-tabular text-[#0F3A6E]">{log.action}</td>
                  <td className="px-4 py-3 font-mono-tabular text-slate-700">{log.entity_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalShell>
  );
}
