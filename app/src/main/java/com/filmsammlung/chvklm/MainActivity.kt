package com.filmsammlung.chvklm

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintManager
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.Keep
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import com.filmsammlung.chvklm.ui.theme.MyApplicationTheme
import java.io.ByteArrayInputStream

private const val LOCAL_ORIGIN = "https://filmsammlung.local"
private const val APP_LINK_HOST = "filmsammlung.github.io"
private const val KEY_LAST_HANDLED_INTENT_URI = "last_handled_intent_uri"

class MainActivity : ComponentActivity() {
  private var pendingInvitePayload by mutableStateOf<String?>(null)
  private var lastHandledIntentUri: String? = null

  private fun extractInvitePayload(intent: Intent?): Pair<String, String>? {
    val rawUri = intent?.dataString?.trim().orEmpty()
    if (rawUri.isNotEmpty()) {
      return when (val parsed = InviteDeepLinkParser.parse(rawUri)) {
        is InviteParseResult.Valid -> rawUri to parsed.code
        is InviteParseResult.Invalid -> rawUri to parsed.rawUri
        InviteParseResult.None -> null
      }
    }
    val extraRaw = (
      intent?.getStringExtra("invite_code")
        ?: intent?.getStringExtra("code")
        ?: intent?.getStringExtra("group")
      )?.trim().orEmpty()
    if (extraRaw.isNotEmpty()) {
      return when (val parsed = InviteDeepLinkParser.parse("https://$APP_LINK_HOST/invite?code=${Uri.encode(extraRaw)}")) {
        is InviteParseResult.Valid -> "extra:$extraRaw" to parsed.code
        is InviteParseResult.Invalid -> "extra:$extraRaw" to parsed.rawUri
        InviteParseResult.None -> null
      }
    }
    return null
  }

  private fun handleIncomingIntent(intent: Intent?) {
    val extracted = extractInvitePayload(intent) ?: return
    val (intentKey, payload) = extracted
    if (intentKey == lastHandledIntentUri) return
    lastHandledIntentUri = intentKey
    pendingInvitePayload = payload
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    lastHandledIntentUri = savedInstanceState?.getString(KEY_LAST_HANDLED_INTENT_URI)
    handleIncomingIntent(intent)
    enableEdgeToEdge()
    setContent {
      MyApplicationTheme {
        Surface(modifier = Modifier.fillMaxSize().safeDrawingPadding()) {
          FilmsammlungWebViewScreen(
            pendingInvitePayload = pendingInvitePayload,
            onInviteDispatched = { pendingInvitePayload = null }
          )
        }
      }
    }
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    outState.putString(KEY_LAST_HANDLED_INTENT_URI, lastHandledIntentUri)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    lastHandledIntentUri = null
    handleIncomingIntent(intent)
  }

  override fun onResume() {
    super.onResume()
    handleIncomingIntent(intent)
  }
}

@Keep
private class AndroidDownloadBridge(private val context: Context) {
  @Keep
  @JavascriptInterface
  fun saveBase64File(base64Data: String, mimeType: String, fileName: String) {
    val cleanName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifBlank { "export.bin" }
    val bytes = Base64.decode(base64Data.substringAfter(","), Base64.DEFAULT)

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val resolvedMime = when {
          cleanName.endsWith(".json", ignoreCase = true) -> "application/json"
          cleanName.endsWith(".csv", ignoreCase = true) -> "text/csv"
          cleanName.endsWith(".xlsx", ignoreCase = true) -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          else -> mimeType.ifBlank { "application/octet-stream" }
        }
        val values = ContentValues().apply {
          put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
          put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
          put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
          put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
        if (uri != null) {
          context.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
          val doneValues = ContentValues().apply {
            put(MediaStore.Downloads.IS_PENDING, 0)
          }
          context.contentResolver.update(uri, doneValues, null, null)
        }
      } else {
        val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        if (dir != null) {
          java.io.File(dir, cleanName).writeBytes(bytes)
        }
      }
      android.os.Handler(context.mainLooper).post {
        Toast.makeText(context, "Gespeichert unter Downloads: $cleanName", Toast.LENGTH_LONG).show()
      }
    } catch (e: Exception) {
      android.os.Handler(context.mainLooper).post {
        Toast.makeText(context, "Download fehlgeschlagen: ${e.message}", Toast.LENGTH_LONG).show()
      }
    }
  }
}

