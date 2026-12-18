package com.filmsammlung.chvklm

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONArray
import kotlin.random.Random

class RandomMovieWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    for (widgetId in appWidgetIds) {
      updateWidget(context, appWidgetManager, widgetId, pickNew = false)
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_NEXT_MOVIE) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, RandomMovieWidgetProvider::class.java))
      for (id in ids) {
        updateWidget(context, manager, id, pickNew = true)
      }
    }
  }

  companion object {
    const val ACTION_NEXT_MOVIE = "com.filmsammlung.chvklm.ACTION_WIDGET_NEXT_MOVIE"
    private const val PREFS_NAME = "filmsammlung_widget"
    private const val KEY_MOVIES_JSON = "movies_snapshot_json"
    private const val KEY_CURRENT_INDEX = "current_index"

    fun saveSnapshotAndRefresh(context: Context, snapshotJson: String) {
      val safeJson = snapshotJson.trim().ifEmpty { "[]" }
      // Validate JSON array before persisting so corrupt payloads cannot break RemoteViews.
      val validJson = try {
        val arr = JSONArray(safeJson)
        arr.toString()
      } catch (_: Exception) {
        return
      }

      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putString(KEY_MOVIES_JSON, validJson).apply()

      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, RandomMovieWidgetProvider::class.java))
      if (ids.isNotEmpty()) {
        for (id in ids) {
          updateWidget(context, manager, id, pickNew = false)
        }
      }
    }

    private fun updateWidget(
      context: Context,
      manager: AppWidgetManager,
      widgetId: Int,
      pickNew: Boolean
    ) {
      val views = RemoteViews(context.packageName, R.layout.widget_random_movie)
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_MOVIES_JSON, "[]") ?: "[]"

      val arr = try {
        JSONArray(raw)
      } catch (_: Exception) {
        JSONArray()
      }

      if (arr.length() == 0) {
        views.setTextViewText(R.id.widget_title, context.getString(R.string.widget_empty_title))
        views.setTextViewText(R.id.widget_meta, context.getString(R.string.widget_empty_subtitle))
        views.setTextViewText(R.id.widget_header, "🎬 Zufallsfilm")
      } else {
        var idx = prefs.getInt(KEY_CURRENT_INDEX, 0).coerceIn(0, arr.length() - 1)
        if (pickNew || idx >= arr.length()) {
          idx = if (arr.length() > 1) {
            var candidate = Random.nextInt(arr.length())
            if (candidate == idx) candidate = (idx + 1) % arr.length()
            candidate
          } else {
            0
          }
          prefs.edit().putInt(KEY_CURRENT_INDEX, idx).apply()
        }

        val item = arr.optJSONObject(idx)
        val title = item?.optString("title", "").orEmpty().ifBlank { "Unbekannter Film" }
        val year = item?.optInt("year", 0) ?: 0
        val fsk = item?.optString("fsk", "").orEmpty()
        val shelf = item?.optString("shelf", "").orEmpty()
        val genre = item?.optString("genre", "").orEmpty()

        val titleLine = if (year > 0) "$title ($year)" else title
        val metaParts = mutableListOf<String>()
        if (fsk.isNotBlank() && fsk != "unknown") metaParts.add("FSK $fsk")
        if (genre.isNotBlank()) metaParts.add(genre)
        if (shelf.isNotBlank()) metaParts.add("Regal: $shelf")
        val metaLine = metaParts.joinToString(" · ").ifBlank { "${arr.length()} Filme in deiner Sammlung" }

        views.setTextViewText(R.id.widget_header, "🎬 Zufallsfilm (${arr.length()})")
        views.setTextViewText(R.id.widget_title, titleLine)
        views.setTextViewText(R.id.widget_meta, metaLine)
      }

      val openAppIntent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val openPending = PendingIntent.getActivity(
        context,
        widgetId,
        openAppIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_root, openPending)

      val nextIntent = Intent(context, RandomMovieWidgetProvider::class.java).apply {
        action = ACTION_NEXT_MOVIE
      }
      val nextPending = PendingIntent.getBroadcast(
        context,
        widgetId + 10000,
        nextIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_next_btn, nextPending)

      manager.updateAppWidget(widgetId, views)
    }
  }
}
