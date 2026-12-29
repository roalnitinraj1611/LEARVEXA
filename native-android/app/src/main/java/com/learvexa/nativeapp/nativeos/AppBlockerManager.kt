package com.learvexa.nativeapp.nativeos

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.learvexa.nativeapp.data.BlockableApp
import com.learvexa.nativeapp.data.PopularBlockableApps

object AppBlockerManager {
    const val ACTION_START = "com.learvexa.nativeapp.APP_BLOCKER_START"
    const val ACTION_PAUSE = "com.learvexa.nativeapp.APP_BLOCKER_PAUSE"
    const val ACTION_RESUME = "com.learvexa.nativeapp.APP_BLOCKER_RESUME"
    const val ACTION_STOP = "com.learvexa.nativeapp.APP_BLOCKER_STOP"

    const val EXTRA_PACKAGES = "blocked_packages"
    const val EXTRA_END_ELAPSED_MS = "end_elapsed_ms"
    const val EXTRA_SUBJECT = "subject_label"

    fun hasUsageAccess(context: Context): Boolean {
        return try {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
                ?: return false
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    fun hasOverlayPermission(context: Context): Boolean {
        return try {
            Settings.canDrawOverlays(context)
        } catch (_: Exception) {
            false
        }
    }

    fun canBlockApps(context: Context): Boolean {
        return hasUsageAccess(context) && hasOverlayPermission(context)
    }

    fun openUsageAccessSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            runCatching {
                context.startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.parse("package:${context.packageName}")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
            }
        }
    }

    fun openOverlaySettings(context: Context) {
        try {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            runCatching {
                context.startActivity(
                    Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                )
            }
        }
    }

    fun start(
        context: Context,
        blockedPackages: Set<String>,
        endElapsedMs: Long,
        subjectLabel: String
    ) {
        if (blockedPackages.isEmpty() || !canBlockApps(context)) return
        val filtered = blockedPackages.filter {
            it.isNotBlank() &&
                it != context.packageName &&
                it != "com.android.settings" &&
                it != "com.android.systemui"
        }
        if (filtered.isEmpty()) return

        val intent = Intent(context, AppBlockerService::class.java).apply {
            action = ACTION_START
            putStringArrayListExtra(EXTRA_PACKAGES, ArrayList(filtered))
            putExtra(EXTRA_END_ELAPSED_MS, endElapsedMs)
            putExtra(EXTRA_SUBJECT, subjectLabel)
        }
        runCatching {
            ContextCompat.startForegroundService(context, intent)
        }
    }

    fun setPaused(context: Context, paused: Boolean, newEndElapsedMs: Long = 0L) {
        val intent = Intent(context, AppBlockerService::class.java).apply {
            action = if (paused) ACTION_PAUSE else ACTION_RESUME
            if (!paused && newEndElapsedMs > 0L) {
                putExtra(EXTRA_END_ELAPSED_MS, newEndElapsedMs)
            }
        }
        runCatching { context.startService(intent) }
    }

    fun stop(context: Context) {
        runCatching {
            context.stopService(Intent(context, AppBlockerService::class.java))
        }
    }

    /**
     * Merges popular distracting presets with any installed launcher apps visible via <queries>.
     */
    fun loadSelectableApps(context: Context): List<BlockableApp> {
        val byPackage = LinkedHashMap<String, BlockableApp>()
        PopularBlockableApps.forEach { byPackage[it.packageName] = it }

        val pm = context.packageManager
        val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = runCatching {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(launcherIntent, 0)
        }.getOrDefault(emptyList())

        val selfPkg = context.packageName
        resolved.forEach { info ->
            val pkg = info.activityInfo?.packageName ?: return@forEach
            if (pkg == selfPkg || pkg == "com.android.settings" || pkg == "com.android.systemui") return@forEach
            if (!byPackage.containsKey(pkg)) {
                val appLabel = runCatching { info.loadLabel(pm).toString() }.getOrDefault(pkg)
                if (appLabel.isNotBlank()) {
                    byPackage[pkg] = BlockableApp(pkg, appLabel, "Installed")
                }
            }
        }

        val popularOrder = PopularBlockableApps.mapIndexed { idx, app -> app.packageName to idx }.toMap()
        return byPackage.values.sortedWith(
            compareBy<BlockableApp> { popularOrder[it.packageName] ?: 999 }
                .thenBy { it.label.lowercase() }
        )
    }

    fun labelForPackage(context: Context, packageName: String): String {
        PopularBlockableApps.firstOrNull { it.packageName == packageName }?.let { return it.label }
        return runCatching {
            val pm = context.packageManager
            @Suppress("DEPRECATION")
            val appInfo = pm.getApplicationInfo(packageName, 0)
            pm.getApplicationLabel(appInfo).toString()
        }.getOrDefault(packageName.substringAfterLast('.'))
    }
}
