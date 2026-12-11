package dev.agentontheboard.android

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.provider.MediaStore
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max

/**
 * A proof photo: chosen in Android's photo picker, or taken with the phone's camera app (Android's own screens: the
 * app needs no permission for either). The photo is turned upright, made at most 2048 pixels on its long side and
 * saved as a new JPEG in the app's cache. Of its metadata only the time it was taken stays (the board's check
 * compares it with the day of the proof): the place, the camera and the rest are left out. Godot reads that file and
 * sends it.
 */
internal class Photos(private val context: Context) {
    companion object {
        const val MAX_SIDE = 2048
        const val QUALITY = 85
        /** The photos the app keeps for a moment: the newest few (a proof is sent at once). */
        private const val KEEP = 4
        private const val DIR = "proofs"
        private val TAKEN = Regex("""\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}""")
        private val ZONE = Regex("""[+-]\d{2}:\d{2}""")
    }

    private var cameraFile: File? = null

    private val dir: File get() = File(context.cacheDir, DIR).apply { mkdirs() }

    fun pickIntent(): Intent =
        ActivityResultContracts.PickVisualMedia().createIntent(context,
            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))

    /** The camera app's intent, with a file of this app's for the photo; null when the phone has no camera app. */
    fun cameraIntent(activity: Activity): Intent? {
        val i = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        if (i.resolveActivity(activity.packageManager) == null) return null
        val f = File(dir, "camera-${System.currentTimeMillis()}.jpg")
        cameraFile = f
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.agentoffice.photos", f)
        return i.putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    fun pickedUri(resultCode: Int, data: Intent?): Uri? =
        if (resultCode == Activity.RESULT_OK) ActivityResultContracts.PickVisualMedia().parseResult(resultCode, data) else null

    /** The camera's photo, once the camera app is done: its file, or null (cancelled, or nothing written). */
    fun cameraResult(resultCode: Int): File? {
        val f = cameraFile
        cameraFile = null
        if (f == null) return null
        if (resultCode != Activity.RESULT_OK || !f.exists() || f.length() == 0L) {
            f.delete()
            return null
        }
        return f
    }

    /** Reads the photo, turns it upright, scales it down and saves it as a new JPEG: {path, width, height, bytes}.
     *  Runs off the main thread. */
    fun prepare(source: Uri): Prepared {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(source).use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IllegalArgumentException("not a picture")
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX_SIDE) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        var bmp = resolver.openInputStream(source).use { BitmapFactory.decodeStream(it, null, opts) }
            ?: throw IllegalArgumentException("not a picture")
        val exif = resolver.openInputStream(source).use { input -> input?.let { ExifInterface(it) } }
        val turn = when (exif?.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90
            ExifInterface.ORIENTATION_ROTATE_180 -> 180
            ExifInterface.ORIENTATION_ROTATE_270 -> 270
            else -> 0
        }
        val taken = exif?.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) ?: exif?.getAttribute(ExifInterface.TAG_DATETIME)
        val takenZone = exif?.getAttribute(ExifInterface.TAG_OFFSET_TIME_ORIGINAL)
        val scale = MAX_SIDE.toFloat() / max(bmp.width, bmp.height)
        if (turn != 0 || scale < 1f) {
            val m = Matrix()
            if (scale < 1f) m.postScale(scale, scale)
            if (turn != 0) m.postRotate(turn.toFloat())
            val next = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            if (next !== bmp) bmp.recycle()
            bmp = next
        }
        val out = File(dir, "proof-${System.currentTimeMillis()}.jpg")
        FileOutputStream(out).use { bmp.compress(Bitmap.CompressFormat.JPEG, QUALITY, it) }
        if (taken != null && TAKEN.matches(taken)) {
            try {
                ExifInterface(out.absolutePath).apply {
                    setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, taken)
                    if (takenZone != null && ZONE.matches(takenZone)) setAttribute(ExifInterface.TAG_OFFSET_TIME_ORIGINAL, takenZone)
                    saveAttributes()
                }
            } catch (e: Exception) {
                // the photo goes without its time: the check then reads the day from the photo itself
            }
        }
        val w = bmp.width
        val h = bmp.height
        bmp.recycle()
        tidy(out)
        return Prepared(out.absolutePath, w, h, out.length())
    }

    /** Removes older photos (and the camera's originals): only the newest few stay. */
    private fun tidy(keep: File) {
        val files = dir.listFiles() ?: return
        files.filter { it != keep && it.name.startsWith("camera-") }.forEach { it.delete() }
        files.filter { it.name.startsWith("proof-") }.sortedByDescending { it.lastModified() }.drop(KEEP)
            .filter { it != keep }.forEach { it.delete() }
    }

    /** Removes every photo the app keeps (when the person deletes their activity, or a proof was sent). */
    fun clear() {
        dir.listFiles()?.forEach { it.delete() }
    }

    data class Prepared(val path: String, val width: Int, val height: Int, val bytes: Long)
}

/** The app's own file provider for the camera's photo (Godot's provider has another authority). */
class PhotoFileProvider : FileProvider()
