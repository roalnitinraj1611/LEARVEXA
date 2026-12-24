# LEARVEXA — Google Play Store Release Guide

Follow these steps to build a signed Release `.aab` bundle and publish LEARVEXA on Google Play Console.

## 1. Generate Your Upload Keystore (Run Once on Your PC)
Keep this `.jks` file and passwords safely backed up—you need them for every future update.

```bash
keytool -genkey -v -keystore learvexa-upload.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias learvexa
```

Convert it to Base64 (copy the single-line output):
- **macOS / Linux:** `base64 -w 0 learvexa-upload.jks`
- **Windows (PowerShell):** `[Convert]::ToBase64String([IO.File]::ReadAllBytes("learvexa-upload.jks"))`

## 2. Add GitHub Repository Secrets
Open your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**, and add these 4 secrets:

| Secret Name | Value |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Base64 output from step 1 |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | `learvexa` |
| `ANDROID_KEY_PASSWORD` | Key password |

## 3. Build the Signed `.aab` on GitHub Actions
Go to **Actions → Build LEARVEXA Play Store AAB → Run workflow** (or push a version tag like `git tag v2.0.0 && git push origin v2.0.0`).
Download the **`LEARVEXA-PlayStore-AAB`** artifact (`LEARVEXA-Release.aab`).

> If the 4 secrets are not configured yet, the workflow still builds an unsigned `.aab` for inspection so you can verify everything compiles.

## 4. Google Play Console Checklist
- **Privacy Policy URL:** Host `/public/privacy-policy.html` (e.g. GitHub Pages or your site URL `/privacy-policy.html`) and paste it into **App content → Privacy policy**.
- **Data Safety:** Select **"No, this app does not collect or share any of the required user data types"** (everything is stored locally on-device).
- **Ads & Login:** Select **"No ads"** and **"All functionality is available without special access"**.
- **Store Listing Assets:**
  - App icon: `512 × 512 px` PNG
  - Feature graphic: `1024 × 500 px` PNG
  - Phone screenshots: at least 2 (recommended 4–6 covering Smart Alarm, Sleep/Power Nap, Focus Lock, Timetable, Wellness)

## 5. Sensitive Permission Declarations (Copy-Paste Ready)
- **`SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM`:** *"Core smart alarm clock functionality: fires user-scheduled wake-up alarms, power naps, and wake-up check re-rings at the exact minute selected."*
- **`USE_FULL_SCREEN_INTENT`:** *"Displays the ringing alarm screen and wake-up mission directly when a scheduled alarm triggers on a locked device."*
- **`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`:** *"Optional user-enabled setting so strict morning alarms and focus timers are not delayed by aggressive OEM battery killers."*
- **`SYSTEM_ALERT_WINDOW`:** *"Optional setting enabled by the user only during Strict Focus Lock sessions to reduce distractions while studying."*

## 6. First Upload Track
Upload `LEARVEXA-Release.aab` to **Internal testing** or **Closed testing** first (new personal Play Console accounts require 12+ testers opted in for 14 days before applying for Production access).
