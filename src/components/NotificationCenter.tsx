import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlarmClock,
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  Droplets,
  GraduationCap,
  HeartPulse,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { NavSection } from '../core/types';
import {
  SmartNotificationCategory,
  SmartNotificationItem,
} from '../core/notificationEngine';

function getCategoryMeta(category: SmartNotificationCategory) {
  switch (category) {
    case 'timetable':
      return {
        label: 'Timetable',
        accent: 'text-[#438BFF] bg-[#438BFF]/15 border-[#438BFF]/30',
        Icon: Calendar,
      };
    case 'exam':
      return {
        label: 'Exam Alert',
        accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
        Icon: GraduationCap,
      };
    case 'hydration':
      return {
        label: 'Hydration',
        accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
        Icon: Droplets,
      };
    case 'health':
      return {
        label: 'Health Break',
        accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
        Icon: HeartPulse,
      };
    case 'attendance':
      return {
        label: 'Library',
        accent: 'text-[#00D68F] bg-[#00D68F]/15 border-[#00D68F]/30',
        Icon: UserCheck,
      };
    case 'alarm':
      return {
        label: 'Smart Alarm',
        accent: 'text-rose-400 bg-rose-500/15 border-rose-500/30',
        Icon: AlarmClock,
      };
    case 'update':
      return {
        label: 'App Update',
        accent: 'text-[#00D68F] bg-[#00D68F]/15 border-[#00D68F]/30',
        Icon: RefreshCw,
      };
  }
}

function formatAlertTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface NotificationCenterProps {
  variant?: 'sidebar' | 'compact';
  notifications: SmartNotificationItem[];
  unreadCount: number;
  permissionState: NotificationPermission | 'unsupported';
  notificationsEnabled: boolean;
  onRequestPermission: () => Promise<NotificationPermission | 'unsupported'>;
  onTestAlert: () => void;
  onNavigate: (section: NavSection) => void;
  onMarkRead: (id: string) => void;
  onRemoveNotification: (id: string) => void;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
}

