package dev.agentontheboard.android

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.browser.customtabs.CustomTabsIntent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.godotengine.godot.Godot
import org.godotengine.godot.plugin.GodotPlugin
import org.godotengine.godot.plugin.SignalInfo
import org.godotengine.godot.plugin.UsedByGodot
import java.io.File
import java.time.Instant
import java.time.ZoneId

/**
 * The app's Android plugin (singleton "AgentOfficeAndroid"; client/app/phone/phone_kit.gd calls it):
 * - Health Connect: whether the phone has it, the permission screen, and the daily summaries (HealthReader,
 *   ActivityDays). Only when the person opens or syncs: no work in the background.
 * - Proof photos: Android's photo picker and the camera app (Photos).
 * - Custom Tabs: a sign-in page opens over the app, and comes back to it.
 * - Links: the link that opened the app (an invite, or the sign-in coming back), read once with takeLink().
 * - Back with nothing open in the app: toBackground() puts the app in the background.
 * - The start page: the app's face on its dark blue over the engine's view, until the app runs.
 * - The engine's file of finished render pipelines: mended before the engine reads it (PipelineCache).
 * A call that answers later takes a request id and answers with the signal "answer" (id, JSON text). Health Connect's
 * calls answer {ok: false, error: <code>} when they fail: not_allowed, unavailable (no Health Connect on this phone),
 * no_screen (its screen did not open) or failed (it did not answer). The app has the words for people; the details
 * go to the log (tag AgentOfficeAndroid).
 */
@Suppress("unused")
class AgentOfficePlugin(godot: Godot) : GodotPlugin(godot) {
    companion object {
        private const val TAG = "AgentOfficeAndroid"
        private const val REQ_HEALTH = 0x4a01
        private const val REQ_PICK = 0x4a02
        private const val REQ_CAMERA = 0x4a03
        private val LINK_ACTIONS = setOf(Intent.ACTION_VIEW)
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val health by lazy { HealthReader(activity!!.applicationContext) }
    private val photos by lazy { Photos(activity!!.applicationContext) }
    private var healthId = ""
    private var photoId = ""

    @Volatile private var takenIntent: Intent? = null

    init {
        // now: Godot makes its plugins before it starts its renderer, which reads these files
        PipelineCache.mend(File(godot.context.filesDir, "vulkan")).forEach { Log.i(TAG, "mended $it") }
    }

    override fun getPluginName() = "AgentOfficeAndroid"

    override fun getPluginSignals(): Set<SignalInfo> =
        setOf(SignalInfo("answer", String::class.java, String::class.java))

    override fun onMainDestroy() {
        scope.cancel()
    }

    // --- the start page ----------------------------------------------------------------------------------------

    private var startPage: View? = null

    /** The start page over the engine's view: the same picture as Android's own start page (the export's settings),
     *  in the same place. Android takes its page away as soon as the app has a window, and the engine's view is black
     *  from then until the renderer and the app are ready, which takes some seconds. (Godot can hold Android's page
     *  instead: splash_screen/disable_godot_boot_splash. Until it goes the app has no window, and a Back in that time
     *  makes Android say after five seconds that the app isn't responding.) */
    override fun onMainCreate(activity: Activity?): View? {
        if (activity == null) return null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Android fades its own page's face out first: over the same face that looks like a blink. Away with it at once
            activity.splashScreen.setOnExitAnimationListener { it.remove() }
        }
        val face = ImageView(activity).apply { setImageResource(R.drawable.agent_office_start_page) }
        val asLargeAsItIs = ViewGroup.LayoutParams.WRAP_CONTENT
        startPage = FrameLayout(activity).apply {
            setBackgroundColor(Color.parseColor("#0a0f1e"))
            isClickable = true   // a tap on the page presses nothing in the app behind it
            addView(face, FrameLayout.LayoutParams(asLargeAsItIs, asLargeAsItIs, Gravity.CENTER))
        }
        return startPage
    }

    /** The app's first screen stands: the page goes. (Until that screen is drawn the engine shows the same dark blue.) */
    override fun onGodotMainLoopStarted() = runOnHostThread {
        val page = startPage ?: return@runOnHostThread
        startPage = null
        page.animate().alpha(0f).setStartDelay(100).setDuration(200).withEndAction {
            (page.parent as? ViewGroup)?.removeView(page)
        }
    }

    private fun answer(id: String, json: String) = emitSignal("answer", id, json)

    private fun fail(id: String, error: String) = answer(id, Json.obj("ok" to false, "error" to error))

