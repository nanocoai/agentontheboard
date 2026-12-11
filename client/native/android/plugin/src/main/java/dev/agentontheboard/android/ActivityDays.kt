package dev.agentontheboard.android

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** A stretch of time, start included, end not. */
data class Span(val start: Instant, val end: Instant) {
    val seconds: Long get() = Duration.between(start, end).seconds
}

/** One exercise session from Health Connect, reduced to what the summaries need. */
data class SessionIn(
    val start: Instant,
    val end: Instant,
    /** Health Connect's name for the kind ("running", "soccer", ...): ExerciseSessionRecord's string names. */
    val kind: String,
    /** The session's pause and rest segments: not active time. */
    val pauses: List<Span> = emptyList(),
    val distanceMeters: Double? = null,
    val avgHeartRate: Double? = null,
)

/** A session as the summaries keep it: its kind, its active minutes, and distance and heart rate when known. */
data class SessionOut(val kind: String, val minutes: Int, val distanceMeters: Double?, val avgHeartRate: Int?)

/** One day: its date in the phone's time zone, its active minutes and the sessions that started on it. */
data class DayOut(val date: LocalDate, val activeMinutes: Int, val sessions: List<SessionOut>)

/**
 * The daily summaries the app sends: for each of the last [days] days, the active minutes (moderate effort or harder)
 * and the sessions with their kind and minutes. Only these numbers leave the phone, never the records themselves.
 *
 * - A day is a calendar day in the phone's time zone (23 or 25 hours on the days the clocks change).
 * - Active time is the time covered by exercise sessions (less their pauses and rests) or by Health Connect's
 *   moderate and vigorous activity intensity, counted once where they overlap (a watch and a phone that record the
 *   same run, or a session and its intensity). Calm kinds (breathing, stretching) are listed but are not active time.
 * - A session that runs past midnight counts its active time on each day it covers, and is listed on the day it
 *   started, with all its minutes.
 * - Two sessions that overlap by more than half of the shorter one are the same time recorded twice (a watch app and
 *   a phone app, or a step counter's walk around a match): the list keeps one of them, the more specific kind (a
 *   sport before walking, walking before a workout with no kind), else the longer. It keeps its own distance and
 *   heart rate: numbers never move from one session to another.
 * - Nothing counts after `now`, and a stretch that ends before it starts counts for nothing.
 * - Minutes are whole minutes, rounded down.
 */
object ActivityDays {
    const val MAX_DAYS = 31
    const val MAX_SESSIONS_A_DAY = 30

    /** Kinds that are not moderate effort: listed, but their time is not active time. */
    val CALM_KINDS = setOf("guided_breathing", "stretching")

    /** Kinds that say little: a step counter records "walking" on its own, and "other_workout" is a session without a
     *  kind. A lower number is less specific; every other kind is a sport (2). */
    private val VAGUE_KINDS = mapOf("other_workout" to 0, "walking" to 1)

    private fun specific(kind: String): Int = VAGUE_KINDS[kind] ?: 2

    fun summarize(
        sessions: List<SessionIn>,
        intensity: List<Span>,
        zone: ZoneId,
        today: LocalDate,
        now: Instant,
        days: Int = 7,
    ): List<DayOut> {
        val n = days.coerceIn(1, MAX_DAYS)
        val first = today.minusDays((n - 1).toLong())
        val clean = sessions.filter { it.end > it.start && it.start < now }
            .map { it.copy(end = minOf(it.end, now)) }
        val active = mutableListOf<Span>()
        for (s in clean) {
            if (s.kind !in CALM_KINDS) active += minus(Span(s.start, s.end), s.pauses)
        }
        for (i in intensity) {
            val e = minOf(i.end, now)
            if (e > i.start) active += Span(i.start, e)
        }
        val merged = union(active)
        val listed = dedupe(clean)
        val out = ArrayList<DayOut>(n)
        for (k in 0 until n) {
            val date = first.plusDays(k.toLong())
            val day = Span(date.atStartOfDay(zone).toInstant(), date.plusDays(1).atStartOfDay(zone).toInstant())
            val seconds = merged.sumOf { overlap(it, day) }
            val started = listed.filter { it.start >= day.start && it.start < day.end }
                .sortedBy { it.start }
                .take(MAX_SESSIONS_A_DAY)
                .map { s ->
                    val secs = if (s.kind in CALM_KINDS) Span(s.start, s.end).seconds
                    else minus(Span(s.start, s.end), s.pauses).sumOf { it.seconds }
                    SessionOut(
                        s.kind,
                        (secs / 60).toInt(),
                        s.distanceMeters?.takeIf { it.isFinite() && it > 0.0 },
                        s.avgHeartRate?.takeIf { it.isFinite() && it > 0.0 }?.let { Math.round(it).toInt() },
                    )
                }
            out += DayOut(date, (seconds / 60).toInt(), started)
        }
        return out
    }

