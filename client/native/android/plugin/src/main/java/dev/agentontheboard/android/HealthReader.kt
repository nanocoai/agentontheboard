package dev.agentontheboard.android

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.ActivityIntensityRecord
import android.net.Uri
import android.os.Build
import android.os.OutcomeReceiver
import android.os.ext.SdkExtensions
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSegment
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.suspendCancellableCoroutine
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.Executors
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * What the app reads from Health Connect: exercise sessions (with their distance and average heart rate when the
 * person allows those), and, where the phone's Health Connect has it, activity intensity (the minutes of moderate
 * and vigorous effort). Read only; nothing is written. ActivityDays turns them into daily summaries.
 */
internal class HealthReader(private val context: Context) {
    companion object {
        const val PROVIDER = "com.google.android.apps.healthdata"
        val READ_EXERCISE = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
        val READ_DISTANCE = HealthPermission.getReadPermission(DistanceRecord::class)
        val READ_HEART_RATE = HealthPermission.getReadPermission(HeartRateRecord::class)
        /** Android 14 and later, with Health Connect's module at extension level 16 or later. */
        const val READ_INTENSITY = "android.permission.health.READ_ACTIVITY_INTENSITY"
        private const val PAGE = 1000
        private const val MAX_PAGES = 20
        private val PAUSES = setOf(ExerciseSegment.EXERCISE_SEGMENT_TYPE_PAUSE, ExerciseSegment.EXERCISE_SEGMENT_TYPE_REST)
    }

    /** available, update (Health Connect must be installed or updated: open its store page), or unavailable. */
    fun status(): String = when (HealthConnectClient.getSdkStatus(context, PROVIDER)) {
        HealthConnectClient.SDK_AVAILABLE -> "available"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
        else -> "unavailable"
    }

    /** Whether this phone's Health Connect has activity intensity. */
    fun intensitySupported(): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
            SdkExtensions.getExtensionVersion(Build.VERSION_CODES.UPSIDE_DOWN_CAKE) >= 16

    /** The permissions the app asks for: exercise is the one it needs; the others add detail. */
    fun wanted(): Set<String> {
        val w = linkedSetOf(READ_EXERCISE, READ_DISTANCE, READ_HEART_RATE)
        if (intensitySupported()) w += READ_INTENSITY
        return w
    }

    private val client: HealthConnectClient by lazy { HealthConnectClient.getOrCreate(context, PROVIDER) }

    fun requestContract() = PermissionController.createRequestPermissionResultContract(PROVIDER)

    suspend fun granted(): Set<String> {
        val g = client.permissionController.getGrantedPermissions().toMutableSet()
        // the client library does not know this newer permission: the system does
        if (intensitySupported() && context.checkSelfPermission(READ_INTENSITY) == PackageManager.PERMISSION_GRANTED) {
            g += READ_INTENSITY
        }
        return g.intersect(wanted())
    }

    /** Takes back every Health Connect permission of the app. Android applies it once the app's process ends; the app
     *  stops reading at once. */
    suspend fun revokeAll() {
        client.permissionController.revokeAllPermissions()
    }

