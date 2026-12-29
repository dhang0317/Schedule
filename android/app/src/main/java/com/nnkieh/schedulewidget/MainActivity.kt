package com.nnkieh.schedulewidget

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val refresh = Intent(this, ScheduleWidgetProvider::class.java).apply {
            action = ScheduleWidgetProvider.ACTION_REFRESH
        }
        sendBroadcast(refresh)

        val browser = Intent(Intent.ACTION_VIEW, Uri.parse("https://schedule-ten-chi.vercel.app"))
        startActivity(browser)
        finish()
    }
}