export const NotificationBellControl: React.FC<NotificationCenterProps> = ({
  variant = 'sidebar',
  notifications,
  unreadCount,
  permissionState,
  notificationsEnabled,
  onRequestPermission,
  onTestAlert,
  onNavigate,
  onMarkRead,
  onRemoveNotification,
  onMarkAllRead,
  onClearHistory,
}) => {
  const [open, setOpen] = useState(false);

  const modalContent = open ? (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="mobile-sheet-enter w-full sm:max-w-lg max-h-[85dvh] sm:max-h-[80dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#121719] border-t sm:border border-white/[0.12] pb-[env(safe-area-inset-bottom)] sm:pb-0 shadow-2xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto mt-3 mb-1 shrink-0" />
        <div className="px-5 py-3.5 sm:py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#00D68F]/15 border border-[#00D68F]/30 flex items-center justify-center text-[#00D68F] shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#F5F7F7] truncate">
                Notifications &amp; Reminders
              </h2>
              <p className="text-[11px] text-[#929B9B] truncate">
                Timetable, Exam, Hydration &amp; Attendance alerts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7] hover:border-white/[0.25] shrink-0"
            aria-label="Close notifications"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Permission & Status Bar */}
        <div className="px-5 py-2.5 bg-[#0D1012] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-[#929B9B]">
            OS Alerts:{' '}
            <span
              className={`font-semibold ${
                permissionState === 'granted'
                  ? 'text-[#00D68F]'
                  : permissionState === 'denied'
                    ? 'text-rose-400'
                    : 'text-amber-400'
              }`}
            >
              {permissionState === 'granted'
                ? 'Enabled'
                : permissionState === 'denied'
                  ? 'Blocked'
                  : permissionState === 'unsupported'
                    ? 'In-App Only'
                    : 'Not Allowed'}
            </span>
            {!notificationsEnabled && (
              <span className="ml-2 text-amber-400">(Paused)</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {permissionState === 'default' && (
              <button
                type="button"
                onClick={() => void onRequestPermission()}
                className="min-h-[34px] px-3 rounded-lg bg-[#00D68F] text-[#050607] text-[11px] font-semibold"
              >
                Allow Alerts
              </button>
            )}
            <button
              type="button"
              onClick={onTestAlert}
              className="min-h-[34px] px-3 rounded-lg bg-[#121719] border border-white/[0.1] text-[#F5F7F7] hover:border-[#00D68F]/50 text-[11px] font-medium"
            >
              Test Alert
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Bell className="w-8 h-8 text-[#929B9B]/50 mx-auto" />
              <div className="text-sm font-medium text-[#F5F7F7]">
                No alerts triggered yet
              </div>
              <p className="text-xs text-[#929B9B] max-w-xs mx-auto">
                Upcoming classes, exam milestones, hydration cues, and attendance streak alerts will appear here automatically.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const meta = getCategoryMeta(item.category);
              const Icon = meta.Icon;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.read) onMarkRead(item.id);
                  }}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    item.read
                      ? 'bg-[#0D1012]/70 border-white/[0.06]'
                      : 'bg-[#0D1012] border-[#00D68F]/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.accent}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#929B9B]">
                            {meta.label}
                          </span>
                          <span className="text-[10px] font-mono text-[#929B9B]">
                            {formatAlertTime(item.createdAtIso)}
                          </span>
                          {!item.read && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#00D68F]" />
                          )}
                        </div>
                        <div className="text-xs font-semibold text-[#F5F7F7]">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-[#929B9B] leading-relaxed">
                          {item.body}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(item.id);
                          onNavigate(item.targetSection);
                          setOpen(false);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.1] text-[11px] font-medium text-[#00D68F] hover:border-[#00D68F]/50"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveNotification(item.id);
                        }}
                        className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg bg-[#121719] border border-white/[0.1] text-[#929B9B] hover:text-rose-400 hover:border-rose-400/40"
                        aria-label="Remove notification"
                        title="Remove"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0D1012] flex items-center justify-between gap-2 shrink-0">
          {notifications.length > 0 ? (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs text-[#00D68F] hover:underline font-medium min-h-[34px]"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark read
              </button>
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 text-xs text-[#929B9B] hover:text-rose-400 font-medium min-h-[34px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear all
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-[#929B9B]">All caught up</span>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-[36px] px-4 rounded-xl bg-[#121719] border border-white/[0.1] text-xs font-semibold text-[#F5F7F7]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const modal =
    modalContent && typeof document !== 'undefined'
      ? createPortal(modalContent, document.body)
      : null;

  if (variant === 'compact') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open notifications"
          className="relative min-h-[42px] min-w-[42px] rounded-xl bg-[#121719] border border-white/[0.08] text-[#F5F7F7] inline-flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <Bell className="w-4 h-4 text-[#00D68F]" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#00D68F] text-[#050607] text-[10px] font-bold flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#121719] border border-white/[0.08] hover:border-[#00D68F]/40 text-xs font-medium text-[#F5F7F7] flex items-center justify-between gap-2 transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#00D68F] shrink-0" />
          Alerts &amp; Reminders
        </span>
        {unreadCount > 0 && (
          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#00D68F] text-[#050607] text-[10px] font-bold inline-flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {modal}
    </>
  );
};

interface NotificationToastProps {
  toast: SmartNotificationItem | null;
  onDismiss: () => void;
  onOpen: (item: SmartNotificationItem) => void;
}

export const NotificationToastBanner: React.FC<NotificationToastProps> = ({
  toast,
  onDismiss,
  onOpen,
}) => {
  if (!toast || typeof document === 'undefined') return null;
  const meta = getCategoryMeta(toast.category);
  const Icon = meta.Icon;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[calc(60px+env(safe-area-inset-top))] md:top-4 right-4 left-4 md:left-auto md:w-96 z-50 rounded-2xl bg-[#121719]/95 backdrop-blur-md border border-[#00D68F]/40 p-3.5 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${meta.accent}`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#00D68F]">
            {meta.label}
          </div>
          <div className="text-xs font-semibold text-[#F5F7F7] truncate">
            {toast.title}
          </div>
          <p className="text-[11px] text-[#929B9B] line-clamp-2 mt-0.5">
            {toast.body}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpen(toast)}
              className="min-h-[32px] px-3 rounded-lg bg-[#00D68F] text-[#050607] text-[11px] font-semibold"
            >
              Open
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[32px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.08] text-[11px] font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Dismiss
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-xl bg-[#0D1012] border border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7] shrink-0"
          aria-label="Close reminder"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>,
    document.body
  );
};
