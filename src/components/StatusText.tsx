import { AlertTriangle, CheckCircle2, Clock, PauseCircle, ShieldAlert, XCircle } from 'lucide-react';
import type { ApplicationStatus, ComplaintStatus, RestorationVerificationStatus } from '../types/domain';
import { APPLICATION_STATUS_LABELS, COMPLAINT_STATUS_LABELS } from '../utils/workflow';

export function ApplicationStatusLabel({
  status,
  overdue,
}: {
  status: ApplicationStatus;
  overdue?: boolean;
}) {
  const label = APPLICATION_STATUS_LABELS[status];

  const tone = overdue
    ? 'text-red-700'
    : status === 'WORK_IN_PROGRESS' || status === 'APPROVED' || status === 'CLOSED'
      ? 'text-emerald-700'
      : status === 'REJECTED'
        ? 'text-red-700'
        : status === 'CORRECTION_REQUIRED' || status === 'RESTORATION_PENDING' || status === 'PAUSED'
          ? 'text-amber-700'
          : 'text-slate-700';

  const Icon = overdue
    ? AlertTriangle
    : status === 'CLOSED' || status === 'APPROVED'
      ? CheckCircle2
      : status === 'REJECTED'
        ? XCircle
        : status === 'PAUSED'
          ? PauseCircle
          : status === 'CORRECTION_REQUIRED'
            ? ShieldAlert
            : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${tone}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{overdue ? `${label} · Overdue` : label}</span>
    </span>
  );
}

export function ComplaintStatusLabel({ status }: { status: ComplaintStatus }) {
  const label = COMPLAINT_STATUS_LABELS[status];
  const tone =
    status === 'RESOLVED' || status === 'CLOSED'
      ? 'text-emerald-700'
      : status === 'SUBMITTED'
        ? 'text-amber-700'
        : 'text-blue-800';

  const Icon = status === 'RESOLVED' || status === 'CLOSED' ? CheckCircle2 : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${tone}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function RestorationStatusLabel({ status }: { status: RestorationVerificationStatus }) {
  const tone =
    status === 'APPROVED'
      ? 'text-emerald-700'
      : status === 'REJECTED'
        ? 'text-red-700'
        : 'text-amber-700';

  const text =
    status === 'APPROVED'
      ? 'Verified & Approved'
      : status === 'REJECTED'
        ? 'Rejected'
        : status === 'ADDITIONAL_PROOF_REQUIRED'
          ? 'Additional Proof Required'
          : 'Pending Verification';

  return <span className={`text-xs font-semibold ${tone}`}>{text}</span>;
}