    /** Where the person sees and changes what the app may read: the app's page in Health Connect (Android 14 and
     *  later), else Health Connect's settings. */
    fun settingsIntent(): Intent =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS).putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)
        } else {
            Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
        }

    /** Health Connect's page in the app store (Android 13 and earlier, where it is an app of its own). */
    fun storeIntent(): Intent =
        Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$PROVIDER&url=healthconnect%3A%2F%2Fonboarding"))
            .setPackage("com.android.vending")
            .putExtra("overlay", true)
            .putExtra("callerId", context.packageName)

    /** The last [days] days as summaries (ActivityDays), with what could be read. */
    suspend fun read(days: Int, zone: ZoneId, now: Instant): Read {
        val granted = granted()
        if (READ_EXERCISE !in granted) return Read(emptyList(), granted, false)
        val today = LocalDate.now(zone)
        val first = today.minusDays((days.coerceIn(1, ActivityDays.MAX_DAYS) - 1).toLong())
        // a day earlier too: a session that started the evening before runs into the first day
        val from = first.minusDays(1).atStartOfDay(zone).toInstant()
        val sessions = ArrayList<SessionIn>()
        var token: String? = null
        var pages = 0
        do {
            val r = client.readRecords(ReadRecordsRequest(ExerciseSessionRecord::class,
                TimeRangeFilter.between(from, now), emptySet(), true, PAGE, token))
            for (s in r.records) {
                val origin = setOf(s.metadata.dataOrigin)
                val range = TimeRangeFilter.between(s.startTime, s.endTime)
                var distance: Double? = null
                var hr: Double? = null
                if (READ_DISTANCE in granted || READ_HEART_RATE in granted) {
                    val metrics = buildSet {
                        if (READ_DISTANCE in granted) add(DistanceRecord.DISTANCE_TOTAL)
                        if (READ_HEART_RATE in granted) add(HeartRateRecord.BPM_AVG)
                    }
                    try {
                        val a = client.aggregate(AggregateRequest(metrics, range, origin))
                        distance = a[DistanceRecord.DISTANCE_TOTAL]?.inMeters
                        hr = a[HeartRateRecord.BPM_AVG]?.toDouble()
                    } catch (_: Exception) {
                        // a detail that cannot be read leaves the session without it
                    }
                }
                sessions += SessionIn(
                    s.startTime, s.endTime,
                    ExerciseSessionRecord.EXERCISE_TYPE_INT_TO_STRING_MAP[s.exerciseType] ?: "other_workout",
                    s.segments.filter { it.segmentType in PAUSES }.map { Span(it.startTime, it.endTime) },
                    distance, hr,
                )
            }
            token = r.pageToken
            pages++
        } while (!token.isNullOrEmpty() && pages < MAX_PAGES)
        val intensity = if (READ_INTENSITY in granted) readIntensity(from, now) else emptyList()
        return Read(ActivityDays.summarize(sessions, intensity, zone, today, now, days), granted, READ_INTENSITY in granted)
    }

    /** Moderate and vigorous stretches, through the system's own Health Connect (the client library this app can
     *  use does not have them yet). */
    @SuppressLint("NewApi")
    private suspend fun readIntensity(from: Instant, to: Instant): List<Span> {
        if (!intensitySupported()) return emptyList()
        val manager = context.getSystemService(HealthConnectManager::class.java) ?: return emptyList()
        val out = ArrayList<Span>()
        var token = -1L
        var pages = 0
        val executor = Executors.newSingleThreadExecutor()
        try {
            do {
                val b = ReadRecordsRequestUsingFilters.Builder(ActivityIntensityRecord::class.java)
                    .setTimeRangeFilter(TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build())
                    .setPageSize(PAGE)
                if (token >= 0) b.setPageToken(token)
                val r = suspendCancellableCoroutine<ReadRecordsResponse<ActivityIntensityRecord>> { cont ->
                    manager.readRecords(b.build(), executor,
                        object : OutcomeReceiver<ReadRecordsResponse<ActivityIntensityRecord>, HealthConnectException> {
                            override fun onResult(result: ReadRecordsResponse<ActivityIntensityRecord>) = cont.resume(result)
                            override fun onError(error: HealthConnectException) = cont.resumeWithException(error)
                        })
                }
                for (rec in r.records) {
                    // both kinds are moderate effort or harder: the unit the rules count
                    out += Span(rec.startTime, rec.endTime)
                }
                token = r.nextPageToken
                pages++
            } while (token >= 0 && pages < MAX_PAGES)
        } finally {
            executor.shutdown()
        }
        return out
    }

    data class Read(val days: List<DayOut>, val granted: Set<String>, val intensity: Boolean)
}