@Keep
private class AndroidPrintBridge(
  private val context: Context,
  private val webViewProvider: () -> WebView?
) {
  @Keep
  @JavascriptInterface
  fun printPage(jobName: String?) {
    val webView = webViewProvider() ?: return
    val cleanTitle = (jobName ?: "Filmsammlung").trim().ifBlank { "Filmsammlung" }
    webView.post {
      try {
        val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager
        if (printManager == null) {
          Toast.makeText(context, "Druckdienst ist auf diesem Gerät nicht verfügbar.", Toast.LENGTH_LONG).show()
          return@post
        }
        val baseAdapter = webView.createPrintDocumentAdapter(cleanTitle)
        val wrappedAdapter = object : PrintDocumentAdapter() {
          override fun onStart() {
            baseAdapter.onStart()
          }

          override fun onLayout(
            oldAttributes: PrintAttributes?,
            newAttributes: PrintAttributes,
            cancellationSignal: CancellationSignal?,
            callback: LayoutResultCallback,
            extras: Bundle?
          ) {
            baseAdapter.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras)
          }

          override fun onWrite(
            pages: Array<out PageRange>?,
            destination: ParcelFileDescriptor?,
            cancellationSignal: CancellationSignal?,
            callback: WriteResultCallback
          ) {
            baseAdapter.onWrite(pages, destination, cancellationSignal, callback)
          }

          override fun onFinish() {
            try {
              baseAdapter.onFinish()
            } finally {
              webView.post {
                webView.evaluateJavascript("window.onNativePrintFinished && window.onNativePrintFinished();", null)
              }
            }
          }
        }
        printManager.print(
          cleanTitle,
          wrappedAdapter,
          PrintAttributes.Builder().build()
        )
      } catch (e: Exception) {
        Toast.makeText(context, "Drucken fehlgeschlagen: ${e.message}", Toast.LENGTH_LONG).show()
        webView.evaluateJavascript("window.onNativePrintFinished && window.onNativePrintFinished();", null)
      }
    }
  }
}

@Keep
private class AndroidWidgetBridge(private val context: Context) {
  @Keep
  @JavascriptInterface
  fun syncMoviesSnapshot(snapshotJson: String?) {
    val payload = snapshotJson ?: "[]"
    RandomMovieWidgetProvider.saveSnapshotAndRefresh(context.applicationContext, payload)
  }
}