    /** The spans, merged where they overlap or touch, in order. */
    fun union(spans: List<Span>): List<Span> {
        val sorted = spans.filter { it.end > it.start }.sortedBy { it.start }
        val out = ArrayList<Span>()
        for (s in sorted) {
            val last = out.lastOrNull()
            if (last != null && s.start <= last.end) {
                if (s.end > last.end) out[out.size - 1] = Span(last.start, s.end)
            } else {
                out += s
            }
        }
        return out
    }

    /** `span` less the `holes` (pauses), as the parts that are left. */
    fun minus(span: Span, holes: List<Span>): List<Span> {
        var parts = listOf(span)
        for (h in union(holes)) {
            parts = parts.flatMap { p ->
                if (h.end <= p.start || h.start >= p.end) listOf(p)
                else listOfNotNull(
                    if (h.start > p.start) Span(p.start, h.start) else null,
                    if (h.end < p.end) Span(h.end, p.end) else null,
                )
            }
        }
        return parts
    }

    /** Seconds that a and b share. */
    fun overlap(a: Span, b: Span): Long {
        val s = maxOf(a.start, b.start)
        val e = minOf(a.end, b.end)
        return if (e > s) Duration.between(s, e).seconds else 0L
    }

    /** Sessions recorded twice (overlap over half of the shorter one) become one: the more specific kind, else the
     *  longer, as it is (its own distance and heart rate). */
    fun dedupe(sessions: List<SessionIn>): List<SessionIn> {
        val kept = ArrayList<SessionIn>()
        // longest first: a kept session is never shorter than one that comes later
        for (s in sessions.sortedByDescending { Span(it.start, it.end).seconds }) {
            val i = kept.indexOfFirst { k ->
                val shorter = minOf(Span(k.start, k.end).seconds, Span(s.start, s.end).seconds)
                shorter > 0 && overlap(Span(k.start, k.end), Span(s.start, s.end)) * 2 > shorter
            }
            if (i < 0) {
                kept += s
            } else if (specific(s.kind) > specific(kept[i].kind)) {
                kept[i] = s
            }
        }
        return kept
    }

    /** The summaries as JSON: [{"date": "2026-12-08", "active_minutes": 34, "sessions": [{"kind": "running",
     *  "minutes": 34, "distance_m": 5230, "avg_hr": 148}]}]. Distance in whole metres; keys without a value are
     *  left out. */
    fun toJson(days: List<DayOut>): String {
        val sb = StringBuilder("[")
        days.forEachIndexed { i, d ->
            if (i > 0) sb.append(',')
            sb.append("{\"date\":\"").append(d.date).append("\",\"active_minutes\":").append(d.activeMinutes)
            sb.append(",\"sessions\":[")
            d.sessions.forEachIndexed { j, s ->
                if (j > 0) sb.append(',')
                sb.append("{\"kind\":").append(Json.quote(s.kind)).append(",\"minutes\":").append(s.minutes)
                s.distanceMeters?.let { sb.append(",\"distance_m\":").append(Math.round(it)) }
                s.avgHeartRate?.let { sb.append(",\"avg_hr\":").append(it) }
                sb.append('}')
            }
            sb.append("]}")
        }
        return sb.append(']').toString()
    }
}

/** Small JSON helpers: the plugin answers Godot with JSON text (GDScript parses it). */
object Json {
    fun quote(s: String): String {
        val sb = StringBuilder("\"")
        for (c in s) {
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c == '\n' -> sb.append("\\n")
                c == '\r' -> sb.append("\\r")
                c == '\t' -> sb.append("\\t")
                c < ' ' || c == ' ' || c == ' ' -> sb.append(String.format("\\u%04x", c.code))
                else -> sb.append(c)
            }
        }
        return sb.append('"').toString()
    }

    /** An object from pairs: values are strings (quoted), numbers, booleans, null, or Raw (JSON already). */
    fun obj(vararg pairs: Pair<String, Any?>): String {
        val sb = StringBuilder("{")
        var first = true
        for ((k, v) in pairs) {
            if (!first) sb.append(',')
            first = false
            sb.append(quote(k)).append(':').append(value(v))
        }
        return sb.append('}').toString()
    }

    fun array(items: Collection<Any?>): String = items.joinToString(",", "[", "]") { value(it) }

    private fun value(v: Any?): String = when (v) {
        null -> "null"
        is Raw -> v.json
        is String -> quote(v)
        is Boolean -> v.toString()
        is Int, is Long -> v.toString()
        is Double -> if (v.isFinite()) v.toString() else "null"
        is Float -> if (v.isFinite()) v.toString() else "null"
        is Collection<*> -> array(v)
        else -> quote(v.toString())
    }

    /** JSON text that goes in as it is. */
    class Raw(val json: String)
}
