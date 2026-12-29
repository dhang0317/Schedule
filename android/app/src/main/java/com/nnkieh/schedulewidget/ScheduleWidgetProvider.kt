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

class ScheduleWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        updateAllWidgets(context, appWidgetManager, appWidgetIds)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, ScheduleWidgetProvider::class.java)
            )
            updateAllWidgets(context, manager, ids)
        }
    }

    companion object {
        const val ACTION_REFRESH = "com.nnkieh.schedulewidget.REFRESH"
        private const val API_URL = "https://schedule-ten-chi.vercel.app/api/today"
        private const val WEB_URL = "https://schedule-ten-chi.vercel.app"
        private val executor = Executors.newSingleThreadExecutor()

        private fun updateAllWidgets(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray
        ) {
            if (appWidgetIds.isEmpty()) return

            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL))
            val openPending = PendingIntent.getActivity(
                context,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val refreshIntent = Intent(context, ScheduleWidgetProvider::class.java).apply {
                action = ACTION_REFRESH
            }
            val refreshPending = PendingIntent.getBroadcast(
                context,
                1,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            executor.execute {
                var dateText = "無法連線"
                var parityText = "--"
                var eventsText = "點擊右上角 ↻ 重試"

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
                    parityText = json.optString("parityLabel", "單週")
                    dateText = "$date $weekday".trim()

                    val events = json.optJSONArray("events")
                    if (events == null || events.length() == 0) {
                        eventsText = "今日無臨時行程"
                    } else {
                        val sb = StringBuilder()
                        val count = minOf(events.length(), 5)
                        for (i in 0 until count) {
                            val item = events.getJSONObject(i)
                            val start = item.optString("start", "")
                            val end = item.optString("end", "")
                            val title = item.optString("title", "")
                            val timeStr = if (end.isNotEmpty()) "$start-$end" else start
                            if (i > 0) sb.append("\n")
                            sb.append("• ").append(timeStr).append(" ").append(title)
                        }
                        if (events.length() > count) {
                            sb.append("\n...還有 ").append(events.length() - count).append(" 筆")
                        }
                        eventsText = sb.toString()
                    }
                } catch (_: Exception) {
                    // Keep fallback text
                }

                for (widgetId in appWidgetIds) {
                    val views = RemoteViews(context.packageName, R.layout.widget_schedule).apply {
                        setTextViewText(R.id.tv_date, dateText)
                        setTextViewText(R.id.tv_parity, parityText)
                        setTextViewText(R.id.tv_events, eventsText)
                        setOnClickPendingIntent(R.id.widget_root, openPending)
                        setOnClickPendingIntent(R.id.btn_refresh, refreshPending)
                    }
                    appWidgetManager.updateAppWidget(widgetId, views)
                }
            }
        }
    }
}
