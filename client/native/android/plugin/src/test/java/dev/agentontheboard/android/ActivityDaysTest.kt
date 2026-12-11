package dev.agentontheboard.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class ActivityDaysTest {
    private val zone: ZoneId = ZoneId.of("Europe/Berlin")
    private val today: LocalDate = LocalDate.of(2026, 12, 8)
    private val now: Instant = at("2026-12-08T21:00")

    private fun at(local: String): Instant = LocalDateTime.parse(local).atZone(zone).toInstant()
    private fun run(from: String, to: String, kind: String = "running", pauses: List<Span> = emptyList(),
                    distance: Double? = null, hr: Double? = null) =
        SessionIn(at(from), at(to), kind, pauses, distance, hr)

    private fun days(sessions: List<SessionIn>, intensity: List<Span> = emptyList(), n: Int = 7, z: ZoneId = zone,
                     d: LocalDate = today, t: Instant = now) = ActivityDays.summarize(sessions, intensity, z, d, t, n)

    private fun day(out: List<DayOut>, date: String) = out.first { it.date == LocalDate.parse(date) }

    @Test
    fun sevenEmptyDaysOldestFirst() {
        val out = days(emptyList())
        assertEquals(7, out.size)
        assertEquals(LocalDate.of(2026, 12, 2), out.first().date)
        assertEquals(today, out.last().date)
        assertEquals(listOf(0), out.map { it.activeMinutes }.distinct())
        assertEquals(0, out.sumOf { it.sessions.size })
    }

    @Test
    fun oneRun() {
        val out = days(listOf(run("2026-12-08T07:00", "2026-12-08T07:31:30", distance = 5230.4, hr = 147.6)))
        val d = day(out, "2026-12-08")
        assertEquals(31, d.activeMinutes)
        assertEquals(listOf(SessionOut("running", 31, 5230.4, 148)), d.sessions)
    }

    @Test
    fun watchAndPhoneRecordTheSameRunOnce() {
        val watch = run("2026-12-07T10:00", "2026-12-07T10:45", hr = 150.0)
        val phone = run("2026-12-07T10:05", "2026-12-07T10:40", distance = 6000.0)
        val d = day(days(listOf(phone, watch)), "2026-12-07")
        assertEquals(45, d.activeMinutes)
        // the longer, with its own numbers: the phone's distance does not move to the watch's run
        assertEquals(listOf(SessionOut("running", 45, null, 150)), d.sessions)
    }

    @Test
    fun aMatchInsideALongerWalkIsListedWithItsOwnNumbers() {
        // a step counter's walk around the match, from another app
        val walk = run("2026-12-07T09:00", "2026-12-07T12:00", kind = "walking", distance = 7000.0, hr = 95.0)
        val match = run("2026-12-07T10:00", "2026-12-07T11:00", kind = "soccer", hr = 150.0)
        val d = day(days(listOf(walk, match)), "2026-12-07")
        assertEquals(180, d.activeMinutes)
        assertEquals(listOf(SessionOut("soccer", 60, null, 150)), d.sessions)
        val noHr = day(days(listOf(walk, match.copy(avgHeartRate = null))), "2026-12-07")
        assertEquals(listOf(SessionOut("soccer", 60, null, null)), noHr.sessions)
    }

    @Test
    fun aSportBeforeAWalkBeforeAWorkoutWithoutAKind() {
        val workout = run("2026-12-07T17:00", "2026-12-07T18:30", kind = "other_workout", hr = 120.0)
        val walk = run("2026-12-07T17:00", "2026-12-07T18:00", kind = "walking", distance = 4000.0)
        val padel = run("2026-12-07T17:10", "2026-12-07T17:55", kind = "padel")
        val two = day(days(listOf(workout, walk)), "2026-12-07")
        assertEquals(listOf(SessionOut("walking", 60, 4000.0, null)), two.sessions)
        val three = day(days(listOf(workout, walk, padel)), "2026-12-07")
        assertEquals(listOf(SessionOut("padel", 45, null, null)), three.sessions)
        assertEquals(90, three.activeMinutes)
        // two sports at the same time: the longer
        val sprint = run("2026-12-07T17:20", "2026-12-07T17:30")
        assertEquals(listOf("padel"), day(days(listOf(padel, sprint)), "2026-12-07").sessions.map { it.kind })
    }

    @Test
    fun twoSeparateSessionsBothCount() {
        val out = days(listOf(run("2026-12-07T08:00", "2026-12-07T08:20"),
            run("2026-12-07T18:00", "2026-12-07T19:30", kind = "soccer")))
        val d = day(out, "2026-12-07")
        assertEquals(110, d.activeMinutes)
        assertEquals(listOf("running", "soccer"), d.sessions.map { it.kind })
        assertEquals(listOf(20, 90), d.sessions.map { it.minutes })
    }

    @Test
    fun pausesAreNotActive() {
        val pause = Span(at("2026-12-06T09:20"), at("2026-12-06T09:30"))
        val rest = Span(at("2026-12-06T09:25"), at("2026-12-06T09:35"))   // overlaps the pause: counted once
        val d = day(days(listOf(run("2026-12-06T09:00", "2026-12-06T10:00", pauses = listOf(pause, rest)))), "2026-12-06")
        assertEquals(45, d.activeMinutes)
        assertEquals(45, d.sessions.single().minutes)
    }

    @Test
    fun aSessionPastMidnightCountsOnBothDays() {
        val out = days(listOf(run("2026-12-05T23:30", "2026-12-06T00:30", kind = "padel")))
        assertEquals(30, day(out, "2026-12-05").activeMinutes)
        assertEquals(30, day(out, "2026-12-06").activeMinutes)
        assertEquals(listOf(SessionOut("padel", 60, null, null)), day(out, "2026-12-05").sessions)
        assertEquals(0, day(out, "2026-12-06").sessions.size)
    }

    @Test
    fun aSessionFromBeforeTheWindowCountsItsPartInside() {
        val out = days(listOf(run("2026-12-01T23:00", "2026-12-02T00:45")))
        assertEquals(45, day(out, "2026-12-02").activeMinutes)
        assertEquals(0, out.sumOf { it.sessions.size })   // it started before the first day: listed nowhere
    }

    @Test
    fun intensityAndSessionsCountOnce() {
        val session = run("2026-12-04T10:00", "2026-12-04T10:30")
        val brisk = listOf(Span(at("2026-12-04T10:20"), at("2026-12-04T10:50")),
            Span(at("2026-12-04T17:00"), at("2026-12-04T17:12")))
        assertEquals(62, day(days(listOf(session), brisk), "2026-12-04").activeMinutes)
    }

    @Test
    fun intensityAloneCounts() {
        val brisk = listOf(Span(at("2026-12-03T12:00"), at("2026-12-03T12:25")))
        val d = day(days(emptyList(), brisk), "2026-12-03")
        assertEquals(25, d.activeMinutes)
        assertEquals(0, d.sessions.size)
    }

    @Test
    fun calmKindsAreListedButNotActive() {
        val d = day(days(listOf(run("2026-12-08T06:00", "2026-12-08T06:20", kind = "stretching"))), "2026-12-08")
        assertEquals(0, d.activeMinutes)
        assertEquals(listOf(SessionOut("stretching", 20, null, null)), d.sessions)
    }

    @Test
    fun theDayTheClocksGoForwardIs23Hours() {
        // Berlin, 29 March 2026: 02:00 becomes 03:00. 01:30 to 03:30 on the clock is one hour.
        val out = days(listOf(run("2026-03-29T01:30", "2026-03-29T03:30")), d = LocalDate.of(2026, 3, 30),
            t = at("2026-03-30T12:00"))
        assertEquals(60, day(out, "2026-03-29").activeMinutes)
        assertEquals(60, day(out, "2026-03-29").sessions.single().minutes)
    }

    @Test
    fun anotherZoneMovesTheMidnight() {
        val utc = ZoneId.of("UTC")
        // 23:30 to 00:30 in Berlin is 22:30 to 23:30 in UTC: one day there
        val out = days(listOf(run("2026-12-05T23:30", "2026-12-06T00:30")), z = utc)
        assertEquals(60, day(out, "2026-12-05").activeMinutes)
        assertEquals(0, day(out, "2026-12-06").activeMinutes)
    }

    @Test
    fun nothingCountsAfterNow() {
        val out = days(listOf(run("2026-12-08T20:30", "2026-12-08T22:00"), run("2026-12-08T21:30", "2026-12-08T22:30")),
            listOf(Span(at("2026-12-08T20:50"), at("2026-12-08T23:00"))))
        val d = day(out, "2026-12-08")
        assertEquals(30, d.activeMinutes)
        assertEquals(listOf(30), d.sessions.map { it.minutes })
    }

    @Test
    fun brokenRecordsCountForNothing() {
        val out = days(listOf(run("2026-12-07T10:00", "2026-12-07T09:00"), run("2026-12-07T11:00", "2026-12-07T11:00")),
            listOf(Span(at("2026-12-07T12:00"), at("2026-12-07T11:00"))))
        assertEquals(0, out.sumOf { it.activeMinutes })
        assertEquals(0, out.sumOf { it.sessions.size })
    }

    @Test
    fun minutesRoundDown() {
        val d = day(days(listOf(run("2026-12-08T08:00", "2026-12-08T08:00:59"),
            run("2026-12-08T09:00", "2026-12-08T09:01:59"))), "2026-12-08")
        assertEquals(2, d.activeMinutes)   // the day's 59 s + 119 s = 2 min 58 s, rounded down once
        assertEquals(listOf(0, 1), d.sessions.map { it.minutes })   // each session on its own
    }

    @Test
    fun oddValuesAreLeftOut() {
        val d = day(days(listOf(run("2026-12-08T08:00", "2026-12-08T08:30", distance = Double.NaN, hr = -3.0))), "2026-12-08")
        assertNull(d.sessions.single().distanceMeters)
        assertNull(d.sessions.single().avgHeartRate)
    }

    @Test
    fun daysAreKeptWithinLimits() {
        assertEquals(1, days(emptyList(), n = 0).size)
        assertEquals(ActivityDays.MAX_DAYS, days(emptyList(), n = 400).size)
    }

    @Test
    fun aDayListsAtMostThirtySessions() {
        val many = (0 until 40).map { i ->
            val m = 10 + i
            run("2026-12-08T%02d:%02d".format(m / 60 + 6, m % 60), "2026-12-08T%02d:%02d:30".format(m / 60 + 6, m % 60))
        }
        assertEquals(ActivityDays.MAX_SESSIONS_A_DAY, day(days(many), "2026-12-08").sessions.size)
    }

    @Test
    fun json() {
        val out = listOf(DayOut(LocalDate.of(2026, 12, 8), 34, listOf(SessionOut("running", 34, 5230.6, 148),
            SessionOut("other \"x\"\n", 5, null, null))), DayOut(LocalDate.of(2026, 12, 9), 0, emptyList()))
        assertEquals("[{\"date\":\"2026-12-08\",\"active_minutes\":34,\"sessions\":[{\"kind\":\"running\",\"minutes\":34," +
            "\"distance_m\":5231,\"avg_hr\":148},{\"kind\":\"other \\\"x\\\"\\n\",\"minutes\":5}]}," +
            "{\"date\":\"2026-12-09\",\"active_minutes\":0,\"sessions\":[]}]", ActivityDays.toJson(out))
    }

    @Test
    fun jsonObjects() {
        assertEquals("{\"ok\":true,\"n\":3,\"s\":\"a\\u0001\",\"none\":null,\"list\":[\"x\",1],\"raw\":[1]}",
            Json.obj("ok" to true, "n" to 3, "s" to "a\u0001", "none" to null, "list" to listOf("x", 1),
                "raw" to Json.Raw("[1]")))
    }
}
