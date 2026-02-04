package com.anonymous.roadcamapp

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.SurfaceTexture
import android.hardware.Camera
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat

@Suppress("DEPRECATION")
class RecordingService : Service() {

  companion object {
    const val CHANNEL_ID = "roadcam_recording"
    const val NOTIFICATION_ID = 1001
    const val ACTION_START = "ROADCAM_START"
    const val ACTION_STOP = "ROADCAM_STOP"
    const val EXTRA_OUTPUT_PATH = "output_path"
    private const val TAG = "RecordingService"
  }

  private var camera: Camera? = null
  private var mediaRecorder: MediaRecorder? = null
  private var isRecording: Boolean = false
  private var currentOutputPath: String? = null

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> {
        val outputPath = intent.getStringExtra(EXTRA_OUTPUT_PATH)
        Log.d(TAG, "Start command, outputPath=$outputPath")
        if (!isRecording && startRecording(outputPath)) {
          startForeground(NOTIFICATION_ID, buildNotification())
        } else if (!isRecording) {
          // 启动失败，直接停止服务
          stopSelf()
        }
      }
      ACTION_STOP -> {
        Log.d(TAG, "Stop command")
        stopRecording()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
      }
    }
    return START_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Roadcam Recording",
        NotificationManager.IMPORTANCE_LOW
      )
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val launchIntent = Intent(this, MainActivity::class.java)
    val pendingIntent = PendingIntent.getActivity(
      this,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
    )

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("正在后台录制视频")
      .setContentText("锁屏后也会继续录制")
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .build()
  }

  private fun startRecording(outputPath: String?): Boolean {
    if (outputPath.isNullOrEmpty()) {
      Log.e(TAG, "startRecording: outputPath is null")
      return false
    }
    return try {
      releaseResources()

      // 打开后置摄像头
      camera = Camera.open(Camera.CameraInfo.CAMERA_FACING_BACK).apply {
        setDisplayOrientation(90)
        // 无需真实预览界面，使用一个虚拟 SurfaceTexture
        val texture = SurfaceTexture(10)
        setPreviewTexture(texture)
        startPreview()
        unlock()
      }

      mediaRecorder = MediaRecorder().apply {
        setCamera(camera)
        setAudioSource(MediaRecorder.AudioSource.CAMCORDER)
        setVideoSource(MediaRecorder.VideoSource.CAMERA)
        setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        setVideoEncoder(MediaRecorder.VideoEncoder.H264)
        // 编码参数可以视设备能力调整
        setVideoEncodingBitRate(5_000_000)
        setVideoFrameRate(30)
        setVideoSize(1280, 720)
        setOrientationHint(90)
        setOutputFile(outputPath)
        prepare()
        start()
      }

      currentOutputPath = outputPath
      isRecording = true
      Log.d(TAG, "startRecording success: $outputPath")
      true
    } catch (e: Exception) {
      Log.e(TAG, "startRecording error", e)
      releaseResources()
      false
    }
  }

  private fun stopRecording() {
    if (!isRecording) return
    try {
      mediaRecorder?.apply {
        try {
          stop()
        } catch (e: Exception) {
          Log.e(TAG, "MediaRecorder stop error", e)
        }
      }
    } finally {
      releaseResources()
      isRecording = false
      Log.d(TAG, "Recording stopped, file=$currentOutputPath")
      currentOutputPath = null
    }
  }

  private fun releaseResources() {
    try {
      mediaRecorder?.reset()
      mediaRecorder?.release()
    } catch (_: Exception) {
    }
    mediaRecorder = null

    try {
      camera?.apply {
        try {
          stopPreview()
        } catch (_: Exception) {
        }
        release()
      }
    } catch (_: Exception) {
    }
    camera = null
  }

  override fun onDestroy() {
    stopRecording()
    super.onDestroy()
  }
}

