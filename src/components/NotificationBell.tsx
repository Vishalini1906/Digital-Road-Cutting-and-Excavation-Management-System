import { useMemo, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { usePortal } from '../context/PortalContext';

export function NotificationBell() {
  const { currentUser, notifications, markNotificationRead, markAllNotificationsRead } = usePortal();
  const [open, setOpen] = useState(false);

  const visibleNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => {
      if (currentUser.role === 'super_admin') {
        return n.recipient_role === 'super_admin' || n.recipient_id === currentUser.id;
      }
      if (currentUser.role === 'applicant') {
        return n.recipient_id === currentUser.id;
      }
      if (currentUser.role === 'officer' || currentUser.role === 'department_head') {
        if (n.recipient_id === currentUser.id) return true;
        return (
          (n.recipient_role === currentUser.role || n.recipient_role === 'officer') &&
          (!n.department_id || n.department_id === currentUser.department_id)
        );
      }
      return false;
    });
  }, [currentUser, notifications]);

  const unreadCount = visibleNotifications.filter((n) => !n.is_read).length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="absolute right-0 z-50 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Notifications</p>
              <p className="text-xs text-slate-500 tabular-nums">{unreadCount} unread updates</p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:text-blue-950"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {visibleNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                No notifications yet for this role.
              </div>
            ) : (
              visibleNotifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => markNotificationRead(notif.id)}
                  className={`w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    notif.is_read ? 'bg-white' : 'bg-blue-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{notif.title}</p>
                    {!notif.is_read && (
                      <span className="text-[11px] font-semibold text-blue-800">New</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{notif.message}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400 font-mono-tabular">
                    {new Date(notif.created_at).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
