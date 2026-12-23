import { useCallback, useEffect, useState } from 'react';
import { AppDatabaseState, NavSection } from './types';
import {
  dispatchBrowserNotification,
  evaluateDueReminders,
  loadNotificationHistory,
  saveNotificationHistory,
  SmartNotificationCategory,
  SmartNotificationItem,
} from './notificationEngine';
import {
  checkNativeNotificationPermission,
  isNativeCapacitor,
  requestNativeNotificationPermission,
} from './nativeNotifications';

export function useSmartNotifications(db: AppDatabaseState) {
  const [notifications, setNotifications] = useState<SmartNotificationItem[]>(() =>
    loadNotificationHistory()
  );
  const [activeToast, setActiveToast] = useState<SmartNotificationItem | null>(null);
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')
  );

  const pushNotification = useCallback(
    async (
      item: Omit<SmartNotificationItem, 'id' | 'createdAtIso' | 'read'> & {
        dedupeKey?: string;
      },
      sendOsAlert = true
    ) => {
      const fullItem: SmartNotificationItem = {
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dedupeKey: item.dedupeKey || `manual_${Date.now()}`,
        category: item.category,
        title: item.title,
        body: item.body,
        targetSection: item.targetSection,
        createdAtIso: new Date().toISOString(),
        read: false,
      };

      setNotifications((prev) => {
        const next = [fullItem, ...prev].slice(0, 40);
        saveNotificationHistory(next);
        return next;
      });
      setActiveToast(fullItem);

      if (sendOsAlert) {
        await dispatchBrowserNotification(fullItem.title, fullItem.body, fullItem.dedupeKey);
      }
      return fullItem;
    },
    []
  );

  const requestPermission = useCallback(async () => {
    if (isNativeCapacitor()) {
      const result = await requestNativeNotificationPermission();
      const mapped =
        result === 'granted' || result === 'denied' || result === 'default'
          ? result
          : 'unsupported';
      setPermissionState(mapped);
      return mapped;
    }
    if (typeof Notification === 'undefined') {
      setPermissionState('unsupported');
      return 'unsupported' as const;
    }
    try {
      const result = await Notification.requestPermission();
      setPermissionState(result);
      return result;
    } catch {
      return Notification.permission;
    }
  }, []);

  useEffect(() => {
    if (!isNativeCapacitor()) return;
    void checkNativeNotificationPermission().then((state) => {
      if (state === 'granted' || state === 'denied' || state === 'default') {
        setPermissionState(state);
      }
    });
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.read ? n : { ...n, read: true }));
      saveNotificationHistory(next);
      return next;
    });
  }, []);

  const markRead = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      saveNotificationHistory(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setNotifications([]);
    saveNotificationHistory([]);
  }, []);

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      saveNotificationHistory(next);
      return next;
    });
    setActiveToast((curr) => (curr?.id === id ? null : curr));
  }, []);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
  }, []);

  // Auto-hide toast after 7 seconds
  useEffect(() => {
    if (!activeToast) return;
    const timer = window.setTimeout(() => {
      setActiveToast((curr) => (curr?.id === activeToast.id ? null : curr));
    }, 7000);
    return () => clearTimeout(timer);
  }, [activeToast]);

  // Run reminder scheduler immediately and every 30s
  useEffect(() => {
    const runCheck = () => {
      const due = evaluateDueReminders(db, new Date());
      if (due.length === 0) return;
      setNotifications((prev) => {
        const next = [...due, ...prev].slice(0, 40);
        saveNotificationHistory(next);
        return next;
      });
      setActiveToast(due[0]);
      for (const item of due) {
        void dispatchBrowserNotification(item.title, item.body, item.dedupeKey);
      }
    };

    runCheck();
    const interval = window.setInterval(runCheck, 30_000);
    return () => clearInterval(interval);
  }, [db]);

  // Listen for PWA update events from main.tsx
  useEffect(() => {
    const onSwRefresh = () => {
      void pushNotification(
        {
          category: 'update' as SmartNotificationCategory,
          title: 'LEARVEXA App Update Ready',
          body: 'A newer offline version of LEARVEXA is ready. Tap Update Now in the banner to refresh.',
          targetSection: 'settings' as NavSection,
          dedupeKey: `sw_update_${new Date().toISOString().slice(0, 13)}`,
        },
        false
      );
    };
    window.addEventListener('vyroniq:sw-need-refresh', onSwRefresh);
    return () => window.removeEventListener('vyroniq:sw-need-refresh', onSwRefresh);
  }, [pushNotification]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    notifications,
    unreadCount,
    activeToast,
    permissionState,
    pushNotification,
    requestPermission,
    markAllRead,
    markRead,
    removeNotification,
    clearHistory,
    dismissToast,
  };
}
