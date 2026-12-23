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
    title: 'Dedicated Kiosk & Lock Task Mode',
    androidApi: 'DevicePolicyManager.setLockTaskPackages() & Activity.startLockTask()',
    webBehavior: 'Uses browser Fullscreen API + Wake Lock API with safe Esc/button exit.',
    status: 'requires_device_owner',
    explanation:
      'True hardware-button and app-switching lock requires provisioning the device as a Dedicated Device (Device Owner) via Managed Provisioning / ADB dpm set-device-owner. A standard APK or web browser cannot elevate itself to Device Owner.',
  },
  {
    id: 'exact_alarm',
    title: 'Exact Wake-Up Alarms & Reboot Rescheduling',
    androidApi: 'AlarmManager.setExactAndAllowWhileIdle() + BOOT_COMPLETED BroadcastReceiver',
    webBehavior: 'In-session live clock monitor & Web Audio synthesizer while app tab is open.',
    status: 'pending_native_android',
    explanation:
      'Background wake-up when the device is asleep or rebooted requires Android SCHEDULE_EXACT_ALARM / USE_EXACT_ALARM and RECEIVE_BOOT_COMPLETED permissions plus battery optimization exemption.',
  },
  {
    id: 'pdf_local',
    title: 'Local PDF Storage & Page Rendering',
    androidApi: 'Storage Access Framework (ACTION_OPEN_DOCUMENT) + android.graphics.pdf.PdfRenderer',
    webBehavior: 'Local File picker + IndexedDB binary storage + PDF.js canvas rendering.',
    status: 'supported_in_browser',
    explanation:
      'PDFs selected from your device are stored strictly inside your local browser IndexedDB and rendered locally onto canvas without uploading to any external server.',
  },
  {
    id: 'qr_scanner',
    title: 'QR Code Generation & Local Verification',
    androidApi: 'CameraX ImageAnalysis + ML Kit Barcode Scanning',
    webBehavior: 'Local QR generation (qrcode) + webcam/image verification (jsQR).',
    status: 'supported_in_browser',
    explanation:
      'QR payloads are generated and verified completely offline on your device.',
  },
  {
    id: 'room_db',
    title: 'Structured Local Persistence',
    androidApi: 'Room Database (SQLite) + Jetpack DataStore + Schema Migrations',
    webBehavior: 'Versioned LocalStorage + IndexedDB repository with JSON backup/restore.',
    status: 'supported_in_browser',
    explanation:
      'All 11 domain entities are stored locally with schema version tracking and exportable JSON backups.',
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
    androidPermission: 'android.permission.ACCESS_FINE_LOCATION',
    purpose: 'Used strictly when you start an outdoor run in LEARVEXA Health to measure real GPS distance, pace, and route coordinates.',
    requiredFor: 'Running & GPS Engine',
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
    androidPermission: 'android.permission.CAMERA',
    purpose: 'Used strictly to scan your physical study-desk QR code during Smart Alarm wake-up verification.',
    requiredFor: 'Smart Alarm QR Challenge',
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
    androidPermission: 'android.permission.POST_NOTIFICATIONS',
    purpose: 'Delivers timetable session start alerts, hydration/movement break prompts, and alarm notifications.',
    requiredFor: 'Timetable, Smart Alarm & Vital Reminders',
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
    androidPermission: 'android.permission.SCHEDULE_EXACT_ALARM',
    purpose: 'Allows Android AlarmManager to trigger wake-up challenges at the exact minute even in Doze mode.',
    requiredFor: 'Smart Alarm Reliability',
    browserCheck: async () => 'native_only',
  },
  {
    id: 'microphone',
    name: 'Microphone (Optional)',
    androidPermission: 'android.permission.RECORD_AUDIO',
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
    name: 'Dedicated Device Owner',
    androidPermission: 'DevicePolicyManager (Provisioned Device Owner)',
    purpose: 'Optional enterprise/dedicated-study-phone provisioning for hardware-level Lock Task kiosk enforcement.',
    requiredFor: 'Dedicated Kiosk Focus Mode',
    browserCheck: async () => 'native_only',
  },
];