    // --- the plugin itself -------------------------------------------------------------------------------------

    /** The plugin's version (the app checks that it has the one it was built with). */
    @UsedByGodot
    fun version(): Int = 2

    /** The app's package name (its sign-in return address is "<package>:/oauth/callback"). */
    @UsedByGodot
    fun packageName(): String = activity?.packageName ?: ""

    /** Puts the app in the background as it is, as Android does with other apps on Back: Godot takes every Back itself,
     *  so Android never does it for this app. Its process goes on, and opening the app brings it back. */
    @UsedByGodot
    fun toBackground(): Boolean {
        val act = activity ?: return false
        act.runOnUiThread { act.moveTaskToBack(true) }
        return true
    }

    // --- links -------------------------------------------------------------------------------------------------

    /** The link the app was last opened with, once: "" when there is none, or it was taken already. Godot asks at
     *  its start and each time the app comes back to the front (a link opens the app that runs: onNewIntent, which
     *  makes it the activity's intent). */
    @UsedByGodot
    fun takeLink(): String {
        val i = activity?.intent ?: return ""
        if (i === takenIntent) return ""
        takenIntent = i
        if (i.action !in LINK_ACTIONS) return ""
        val data = i.dataString ?: return ""
        // the whole link, as the browser gave it; GDScript checks it (InviteLink.parse, OidcClient)
        return if (data.length <= 8192) data else ""
    }

    // --- Custom Tabs -------------------------------------------------------------------------------------------

    /** Opens a web page over the app in a Custom Tab (the browser's own tab, which shares its sign-ins), or in the
     *  browser when no browser offers Custom Tabs. Only https, and http on this phone (tests). */
    @UsedByGodot
    fun openTab(url: String): Boolean {
        val act = activity ?: return false
        val uri = Uri.parse(url)
        val local = uri.scheme == "http" && (uri.host == "127.0.0.1" || uri.host == "localhost")
        if (uri.scheme != "https" && !local) return false
        act.runOnUiThread {
            try {
                CustomTabsIntent.Builder().setShowTitle(true).setUrlBarHidingEnabled(false).build().launchUrl(act, uri)
            } catch (e: ActivityNotFoundException) {
                try {
                    act.startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
                } catch (e2: ActivityNotFoundException) {
                    Log.w(TAG, "no browser for the sign-in page")
                }
            }
        }
        return true
    }

    // --- Health Connect ----------------------------------------------------------------------------------------

    /** {status: available|update|unavailable, granted: [...], wanted: [...], intensity: bool}. */
    @UsedByGodot
    fun healthStatus(id: String) {
        scope.launch {
            try {
                val status = health.status()
                val granted = if (status == "available") health.granted() else emptySet()
                answer(id, Json.obj("ok" to true, "status" to status, "granted" to granted.toList(),
                    "wanted" to health.wanted().toList(), "intensity" to health.intensitySupported()))
            } catch (e: Exception) {
                Log.w(TAG, "Health Connect status", e)
                fail(id, "failed")
            }
        }
    }

