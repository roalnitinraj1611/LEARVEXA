package com.focusstudy.feature.focus

import android.app.Activity
import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent

data class KioskCompatibilityState(
    val isDeviceOwner: Boolean,
    val isLockTaskPermitted: Boolean,
    val androidApiLevel: Int,
    val statusExplanation: String
)

class FocusDeviceAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
    }
}

/**
 * Dedicated Device Kiosk integration via supported Android DevicePolicyManager
 * and Lock Task APIs.
 *
 * IMPORTANT:
 * - A normal APK cannot self-elevate to Device Owner.
 * - True Lock Task without user confirmation requires Managed Provisioning
 *   or ADB provisioning on an unmanaged device:
 *   `adb shell dpm set-device-owner com.focusstudy.app/com.focusstudy.feature.focus.FocusDeviceAdminReceiver`
 * - Emergency calling and system recovery paths are NEVER suppressed.
 */
class KioskDevicePolicyManager(private val context: Context) {

    private val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val adminComponent = ComponentName(context, FocusDeviceAdminReceiver::class.java)

    fun inspectCompatibility(): KioskCompatibilityState {
        val isOwner = dpm.isDeviceOwnerApp(context.packageName)
        val lockTaskPermitted = isOwner && dpm.isLockTaskPermitted(context.packageName)
        val explanation = when {
            lockTaskPermitted -> "Device provisioned as Dedicated Device. Full Lock Task mode ready."
            isOwner -> "Device Owner active. Call configureLockTaskPackages() before starting session."
            else -> "Standard user device. Dedicated Kiosk is unavailable without Device Owner provisioning; screen pinning fallback or Normal/Strict mode will be used."
        }
        return KioskCompatibilityState(
            isDeviceOwner = isOwner,
            isLockTaskPermitted = lockTaskPermitted,
            androidApiLevel = android.os.Build.VERSION.SDK_INT,
            statusExplanation = explanation
        )
    }

    fun configureDedicatedPackages(): Boolean {
        if (!dpm.isDeviceOwnerApp(context.packageName)) return false
        // Explicitly allow phone dialer / emergency dialer alongside Focus Study
        dpm.setLockTaskPackages(adminComponent, arrayOf(context.packageName, "com.android.dialer"))
        return true
    }

    fun startFocusLockTask(activity: Activity): Boolean {
        return try {
            activity.startLockTask()
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun safeStopFocusLockTask(activity: Activity) {
        try {
            activity.stopLockTask()
        } catch (_: IllegalStateException) {
            // Activity was not in lock task mode
        }
    }
}
