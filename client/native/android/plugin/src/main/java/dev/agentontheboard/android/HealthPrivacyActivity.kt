package dev.agentontheboard.android

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.util.TypedValue
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * What the app does with Health Connect, in plain words. Health Connect opens it from its permission screen and from
 * the app's page in its settings ("Read privacy policy"); it needs one to show the permission screen at all.
 */
class HealthPrivacyActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dark = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
            android.content.res.Configuration.UI_MODE_NIGHT_YES
        val bg = if (dark) Color.rgb(17, 21, 27) else Color.rgb(244, 246, 249)
        val fg = if (dark) Color.rgb(233, 237, 242) else Color.rgb(27, 35, 48)
        val muted = if (dark) Color.rgb(155, 166, 179) else Color.rgb(93, 106, 121)
        val pad = dp(24)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        fun text(id: Int, size: Float, color: Int, bold: Boolean = false, top: Int = 12) {
            col.addView(TextView(this).apply {
                setText(id)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
                setTextColor(color)
                if (bold) typeface = Typeface.DEFAULT_BOLD
                setLineSpacing(0f, 1.25f)
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(top)
            })
        }
        text(R.string.agent_office_health_title, 24f, fg, bold = true, top = 0)
        text(R.string.agent_office_health_reads, 17f, fg)
        text(R.string.agent_office_health_keeps, 17f, fg)
        text(R.string.agent_office_health_sends, 17f, fg)
        text(R.string.agent_office_health_stop, 17f, fg)
        text(R.string.agent_office_health_note, 15f, muted, top = 20)
        setContentView(ScrollView(this).apply {
            setBackgroundColor(bg)
            fitsSystemWindows = true
            addView(col)
        })
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
}
