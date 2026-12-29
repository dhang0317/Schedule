package com.nnkieh.schedulewidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class ScheduleGridWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        updateAll(context, appWidgetManager, appWidgetIds)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, ScheduleGridWidgetProvider::class.java)
            )
            updateAll(context, manager, ids)
        }
    }

    companion object {
        const val ACTION_REFRESH = "com.nnkieh.schedulewidget.REFRESH_CLASSES"
        private const val API_URL = "https://schedule-ten-chi.vercel.app/api/today"
        private const val WEB_URL = "https://schedule-ten-chi.vercel.app"
        private val executor = Executors.newSingleThreadExecutor()

        private val ROW_IDS = intArrayOf(
            R.id.p1_row,
            R.id.p2_row,
            R.id.p3_row,
            R.id.p4_row,
            R.id.p5_row,
            R.id.p6_row,
            R.id.p7_row,
            R.id.p8_row
        )

        private fun updateAll(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray
        ) {
            if (appWidgetIds.isEmpty()) return

            val openPending = PendingIntent.getActivity(
                context,
                10,
                Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL)),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val refreshPending = PendingIntent.getBroadcast(
                context,
                11,
                Intent(context, ScheduleGridWidgetProvider::class.java).apply { action = ACTION_REFRESH },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            executor.execute {
                var dateText = "無法連線"
                var parityText = "--"
                val rows = Array(8) { idx -> "${idx + 1}  --" }
                val isCurrentFlags = BooleanArray(8) { false }

                try {
                    val conn = (URL(API_URL).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 6000
                        readTimeout = 6000
                        requestMethod = "GET"
                    }
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    conn.disconnect()

                    val json = JSONObject(body)
                    val date = json.optString("date", "")
                    val weekday = json.optString("weekday", "")
                    val nowTime = json.optString("nowTime", "")
                    parityText = json.optString("parityLabel", "單週")
                    dateText = "$date $weekday · $nowTime".trim()

                    val classes = json.optJSONArray("classes")
                    if (classes != null) {
                        for (i in 0 until minOf(classes.length(), 8)) {
                            val c = classes.getJSONObject(i)
                            val p = c.optInt("period", i + 1)
                            val start = c.optString("start", "")
                            val subj = c.optString("subj", "").ifEmpty { "—" }
                            val teacher = c.optString("teacher", "")
                            val isCurrent = c.optBoolean("isCurrent", false)
                            val isOverridden = c.optBoolean("isOverridden", false)

                            val mark = if (isCurrent) "● " else ""
                            val ovMark = if (isOverridden) " [調]" else ""
                            val tStr = if (teacher.isNotEmpty()) "  $teacher" else ""
                            rows[i] = "$mark$p  $start  $subj$ovMark$tStr"
                            isCurrentFlags[i] = isCurrent
                        }
                    }
                } catch (_: Exception) {
                    // Fallback kept
                }

                for (widgetId in appWidgetIds) {
                    val views = RemoteViews(context.packageName, R.layout.widget_schedule_grid).apply {
                        setTextViewText(R.id.grid_date, dateText)
                        setTextViewText(R.id.grid_parity, parityText)
                        setOnClickPendingIntent(R.id.grid_root, openPending)
                        setOnClickPendingIntent(R.id.grid_refresh, refreshPending)

                        for (i in 0 until 8) {
                            setTextViewText(ROW_IDS[i], rows[i])
                            if (isCurrentFlags[i]) {
                                setInt(ROW_IDS[i], "setBackgroundResource", R.drawable.row_current_bg)
                                setTextColor(ROW_IDS[i], Color.parseColor("#000000"))
                            } else {
                                setInt(ROW_IDS[i], "setBackgroundColor", Color.TRANSPARENT)
                                setTextColor(ROW_IDS[i], Color.parseColor("#D8D8D8"))
                            }
                        }
                    }
                    appWidgetManager.updateAppWidget(widgetId, views)
                }
            }
        }
    }
}
