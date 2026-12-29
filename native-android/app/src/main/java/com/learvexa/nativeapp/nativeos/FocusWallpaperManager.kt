package com.learvexa.nativeapp.nativeos

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import com.learvexa.nativeapp.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max
import kotlin.math.roundToInt

const val CUSTOM_WALLPAPER_ID = "custom"
const val DEFAULT_WALLPAPER_ID = "default"
const val NO_WALLPAPER_ID = "none"

data class FocusWallpaperPreset(
    val id: String,
    val label: String,
    @DrawableRes val drawableRes: Int,
    val portraitBiasY: Float = -0.10f,
    val landscapeBiasY: Float = -0.18f
)

object FocusWallpaperManager {
    private const val MAX_CUSTOM_EDGE_PX = 1920
    private const val THUMB_EDGE_PX = 280
    private const val MAX_FULL_CACHE_ENTRIES = 3
    private const val CUSTOM_FILE_NAME = "focus_custom_wallpaper.webp"

    val Presets: List<FocusWallpaperPreset> = listOf(
        FocusWallpaperPreset("default", "Mossy Rain", R.drawable.focus_bg_default, -0.06f, -0.18f),
        FocusWallpaperPreset("crystal_wave", "Crystal Wave", R.drawable.focus_bg_crystal_wave, 0.0f, 0.0f),
        FocusWallpaperPreset("cobalt_gold", "Cobalt Gold", R.drawable.focus_bg_cobalt_gold, 0.0f, 0.0f),
        FocusWallpaperPreset("sakura_zen", "Sakura Zen", R.drawable.focus_bg_sakura_zen, -0.04f, -0.08f),
        FocusWallpaperPreset("emerald_calm", "Emerald Calm", R.drawable.focus_bg_emerald_calm, 0.0f, 0.0f),
        FocusWallpaperPreset("sunlit_forest", "Sunlit Forest", R.drawable.focus_bg_sunlit_forest, -0.06f, -0.10f),
        FocusWallpaperPreset("lake_sunrise", "Lake Sunrise", R.drawable.focus_bg_lake_sunrise, 0.0f, -0.06f),
        FocusWallpaperPreset("rain_leaves", "Rain Leaves", R.drawable.focus_bg_rain_leaves, 0.0f, 0.0f)
    )

