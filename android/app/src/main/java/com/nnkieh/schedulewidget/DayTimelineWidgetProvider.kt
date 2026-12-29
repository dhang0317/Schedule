package com.nnkieh.schedulewidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class DayTimelineWidgetProvider : AppWidgetProvider() {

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
                ComponentName(context, DayTimelineWidgetProvider::class.java)
            )
            updateAll(context, manager, ids)
        }
    }

    companion object {
        const val ACTION_REFRESH = "com.nnkieh.schedulewidget.REFRESH_DAY"
        private const val API_URL = "https://schedule-ten-chi.vercel.app/api/today"
        private const val WEB_URL = "https://schedule-ten-chi.vercel.app"
        private val executor = Executors.newSingleThreadExecutor()

        private fun updateAll(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray
        ) {
            if (appWidgetIds.isEmpty()) return

            val openPending = PendingIntent.getActivity(
                context,
                20,
                Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL)),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val refreshPending = PendingIntent.getBroadcast(
                context,
                21,
                Intent(context, DayTimelineWidgetProvider::class.java).apply { action = ACTION_REFRESH },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            executor.execute {
                var dateText = "無法連線"
                var countText = "0 項"
                var bodyText = "點擊右上角 ↻ 重試"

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
                    dateText = "$date $weekday · $nowTime".trim()

                    val lines = mutableListOf<String>()

                    val overrides = json.optJSONArray("overrides")
                    if (overrides != null) {
                        for (i in 0 until overrides.length()) {
                            val ov = overrides.getJSONObject(i)
                            val p = ov.optString("period", "")
                            val subj = ov.optString("subj", "")
                            lines.add("⇄ 第${p}節 調為 $subj")
                        }
                    }

                    val events = json.optJSONArray("events")
                    if (events != null) {
                        val allDayLines = mutableListOf<String>()
                        val timedLines = mutableListOf<String>()
                        for (i in 0 until events.length()) {
                            val ev = events.getJSONObject(i)
                            val isAllDay = ev.optBoolean("allDay", false)
                            val start = ev.optString("start", "")
                            val end = ev.optString("end", "")
                            val title = ev.optString("title", "")
                            val sub = ev.optString("sub", "")
                            val tag = ev.optString("tag", "")
                            val subStr = if (sub.isNotEmpty()) " · $sub" else ""
                            if (isAllDay) {
                                allDayLines.add("★ 整日 $title$subStr")
                            } else {
                                val timeStr = if (end.isNotEmpty()) "$start-$end" else start
                                val tagStr = if (tag.isNotEmpty()) " [$tag]" else ""
                                timedLines.add("• $timeStr $title$tagStr$subStr")
                            }
                        }
                        lines.addAll(allDayLines)
                        lines.addAll(timedLines)
                    }

                    countText = "${lines.size} 項"
                    bodyText = if (lines.isEmpty()) {
                        "今日尚未匯入行程"
                    } else {
                        lines.take(8).joinToString("\n") +
                            if (lines.size > 8) "\n...還有 ${lines.size - 8} 項" else ""
                    }
                } catch (_: Exception) {
                    // Keep fallback
                }

                for (widgetId in appWidgetIds) {
                    val views = RemoteViews(context.packageName, R.layout.widget_day_timeline).apply {
                        setTextViewText(R.id.day_date, dateText)
                        setTextViewText(R.id.day_count, countText)
                        setTextViewText(R.id.day_events, bodyText)
                        setOnClickPendingIntent(R.id.day_root, openPending)
                        setOnClickPendingIntent(R.id.day_refresh, refreshPending)
                    }
                    appWidgetManager.updateAppWidget(widgetId, views)
                }
            }
        }
    }
}