    /**
     * Health Connect's own permission screen, for what the app reads. Answers like healthStatus when it closes.
     * - Android 14 and later: Health Connect is part of Android, and its screen opens through Android's permission
     *   request (the answer comes to onMainRequestPermissionsResult). The client library's contract is no intent
     *   there: only androidx's result launcher knows its action, so startActivityForResult finds no screen.
     * - Android 13 and earlier: Health Connect is an app of its own, and the contract's intent opens its screen.
     * What the person allowed before (here or in Health Connect itself) stays, and the screen asks only for the rest:
     * when all is allowed already, it answers at once without a screen.
     */
    @UsedByGodot
    fun healthAsk(id: String) {
        val act = activity ?: return fail(id, "no_screen")
        if (health.status() != "available") return fail(id, "unavailable")
        val wanted = health.wanted()
        act.runOnUiThread {
            val before = healthId
            healthId = id
            if (before.isNotEmpty()) healthStatus(before)   // an older ask that never came back: answer it now
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    act.requestPermissions(wanted.toTypedArray(), REQ_HEALTH)
                } else {
                    act.startActivityForResult(health.requestContract().createIntent(act, wanted), REQ_HEALTH)
                }
            } catch (e: ActivityNotFoundException) {
                Log.w(TAG, "Health Connect's permission screen", e)
                healthId = ""
                fail(id, "no_screen")
            }
        }
    }

    /** The daily summaries of the last `days` days, in the world's time zone `zoneName` (an IANA name; the phone's own
     *  when it is not one): {ok, zone, days: [...], granted: [...], intensity}. */
    @UsedByGodot
    fun healthRead(id: String, days: Int, zoneName: String) {
        scope.launch {
            try {
                val zone = try {
                    if (zoneName.isBlank()) ZoneId.systemDefault() else ZoneId.of(zoneName)
                } catch (e: Exception) {
                    ZoneId.systemDefault()
                }
                val r = health.read(days, zone, Instant.now())
                if (HealthReader.READ_EXERCISE !in r.granted) {
                    fail(id, "not_allowed")
                    return@launch
                }
                answer(id, Json.obj("ok" to true, "zone" to zone.id, "days" to Json.Raw(ActivityDays.toJson(r.days)),
                    "granted" to r.granted.toList(), "intensity" to r.intensity))
            } catch (e: SecurityException) {
                fail(id, "not_allowed")
            } catch (e: Exception) {
                Log.w(TAG, "Health Connect read", e)
                fail(id, "failed")
            }
        }
    }

    /** Takes back the app's Health Connect permissions (Android applies it when the app's process ends). */
    @UsedByGodot
    fun healthStop(id: String) {
        scope.launch {
            try {
                health.revokeAll()
                answer(id, Json.obj("ok" to true))
            } catch (e: Exception) {
                Log.w(TAG, "Health Connect stop", e)
                fail(id, "failed")
            }
        }
    }

    /** Opens the app's page in Health Connect (or Health Connect's store page when it must be installed first). */
    @UsedByGodot
    fun healthSettings(): Boolean {
        val act = activity ?: return false
        val intent = if (health.status() == "update") health.storeIntent() else health.settingsIntent()
        act.runOnUiThread {
            try {
                act.startActivity(intent)
            } catch (e: ActivityNotFoundException) {
                Log.w(TAG, "no Health Connect screen")
            }
        }
        return true
    }

    // --- proof photos ------------------------------------------------------------------------------------------

    /** Android's photo picker ("gallery") or the camera app ("camera"). Answers {ok, path, width, height, bytes}, or
     *  {ok: false, error: "cancelled" | why}. */
    @UsedByGodot
    fun photo(id: String, source: String) {
        val act = activity ?: return fail(id, "The photo screen did not open.")
        photoId = id
        act.runOnUiThread {
            try {
                if (source == "camera") {
                    val i = photos.cameraIntent(act)
                    if (i == null) {
                        photoId = ""
                        fail(id, "This phone has no camera app.")
                    } else {
                        act.startActivityForResult(i, REQ_CAMERA)
                    }
                } else {
                    act.startActivityForResult(photos.pickIntent(), REQ_PICK)
                }
            } catch (e: ActivityNotFoundException) {
                photoId = ""
                fail(id, "The photo screen did not open.")
            }
        }
    }

    /** Removes the photos the app keeps in its cache. */
    @UsedByGodot
    fun photosClear() {
        scope.launch { photos.clear() }
    }

    // --- results from Android's screens ------------------------------------------------------------------------

    /** Health Connect's screen closed: ask Health Connect what holds now (the screen's own answer can be partial). */
    private fun healthAnswered() {
        val id = healthId
        healthId = ""
        if (id.isNotEmpty()) healthStatus(id)
    }

    /** Android 14 and later: the answer to the permission request (healthAsk). */
    override fun onMainRequestPermissionsResult(requestCode: Int, permissions: Array<String>?, grantResults: IntArray?) {
        if (requestCode == REQ_HEALTH) healthAnswered()
    }

    override fun onMainActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        when (requestCode) {
            REQ_HEALTH -> healthAnswered()   // Android 13 and earlier
            REQ_PICK, REQ_CAMERA -> {
                val id = photoId
                photoId = ""
                if (id.isEmpty()) return
                val uri: Uri? = if (requestCode == REQ_PICK) photos.pickedUri(resultCode, data)
                else photos.cameraResult(resultCode)?.let { Uri.fromFile(it) }
                if (uri == null) return fail(id, "cancelled")
                scope.launch(Dispatchers.IO) {
                    try {
                        val p = photos.prepare(uri)
                        answer(id, Json.obj("ok" to true, "path" to p.path, "width" to p.width, "height" to p.height,
                            "bytes" to p.bytes, "source" to if (requestCode == REQ_PICK) "gallery" else "camera"))
                    } catch (e: Exception) {
                        Log.w(TAG, "photo", e)
                        fail(id, "This photo could not be read. Try another one.")
                    }
                }
            }
        }
    }
}
