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
        val pendingResult = goAsync()
        updateAll(context, appWidgetManager, appWidgetIds, pendingResult)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, ScheduleGridWidgetProvider::class.java)
            )
            val pendingResult = goAsync()
            updateAll(context, manager, ids, pendingResult)
        }
    }

    companion object {
        const val ACTION_REFRESH = "com.nnkieh.schedulewidget.REFRESH_CLASSES"
        private const val API_URL = "https://schedule-ten-chi.vercel.app/api/today"
        private const val WEB_URL = "https://schedule-ten-chi.vercel.app"
        private const val PREFS_NAME = "schedule_widget_cache"
        private const val KEY_LAST_JSON = "last_today_json"
        private val executor = Executors.newSingleThreadExecutor()

        private val HEADER_IDS = intArrayOf(
            R.id.hdr_d1, R.id.hdr_d2, R.id.hdr_d3, R.id.hdr_d4, R.id.hdr_d5
        )
        private val DAY_LABELS = arrayOf("週一", "週二", "週三", "週四", "週五")

        private val CELL_IDS = arrayOf(
            intArrayOf(R.id.p1_d1, R.id.p1_d2, R.id.p1_d3, R.id.p1_d4, R.id.p1_d5),
            intArrayOf(R.id.p2_d1, R.id.p2_d2, R.id.p2_d3, R.id.p2_d4, R.id.p2_d5),
            intArrayOf(R.id.p3_d1, R.id.p3_d2, R.id.p3_d3, R.id.p3_d4, R.id.p3_d5),
            intArrayOf(R.id.p4_d1, R.id.p4_d2, R.id.p4_d3, R.id.p4_d4, R.id.p4_d5),
            intArrayOf(R.id.p5_d1, R.id.p5_d2, R.id.p5_d3, R.id.p5_d4, R.id.p5_d5),
            intArrayOf(R.id.p6_d1, R.id.p6_d2, R.id.p6_d3, R.id.p6_d4, R.id.p6_d5),
            intArrayOf(R.id.p7_d1, R.id.p7_d2, R.id.p7_d3, R.id.p7_d4, R.id.p7_d5),
            intArrayOf(R.id.p8_d1, R.id.p8_d2, R.id.p8_d3, R.id.p8_d4, R.id.p8_d5)
        )

        private fun applyJsonToWidgets(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray,
            body: String
        ) {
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

            val json = JSONObject(body)
            val parityText = json.optString("parityLabel", "單週")
            val todayDow = json.optInt("dayOfWeek", -1)
            val cellText = Array(8) { Array(5) { "—" } }
            val cellCurrent = Array(8) { BooleanArray(5) { false } }
            val cellOverride = Array(8) { BooleanArray(5) { false } }

            val week = json.optJSONArray("weekClasses")
            if (week != null) {
                for (p in 0 until minOf(week.length(), 8)) {
                    val rowObj = week.getJSONObject(p)
                    val cols = rowObj.optJSONArray("cols") ?: continue
                    for (d in 0 until minOf(cols.length(), 5)) {
                        val cell = cols.getJSONObject(d)
                        val subj = cell.optString("subj", "").ifEmpty { "—" }
                        val isCurr = cell.optBoolean("isCurrent", false)
                        val isOv = cell.optBoolean("isOverridden", false)
                        cellText[p][d] = if (isOv) "$subj*" else subj
                        cellCurrent[p][d] = isCurr
                        cellOverride[p][d] = isOv
                    }
                }
            }

            for (widgetId in appWidgetIds) {
                val views = RemoteViews(context.packageName, R.layout.widget_schedule_grid).apply {
                    setTextViewText(R.id.grid_parity, parityText)
                    setOnClickPendingIntent(R.id.grid_root, openPending)
                    setOnClickPendingIntent(R.id.grid_refresh, refreshPending)

                    for (d in 0 until 5) {
                        val isToday = (d + 1) == todayDow
                        setTextViewText(HEADER_IDS[d], if (isToday) "${DAY_LABELS[d]}•" else DAY_LABELS[d])
                        setTextColor(
                            HEADER_IDS[d],
                            if (isToday) Color.parseColor("#FFFFFF") else Color.parseColor("#AAAAAA")
                        )
                    }

                    for (p in 0 until 8) {
                        for (d in 0 until 5) {
                            val id = CELL_IDS[p][d]
                            setTextViewText(id, cellText[p][d])
                            when {
                                cellCurrent[p][d] -> {
                                    setInt(id, "setBackgroundResource", R.drawable.row_current_bg)
                                    setTextColor(id, Color.parseColor("#000000"))
                                }
                                cellOverride[p][d] -> {
                                    setInt(id, "setBackgroundColor", Color.parseColor("#1F1F1F"))
                                    setTextColor(id, Color.parseColor("#FFFFFF"))
                                }
                                else -> {
                                    setInt(id, "setBackgroundColor", Color.TRANSPARENT)
                                    setTextColor(
                                        id,
                                        if (cellText[p][d] == "—") Color.parseColor("#3A3A3A")
                                        else Color.parseColor("#E8E8E8")
                                    )
                                }
                            }
                        }
                    }
                }
                appWidgetManager.updateAppWidget(widgetId, views)
            }
        }

        private fun updateAll(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray,
            pendingResult: PendingResult?
        ) {
            if (appWidgetIds.isEmpty()) {
                pendingResult?.finish()
                return
            }

            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val cached = prefs.getString(KEY_LAST_JSON, null)
            if (cached != null) {
                try {
                    applyJsonToWidgets(context, appWidgetManager, appWidgetIds, cached)
                } catch (_: Exception) {
                }
            }

            executor.execute {
                try {
                    val conn = (URL(API_URL).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 8000
                        readTimeout = 8000
                        requestMethod = "GET"
                    }
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    conn.disconnect()
                    if (body.contains("\"weekClasses\"")) {
                        prefs.edit().putString(KEY_LAST_JSON, body).apply()
                        applyJsonToWidgets(context, appWidgetManager, appWidgetIds, body)
                    }
                } catch (_: Exception) {
                    // Keep cached content visible instead of blanking out
                } finally {
                    pendingResult?.finish()
                }
            }
        }
    }
}
