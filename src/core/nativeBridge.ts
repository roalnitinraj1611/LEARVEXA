import {
  checkNativeNotificationPermission,
  isNativeCapacitor,
} from './nativeNotifications';

export interface NativeCapabilityStatus {
  id: string;
  title: string;
  androidApi: string;
  webBehavior: string;
  status: 'supported_in_browser' | 'pending_native_android' | 'requires_device_owner';
  explanation: string;
}

export const ANDROID_CAPABILITIES: NativeCapabilityStatus[] = [
  {
    id: 'kiosk_lock_task',
    title: 'Strict Focus & Screen Lock',
    androidApi: 'Android Screen Pinning',
    webBehavior: 'Fullscreen study lock with safe exit controls.',
    status: 'requires_device_owner',
    explanation:
      'Keeps you inside your study session by pinning the screen and blocking Home, Recents, and Back until your timer finishes or you exit safely.',
  },
  {
    id: 'exact_alarm',
    title: 'Lock-Screen Alarms & Restart Safety',
    androidApi: 'Android Alarm Protection',
    webBehavior: 'Rings live while the app stays open.',
    status: 'pending_native_android',
    explanation:
      'On the Android app, alarms wake your screen with sound and full controls even when locked, off, or after restarting your phone.',
  },
  {
    id: 'pdf_local',
    title: 'Offline PDF Library & Reader',
    androidApi: 'On-Device File Storage',
    webBehavior: 'Read, annotate, and save PDFs completely offline.',
    status: 'supported_in_browser',
    explanation:
      'PDFs you add stay saved privately on your phone and open anytime offline without ever uploading to any server.',
  },
  {
    id: 'qr_scanner',
    title: 'QR Code Generator & Scanner',
    androidApi: 'Offline Camera Scan',
    webBehavior: 'Create and scan desk QR codes right on your device.',
    status: 'supported_in_browser',
    explanation:
      'Study-desk QR codes are created and verified completely offline right on your phone.',
  },
  {
    id: 'room_db',
    title: 'Private On-Device Records',
    androidApi: 'Backup & Restore Ready',
    webBehavior: 'All study and health records stay strictly on your device.',
    status: 'supported_in_browser',
    explanation:
      'Your study plans, attendance, notes, exams, and health logs are saved privately on your device with easy one-tap backups.',
  },
];

export interface PermissionItem {
  id: string;
  name: string;
  androidPermission: string;
  purpose: string;
  requiredFor: string;
  browserCheck: () => Promise<'granted' | 'prompt' | 'denied' | 'native_only'>;
}

export const PERMISSION_ITEMS: PermissionItem[] = [
  {
    id: 'geolocation',
    name: 'Location / GPS Access',
    androidPermission: 'Used for outdoor runs',
    purpose: 'Used strictly when you start an outdoor run in LEARVEXA Health to measure real distance, pace, and route.',
    requiredFor: 'Running & GPS Tracking',
    browserCheck: async () => {
      try {
        if (!navigator.permissions) return 'prompt';
        const res = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        return res.state;
      } catch {
        return 'prompt';
      }
    },
  },
  {
    id: 'camera',
    name: 'Camera Access',
    androidPermission: 'Used for scanning documents & QR codes',
    purpose: 'Used strictly to scan your study-desk QR code during Smart Alarm wake-up checks and to scan notes into PDFs.',
    requiredFor: 'Smart Alarm & Scanner',
    browserCheck: async () => {
      try {
        if (!navigator.permissions) return 'prompt';
        const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
        return res.state;
      } catch {
        return 'prompt';
      }
    },
  },
  {
    id: 'notifications',
    name: 'Notifications',
    androidPermission: 'Used for study & alarm alerts',
    purpose: 'Delivers timetable session start alerts, hydration/movement reminders, and wake-up alarms.',
    requiredFor: 'Timetable, Smart Alarm & Health Reminders',
    browserCheck: async () => {
      if (isNativeCapacitor()) {
        const res = await checkNativeNotificationPermission();
        if (res === 'granted' || res === 'denied') return res;
        return 'prompt';
      }
      if (typeof Notification === 'undefined') return 'denied';
      if (Notification.permission === 'default') return 'prompt';
      return Notification.permission;
    },
  },
  {
    id: 'exact_alarm',
    name: 'Exact Alarms & Reminders',
    androidPermission: 'Used for on-time alarms',
    purpose: 'Ensures your wake-up alarms ring at the exact minute even when your phone is asleep or locked.',
    requiredFor: 'Smart Alarm Reliability',
    browserCheck: async () => 'native_only',
  },
  {
    id: 'microphone',
    name: 'Microphone (Optional)',
    androidPermission: 'Used only when you tap voice control',
    purpose: 'Only requested when you tap Voice Command inside Health.',
    requiredFor: 'Health Voice Commands',
    browserCheck: async () => {
      try {
        if (!navigator.permissions) return 'prompt';
        const res = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        return res.state;
      } catch {
        return 'prompt';
      }
    },
  },
  {
    id: 'device_admin',
    name: 'Screen Pinning & Focus Lock',
    androidPermission: 'Used during Strict Focus sessions',
    purpose: 'Lets Android pin your study screen during Strict Focus Lock so accidental exits are blocked until finished.',
    requiredFor: 'Strict Focus Mode',
    browserCheck: async () => 'native_only',
  },
];
