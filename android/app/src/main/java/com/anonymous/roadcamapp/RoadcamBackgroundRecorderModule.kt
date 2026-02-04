package com.anonymous.roadcamapp

import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class RoadcamBackgroundRecorderModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "RoadcamBackgroundRecorder"

  @ReactMethod
  fun start(outputPath: String, promise: Promise) {
    try {
      val normalizedPath = if (outputPath.startsWith("file://")) {
        outputPath.removePrefix("file://")
      } else {
        outputPath
      }

      val intent = Intent(reactContext, RecordingService::class.java).apply {
        action = RecordingService.ACTION_START
        putExtra(RecordingService.EXTRA_OUTPUT_PATH, normalizedPath)
      }
      Log.d("RoadcamBackgroundRecorder", "start with path=$normalizedPath")
      ContextCompat.startForegroundService(reactContext, intent)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("START_ERROR", e)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    try {
      val intent = Intent(reactContext, RecordingService::class.java).apply {
        action = RecordingService.ACTION_STOP
      }
      Log.d("RoadcamBackgroundRecorder", "stop")
      reactContext.startService(intent)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("STOP_ERROR", e)
    }
  }
}