@Keep
private class AndroidBarcodeBridge(
  private val activityProvider: () -> Activity?,
  private val webViewProvider: () -> WebView?
) {
  @Keep
  @JavascriptInterface
  fun scanBarcode() {
    val webView = webViewProvider() ?: return
    webView.post {
      val activity = activityProvider()
      if (activity == null || activity.isFinishing) {
        webView.evaluateJavascript(
          "window.onBarcodeScanError && window.onBarcodeScanError('Scanner konnte nicht gestartet werden.');",
          null
        )
        return@post
      }
      BarcodeScannerHelper.startScan(
        activity = activity,
        onResult = { code, formatName ->
          val qCode = org.json.JSONObject.quote(code)
          val qFmt = org.json.JSONObject.quote(formatName)
          webView.post {
            webView.evaluateJavascript(
              "window.onBarcodeScanResult && window.onBarcodeScanResult($qCode, $qFmt);",
              null
            )
          }
        },
        onCancel = {
          webView.post {
            webView.evaluateJavascript(
              "window.onBarcodeScanCancelled && window.onBarcodeScanCancelled();",
              null
            )
          }
        },
        onError = { message ->
          val qMsg = org.json.JSONObject.quote(message)
          webView.post {
            webView.evaluateJavascript(
              "window.onBarcodeScanError && window.onBarcodeScanError($qMsg);",
              null
            )
          }
        }
      )
    }
  }

  @Keep
  @JavascriptInterface
  fun copyToClipboard(text: String) {
    val activity = activityProvider() ?: return
    activity.runOnUiThread {
      try {
        val clipboard = activity.getSystemService(Context.CLIPBOARD_SERVICE) as? android.content.ClipboardManager
        val clip = android.content.ClipData.newPlainText("Filmsammlung", text)
        clipboard?.setPrimaryClip(clip)
        Toast.makeText(activity, "In Zwischenablage kopiert", Toast.LENGTH_SHORT).show()
      } catch (_: Exception) {}
    }
  }

  @Keep
  @JavascriptInterface
  fun openWebSearch(query: String) {
    val activity = activityProvider() ?: return
    activity.runOnUiThread {
      val trimmed = query.trim()
      if (trimmed.isEmpty()) return@runOnUiThread
      try {
        val intent = Intent(Intent.ACTION_WEB_SEARCH).apply {
          putExtra(android.app.SearchManager.QUERY, trimmed)
        }
        activity.startActivity(intent)
      } catch (_: Exception) {
        try {
          val url = Uri.parse("https://www.google.com/search?q=${Uri.encode(trimmed)}")
          activity.startActivity(Intent(Intent.ACTION_VIEW, url))
        } catch (_: Exception) {}
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun FilmsammlungWebViewScreen(
  pendingInvitePayload: String? = null,
  onInviteDispatched: () -> Unit = {}
) {
  var webViewRef by remember { mutableStateOf<WebView?>(null) }
  var isPageLoaded by remember { mutableStateOf(false) }
  val callbackHolder = remember { object { var pending: ValueCallback<Array<Uri>>? = null } }

  LaunchedEffect(webViewRef, isPageLoaded, pendingInvitePayload) {
    val view = webViewRef ?: return@LaunchedEffect
    val payload = pendingInvitePayload ?: return@LaunchedEffect
    if (!isPageLoaded || payload.isBlank()) return@LaunchedEffect
    val quoted = org.json.JSONObject.quote(payload)
    view.evaluateJavascript(
      "window.handleIncomingInviteCode && window.handleIncomingInviteCode($quoted);",
      null
    )
    onInviteDispatched()
  }

  val filePickerLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.StartActivityForResult()
  ) { result ->
    val uris: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK) {
      val data = result.data
      when {
        data?.clipData != null && data.clipData!!.itemCount > 0 -> {
          Array(data.clipData!!.itemCount) { idx -> data.clipData!!.getItemAt(idx).uri }
        }
        data?.data != null -> arrayOf(data.data!!)
        else -> null
      }
    } else {
      null
    }
    callbackHolder.pending?.onReceiveValue(uris)
    callbackHolder.pending = null
  }

  BackHandler(enabled = webViewRef?.canGoBack() == true) {
    webViewRef?.goBack()
  }

  AndroidView(
    modifier = Modifier.fillMaxSize(),
    factory = { ctx ->
      WebView(ctx).apply {
        settings.apply {
          javaScriptEnabled = true
          domStorageEnabled = true
          databaseEnabled = true
          useWideViewPort = true
          loadWithOverviewMode = false
          allowFileAccess = false
          allowContentAccess = true
          mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
          loadsImagesAutomatically = true
        }

        addJavascriptInterface(AndroidDownloadBridge(ctx), "AndroidDownloadBridge")
        addJavascriptInterface(AndroidPrintBridge(ctx) { webViewRef }, "AndroidPrintBridge")
        addJavascriptInterface(AndroidWidgetBridge(ctx), "AndroidWidgetBridge")
        addJavascriptInterface(
          AndroidBarcodeBridge(
            activityProvider = { ctx as? Activity },
            webViewProvider = { webViewRef }
          ),
          "AndroidBarcodeBridge"
        )

        setDownloadListener { url, _, contentDisposition, mimeType, _ ->
          if (url.startsWith("blob:") || url.startsWith("data:")) {
            val guessedName = contentDisposition
              ?.substringAfter("filename=", "")
              ?.trim('"', ' ')
              ?.ifBlank { "filmsammlung_export" }
              ?: "filmsammlung_export"
            val js = """
              (async function() {
                try {
                  const resp = await fetch(${org.json.JSONObject.quote(url)});
                  const blob = await resp.blob();
                  const reader = new FileReader();
                  reader.onloadend = function() {
                    window.AndroidDownloadBridge.saveBase64File(
                      reader.result,
                      ${org.json.JSONObject.quote(mimeType ?: "application/octet-stream")},
                      ${org.json.JSONObject.quote(guessedName)}
                    );
                  };
                  reader.readAsDataURL(blob);
                } catch (e) {}
              })();
            """.trimIndent()
            evaluateJavascript(js, null)
          }
        }

        webViewClient = object : WebViewClient() {
          override fun shouldOverrideUrlLoading(
            view: WebView?,
            request: WebResourceRequest?
          ): Boolean {
            val url = request?.url ?: return false
            if (url.scheme == "https" && url.host == "filmsammlung.local") {
              return false
            }
            if ((url.scheme == "https" && url.host.equals(APP_LINK_HOST, ignoreCase = true) && (url.path?.startsWith("/invite") == true)) ||
              url.scheme == "filmsammlung" || url.scheme == "app"
            ) {
              val payload = when (val parsed = InviteDeepLinkParser.parse(url.toString())) {
                is InviteParseResult.Valid -> parsed.code
                is InviteParseResult.Invalid -> parsed.rawUri
                InviteParseResult.None -> null
              }
              if (payload != null) {
                val quoted = org.json.JSONObject.quote(payload)
                view?.evaluateJavascript(
                  "window.handleIncomingInviteCode && window.handleIncomingInviteCode($quoted);",
                  null
                )
              }
              return true
            }
            if (url.scheme == "https" || url.scheme == "http") {
              try {
                ctx.startActivity(Intent(Intent.ACTION_VIEW, url))
              } catch (_: Exception) {}
              return true
            }
            return true
          }

          override fun shouldInterceptRequest(
            view: WebView?,
            request: WebResourceRequest?
          ): WebResourceResponse? {
            val reqUrl = request?.url ?: return null
            if (reqUrl.scheme == "https" && reqUrl.host == "filmsammlung.local") {
              val rawPath = reqUrl.path?.trimStart('/') ?: "filmsammlung.html"
              val assetPath = if (rawPath.isBlank() || rawPath == "/") "filmsammlung.html" else rawPath
              if (assetPath.contains("..")) {
                return WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", emptyMap(), ByteArrayInputStream(ByteArray(0)))
              }
              return try {
                val stream = ctx.assets.open(assetPath)
                val mime = when {
                  assetPath.endsWith(".html") -> "text/html"
                  assetPath.endsWith(".css") -> "text/css"
                  assetPath.endsWith(".js") -> "application/javascript"
                  assetPath.endsWith(".json") -> "application/json"
                  else -> "application/octet-stream"
                }
                WebResourceResponse(
                  mime,
                  "utf-8",
                  200,
                  "OK",
                  mapOf("Access-Control-Allow-Origin" to LOCAL_ORIGIN),
                  stream
                )
              } catch (_: Exception) {
                WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
              }
            }
            return super.shouldInterceptRequest(view, request)
          }

          override fun onPageFinished(view: WebView?, url: String?) {
            super.onPageFinished(view, url)
            val hookScript = """
              (function() {
                if (window.__androidPrintHooked) return;
                window.__androidPrintHooked = true;
                window.print = function() {
                  if (window.AndroidPrintBridge && typeof window.AndroidPrintBridge.printPage === 'function') {
                    window.AndroidPrintBridge.printPage(document.title || 'Filmsammlung');
                  }
                };
                if (window.__androidDownloadHooked) return;
                window.__androidDownloadHooked = true;
                document.addEventListener('click', function(e) {
                  const link = e.target && e.target.closest ? e.target.closest('a[download]') : null;
                  if (!link || !link.href || (!link.href.startsWith('blob:') && !link.href.startsWith('data:'))) return;
                  e.preventDefault();
                  const fileName = link.getAttribute('download') || 'filmsammlung_export';
                  fetch(link.href).then(r => r.blob()).then(blob => {
                    const reader = new FileReader();
                    reader.onloadend = function() {
                      window.AndroidDownloadBridge.saveBase64File(reader.result, blob.type || 'application/octet-stream', fileName);
                    };
                    reader.readAsDataURL(blob);
                  });
                }, true);
              })();
            """.trimIndent()
            view?.evaluateJavascript(hookScript, null)
            isPageLoaded = true
          }
        }

        webChromeClient = object : WebChromeClient() {
          override fun onShowFileChooser(
            webView: WebView?,
            filePathCallback: ValueCallback<Array<Uri>>?,
            fileChooserParams: FileChooserParams?
          ): Boolean {
            callbackHolder.pending?.onReceiveValue(null)
            callbackHolder.pending = filePathCallback

            // ACTION_GET_CONTENT with */* (no EXTRA_MIME_TYPES restriction) ensures .json, .xlsx, .csv, .txt
            // are visible and selectable in Android file explorers regardless of provider MIME mapping.
            val getContentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
              addCategory(Intent.CATEGORY_OPENABLE)
              type = "*/*"
            }
            val chooser = Intent.createChooser(getContentIntent, "Datei auswählen")
            return try {
              filePickerLauncher.launch(chooser)
              true
            } catch (_: Exception) {
              callbackHolder.pending?.onReceiveValue(null)
              callbackHolder.pending = null
              false
            }
          }

          override fun onJsAlert(
            view: WebView?,
            url: String?,
            message: String?,
            result: JsResult?
          ): Boolean {
            AlertDialog.Builder(ctx)
              .setMessage(message ?: "")
              .setPositiveButton(android.R.string.ok) { _, _ -> result?.confirm() }
              .setOnCancelListener { result?.cancel() }
              .show()
            return true
          }

          override fun onJsConfirm(
            view: WebView?,
            url: String?,
            message: String?,
            result: JsResult?
          ): Boolean {
            AlertDialog.Builder(ctx)
              .setMessage(message ?: "")
              .setPositiveButton(android.R.string.ok) { _, _ -> result?.confirm() }
              .setNegativeButton(android.R.string.cancel) { _, _ -> result?.cancel() }
              .setOnCancelListener { result?.cancel() }
              .show()
            return true
          }

          override fun onJsPrompt(
            view: WebView?,
            url: String?,
            message: String?,
            defaultValue: String?,
            result: JsPromptResult?
          ): Boolean {
            val input = EditText(ctx).apply { setText(defaultValue ?: "") }
            AlertDialog.Builder(ctx)
              .setMessage(message ?: "")
              .setView(input)
              .setPositiveButton(android.R.string.ok) { _, _ ->
                result?.confirm(input.text?.toString() ?: "")
              }
              .setNegativeButton(android.R.string.cancel) { _, _ -> result?.cancel() }
              .setOnCancelListener { result?.cancel() }
              .show()
            return true
          }
        }

        loadUrl("$LOCAL_ORIGIN/filmsammlung.html")
        webViewRef = this
      }
    }
  )
}
