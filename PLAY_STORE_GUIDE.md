# LEARVEXA — Google Play Store Release Guide

Follow these steps to build a signed Release `.aab` bundle and publish LEARVEXA on Google Play Console.

## 1. Ready-Made Play Store Assets (Already Generated)
- **App Icon (512 × 512 px, 32-bit PNG, full-bleed square):** `public/playstore-icon-512x512.png`
- **Feature Graphic (1024 × 500 px, 24-bit RGB PNG, no alpha):** `public/playstore-feature-graphic-1024x500.png`
- **Privacy Policy HTML (host publicly over HTTPS):** `public/privacy-policy.html`
- **Phone Screenshots (take 4–6 real screenshots):** Dashboard, Focus Lock, Smart Alarm, PDF Library / Document Scanner, Timetable / Library Attendance, Wellness.

## 2. Generate Your Upload Keystore (Run Once on Your PC)
Keep this `.jks` file and passwords safely backed up—you need them for every future update.

```bash
keytool -genkey -v -keystore learvexa-upload.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias learvexa
```

Convert it to Base64 (copy the single-line output):
- **macOS / Linux:** `base64 -w 0 learvexa-upload.jks`
- **Windows (PowerShell):** `[Convert]::ToBase64String([IO.File]::ReadAllBytes("learvexa-upload.jks"))`

## 3. Add GitHub Repository Secrets
Open your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**, and add these 4 secrets:

| Secret Name | Value |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Base64 output from step 2 |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | `learvexa` |
| `ANDROID_KEY_PASSWORD` | Key password |

## 4. Build the Signed `.aab` on GitHub Actions
Go to **Actions → Build LEARVEXA Play Store AAB → Run workflow**.
- Set **`version_code`** (`1` for first release, then `2`, `3`, ... on every update).
- Set **`version_name`** (e.g. `1.0.0`, `1.0.1`, ...).
- Or push a version tag like `git tag v1.0.0 && git push origin v1.0.0`.
- Download the **`LEARVEXA-PlayStore-AAB`** artifact (`LEARVEXA-Release.aab`).

> If the 4 secrets are not configured yet, the workflow builds an unsigned `.aab` for inspection only. Google Play requires the signed `LEARVEXA-Release.aab`.

## 5. Store Listing Copy (Copy-Paste Ready)

**App Name (max 30 chars):**
```text
LEARVEXA - Student Study App
```

**Short Description (max 80 chars):**
```text
100% offline Focus Lock, Smart Alarm, PDF Reader, Scanner, Timetable & Wellness.
```

**Full Description (max 4000 chars):**
```text
LEARVEXA is an all-in-one, 100% offline student productivity and study companion built for distraction-free focus, daily discipline, and complete privacy.

Everything stays on your device—no account, no ads, no cloud tracking.

KEY FEATURES
• Focus Lock (3 Modes): Flexible, Dedicated, and Strict study modes with Android Screen Pinning, Quick Presets, Custom Start–End schedules, Rain Effect visual mode, 9 calming ambient sounds, 4 completion alerts, and an optional Study App Blocker.
• Smart Alarm & Sleep Hub: Exact lock-screen wake-up alarms, Power Nap timer, Wake-Up Check re-rings, custom ringtones, 17 built-in wake tones, snooze, and wake-up dismissal missions (including QR code).
• Study Plan & Daily Timetable: Plan subjects, track sessions, review Focus history, and organize your routine.
• Library Attendance: Track daily check-in/out hours and monthly study consistency.
• Offline PDF Library & Document Scanner: Scan notes with your camera, organize PDFs, and study offline even while inside Focus Lock.
• Exam Prep & Calc Speed Master: Practice calculations, mock tests, OMR sheets, and exam tracking.
• Job Utility Center & Student Health: Handy student utilities, notes, voice memos, hydration, and run/walk route tracking.
• Local Backup & Biometric App Lock: Export and restore your full data as a local JSON backup anytime, with optional fingerprint/face lock.

PRIVACY FIRST
All timetables, notes, alarms, PDFs, scanned documents, and logs remain strictly on your device. Uninstall or clear app data removes them unless you export a backup.
```

## 6. Google Play Console App Content Checklist
- **Privacy Policy URL:** Host `public/privacy-policy.html` on GitHub Pages (or your domain via HTTPS) and paste the URL into **App content → Privacy policy**.
- **Data Safety:** Select **"No, this app does not collect or share any of the required user data types"** (all data stays locally on-device).
- **Ads:** **"No, my app does not contain ads"**.
- **App Access:** **"All functionality is available without special access"** (no login required).
- **Target Audience:** Select **13+** (recommended for student apps so Google Play Families policy does not apply).
- **Content Rating:** Complete the IARC questionnaire (no violence, no gambling, no user-generated public chat).

## 7. Sensitive Permission Declarations (Copy-Paste Ready)
- **`AccessibilityService API` (`LearvexaAppBlockerService`):** *"Optional user-enabled Study App Blocker for Flexible Focus mode. Shown only after an in-app prominent disclosure and explicit consent. Detects only when a user-selected distracting app opens during an active study timer so the user is redirected back to their timer. Reads no screen text, passwords, or messages, and collects or shares zero data off-device."*
  - *(Prepare a short 30–60s screen recording showing: opening the disclosure sheet → consenting → turning on the blocker in Settings → a selected app redirecting back to the active Focus timer.)*
- **`SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM`:** *"Core smart alarm clock functionality: fires user-scheduled wake-up alarms, power naps, and wake-up check re-rings at the exact minute selected."*
- **`USE_FULL_SCREEN_INTENT`:** *"Displays the ringing alarm screen and wake-up mission directly when a scheduled alarm triggers on a locked device."*
- **`FOREGROUND_SERVICE_MEDIA_PLAYBACK`:** *"Plays scheduled alarm audio reliably and keeps active alarm controls accessible while the device screen is off or locked."*
- **`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`:** *"Optional user-enabled setting so strict morning alarms and focus timers are not delayed by aggressive OEM battery optimization."*
- **`SYSTEM_ALERT_WINDOW`:** *"Optional setting enabled by the user only during Strict Focus Lock sessions to reduce distractions while studying."*

## 8. Upload & Release Track
1. Upload `LEARVEXA-Release.aab` to **Internal testing** first and test on a real Android phone (Smart Alarm on locked screen + custom ringtone + snooze + reboot, Focus Lock + App Blocker, Document Scanner, PDF Library, Voice notes, GPS run, Biometric lock, Backup export/import).
2. For new personal Play Console accounts, run **Closed testing** with **12+ opted-in testers for 14 continuous days** before applying for Production access.
3. Also note: check Play Console's latest **Target API level** requirement on upload (the workflow currently builds with Android 15 / API 35).