    private val fullCacheLock = Any()
    private val fullCache = object : LinkedHashMap<String, ImageBitmap>(4, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, ImageBitmap>?): Boolean {
            return size > MAX_FULL_CACHE_ENTRIES
        }
    }
    private val thumbCache = ConcurrentHashMap<String, ImageBitmap>()

    fun findPreset(id: String): FocusWallpaperPreset {
        return Presets.firstOrNull { it.id == id } ?: Presets.first()
    }

    fun cacheKeyFor(wallpaperId: String, customPath: String?): String {
        if (wallpaperId == CUSTOM_WALLPAPER_ID && !customPath.isNullOrBlank()) {
            val file = File(customPath)
            if (file.exists() && file.length() > 0L) {
                return "custom:${file.absolutePath}:${file.lastModified()}"
            }
        }
        return "preset:${findPreset(wallpaperId).id}"
    }

    fun getCachedFullSync(wallpaperId: String, customPath: String?): ImageBitmap? {
        if (wallpaperId == NO_WALLPAPER_ID) return null
        val key = cacheKeyFor(wallpaperId, customPath)
        synchronized(fullCacheLock) {
            return fullCache[key]
        }
    }

    fun getCachedThumbSync(key: String): ImageBitmap? = thumbCache[key]

    suspend fun loadFullWallpaper(
        context: Context,
        wallpaperId: String,
        customPath: String?
    ): ImageBitmap? {
        if (wallpaperId == NO_WALLPAPER_ID) return null
        val key = cacheKeyFor(wallpaperId, customPath)
        synchronized(fullCacheLock) {
            fullCache[key]?.let { return it }
        }

        val appContext = context.applicationContext
        val decoded: ImageBitmap? = withContext(Dispatchers.IO) {
            try {
                if (wallpaperId == CUSTOM_WALLPAPER_ID && !customPath.isNullOrBlank()) {
                    val file = File(customPath)
                    if (file.exists() && file.length() > 0L) {
                        decodeFileSampled(file, MAX_CUSTOM_EDGE_PX)?.asImageBitmap()
                    } else {
                        decodePresetResource(appContext, findPreset(DEFAULT_WALLPAPER_ID).drawableRes)?.asImageBitmap()
                    }
                } else {
                    val preset = findPreset(wallpaperId)
                    decodePresetResource(appContext, preset.drawableRes)?.asImageBitmap()
                }
            } catch (_: Throwable) {
                null
            }
        }

        if (decoded != null) {
            synchronized(fullCacheLock) {
                fullCache[key] = decoded
            }
        }
        return decoded
    }

    suspend fun loadPresetThumbnail(
        context: Context,
        preset: FocusWallpaperPreset
    ): ImageBitmap? {
        val key = "preset:${preset.id}"
        thumbCache[key]?.let { return it }

        val appContext = context.applicationContext
        val decoded = withContext(Dispatchers.IO) {
            try {
                decodeResourceSampled(appContext, preset.drawableRes, THUMB_EDGE_PX)?.asImageBitmap()
            } catch (_: Throwable) {
                null
            }
        }
        if (decoded != null) {
            thumbCache[key] = decoded
        }
        return decoded
    }

    suspend fun loadCustomThumbnail(customPath: String?): ImageBitmap? {
        if (customPath.isNullOrBlank()) return null
        val file = File(customPath)
        if (!file.exists() || file.length() == 0L) return null
        val key = "custom:${file.absolutePath}:${file.lastModified()}"
        thumbCache[key]?.let { return it }

        val decoded = withContext(Dispatchers.IO) {
            try {
                decodeFileSampled(file, THUMB_EDGE_PX)?.asImageBitmap()
            } catch (_: Throwable) {
                null
            }
        }
        if (decoded != null) {
            thumbCache[key] = decoded
        }
        return decoded
    }

    suspend fun saveCustomWallpaper(context: Context, sourceUri: Uri): String? {
        val appContext = context.applicationContext
        return withContext(Dispatchers.IO) {
            var working: Bitmap? = null
            var cachedInMemory = false
            try {
                val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                appContext.contentResolver.openInputStream(sourceUri)?.use { stream ->
                    BitmapFactory.decodeStream(stream, null, boundsOpts)
                }
                if (boundsOpts.outWidth <= 0 || boundsOpts.outHeight <= 0) return@withContext null

                val decodeOpts = BitmapFactory.Options().apply {
                    inSampleSize = calculateInSampleSize(
                        boundsOpts.outWidth,
                        boundsOpts.outHeight,
                        MAX_CUSTOM_EDGE_PX,
                        MAX_CUSTOM_EDGE_PX
                    )
                    inPreferredConfig = Bitmap.Config.ARGB_8888
                    inScaled = false
                }
                working = appContext.contentResolver.openInputStream(sourceUri)?.use { stream ->
                    BitmapFactory.decodeStream(stream, null, decodeOpts)
                }
                var current = working ?: return@withContext null

                // Honor EXIF orientation so portrait photos never appear sideways
                val rotationDegrees = readExifRotation(appContext, sourceUri)
                if (rotationDegrees != 0f) {
                    val matrix = Matrix().apply { postRotate(rotationDegrees) }
                    val rotated = Bitmap.createBitmap(
                        current, 0, 0, current.width, current.height, matrix, true
                    )
                    if (rotated !== current) {
                        current.recycle()
                        current = rotated
                        working = rotated
                    }
                }

                // Downscale longest edge cleanly to <= MAX_CUSTOM_EDGE_PX for crisp fast rendering
                val longest = max(current.width, current.height)
                if (longest > MAX_CUSTOM_EDGE_PX) {
                    val ratio = MAX_CUSTOM_EDGE_PX.toFloat() / longest.toFloat()
                    val targetW = (current.width * ratio).roundToInt().coerceAtLeast(1)
                    val targetH = (current.height * ratio).roundToInt().coerceAtLeast(1)
                    val scaled = Bitmap.createScaledBitmap(current, targetW, targetH, true)
                    if (scaled !== current) {
                        current.recycle()
                        current = scaled
                        working = scaled
                    }
                }

                val outFile = File(appContext.filesDir, CUSTOM_FILE_NAME)
                val tempFile = File(appContext.filesDir, "$CUSTOM_FILE_NAME.tmp")
                val compressFormat = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Bitmap.CompressFormat.WEBP_LOSSY
                } else {
                    @Suppress("DEPRECATION")
                    Bitmap.CompressFormat.WEBP
                }
                FileOutputStream(tempFile).use { fos ->
                    current.compress(compressFormat, 84, fos)
                }
                if (outFile.exists()) outFile.delete()
                if (!tempFile.renameTo(outFile)) {
                    tempFile.copyTo(outFile, overwrite = true)
                    tempFile.delete()
                }

                // Evict stale custom cache entries & store newly decoded bitmap directly (zero double decode)
                evictCustomEntries()
                val newKey = "custom:${outFile.absolutePath}:${outFile.lastModified()}"
                val fullImage = current.asImageBitmap()
                synchronized(fullCacheLock) {
                    fullCache[newKey] = fullImage
                }
                cachedInMemory = true

                // Prepare lightweight thumbnail right away for instant gallery preview
                val thumbScale = THUMB_EDGE_PX.toFloat() / max(current.width, current.height).coerceAtLeast(1).toFloat()
                if (thumbScale < 1f) {
                    val tw = (current.width * thumbScale).roundToInt().coerceAtLeast(1)
                    val th = (current.height * thumbScale).roundToInt().coerceAtLeast(1)
                    thumbCache[newKey] = Bitmap.createScaledBitmap(current, tw, th, true).asImageBitmap()
                } else {
                    thumbCache[newKey] = fullImage
                }

                outFile.absolutePath
            } catch (_: Throwable) {
                if (!cachedInMemory) {
                    working?.let { if (!it.isRecycled) it.recycle() }
                }
                null
            }
        }
    }

    fun clearCustomWallpaper(context: Context, customPath: String?) {
        evictCustomEntries()
        runCatching {
            val defaultFile = File(context.applicationContext.filesDir, CUSTOM_FILE_NAME)
            if (defaultFile.exists()) defaultFile.delete()
            if (!customPath.isNullOrBlank()) {
                val given = File(customPath)
                if (given.exists() && given.canonicalPath.startsWith(context.applicationContext.filesDir.canonicalPath)) {
                    given.delete()
                }
            }
        }
    }

    private fun evictCustomEntries() {
        synchronized(fullCacheLock) {
            val it = fullCache.keys.iterator()
            while (it.hasNext()) {
                if (it.next().startsWith("custom:")) it.remove()
            }
        }
        val thumbIt = thumbCache.keys.iterator()
        while (thumbIt.hasNext()) {
            if (thumbIt.next().startsWith("custom:")) thumbIt.remove()
        }
    }

    private fun readExifRotation(context: Context, uri: Uri): Float {
        return runCatching {
            context.contentResolver.openInputStream(uri)?.use { stream ->
                when (ExifInterface(stream).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL
                )) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        }.getOrDefault(0f)
    }

    private fun decodePresetResource(context: Context, @DrawableRes resId: Int): Bitmap? {
        val opts = BitmapFactory.Options().apply {
            inPreferredConfig = Bitmap.Config.ARGB_8888
            inScaled = false
        }
        return BitmapFactory.decodeResource(context.resources, resId, opts)
    }

    private fun decodeResourceSampled(context: Context, @DrawableRes resId: Int, maxEdgePx: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply {
            inJustDecodeBounds = true
            inScaled = false
        }
        BitmapFactory.decodeResource(context.resources, resId, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        val opts = BitmapFactory.Options().apply {
            inSampleSize = calculateInSampleSize(bounds.outWidth, bounds.outHeight, maxEdgePx, maxEdgePx)
            inPreferredConfig = Bitmap.Config.RGB_565
            inScaled = false
        }
        return BitmapFactory.decodeResource(context.resources, resId, opts)
    }

    private fun decodeFileSampled(file: File, maxEdgePx: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        val opts = BitmapFactory.Options().apply {
            inSampleSize = calculateInSampleSize(bounds.outWidth, bounds.outHeight, maxEdgePx, maxEdgePx)
            inPreferredConfig = if (maxEdgePx <= THUMB_EDGE_PX) Bitmap.Config.RGB_565 else Bitmap.Config.ARGB_8888
            inScaled = false
        }
        return BitmapFactory.decodeFile(file.absolutePath, opts)
    }

    private fun calculateInSampleSize(width: Int, height: Int, reqWidth: Int, reqHeight: Int): Int {
        var inSampleSize = 1
        if (reqWidth <= 0 || reqHeight <= 0) return 1
        if (height > reqHeight || width > reqWidth) {
            val halfHeight = height / 2
            val halfWidth = width / 2
            while (halfHeight / inSampleSize >= reqHeight && halfWidth / inSampleSize >= reqWidth) {
                inSampleSize *= 2
            }
        }
        return inSampleSize.coerceAtLeast(1)
    }
}
