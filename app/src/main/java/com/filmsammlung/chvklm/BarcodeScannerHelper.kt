package com.filmsammlung.chvklm

import android.app.Activity
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

/**
 * Offline EAN/UPC barcode scanner backed by Google Play Services Code Scanner.
 * Bundles zero native .so libraries (16 KB page-size safe) and requires no CAMERA permission.
 */
object BarcodeScannerHelper {
  fun startScan(
    activity: Activity,
    onResult: (code: String, formatName: String) -> Unit,
    onCancel: () -> Unit,
    onError: (message: String) -> Unit
  ) {
    val options = GmsBarcodeScannerOptions.Builder()
      .setBarcodeFormats(Barcode.FORMAT_ALL_FORMATS)
      .enableAutoZoom()
      .build()

    val scanner = GmsBarcodeScanning.getClient(activity, options)
    scanner.startScan()
      .addOnSuccessListener { barcode ->
        val raw = barcode.rawValue?.trim().orEmpty()
        if (raw.isEmpty()) {
          onError("Kein lesbarer Barcode erkannt.")
          return@addOnSuccessListener
        }
        val fmt = when (barcode.format) {
          Barcode.FORMAT_EAN_13 -> "EAN-13"
          Barcode.FORMAT_EAN_8 -> "EAN-8"
          Barcode.FORMAT_UPC_A -> "UPC-A"
          Barcode.FORMAT_UPC_E -> "UPC-E"
          Barcode.FORMAT_QR_CODE -> "QR-Code"
          Barcode.FORMAT_CODE_128 -> "Code 128"
          Barcode.FORMAT_CODE_39 -> "Code 39"
          Barcode.FORMAT_CODE_93 -> "Code 93"
          Barcode.FORMAT_CODABAR -> "Codabar"
          Barcode.FORMAT_DATA_MATRIX -> "Data Matrix"
          Barcode.FORMAT_ITF -> "ITF"
          Barcode.FORMAT_AZTEC -> "Aztec"
          Barcode.FORMAT_PDF417 -> "PDF417"
          else -> "Barcode"
        }
        onResult(raw, fmt)
      }
      .addOnCanceledListener {
        onCancel()
      }
      .addOnFailureListener { exc ->
        val msg = exc.localizedMessage?.takeIf { it.isNotBlank() }
          ?: "Barcode-Scanner ist auf diesem Gerät nicht verfügbar."
        onError(msg)
      }
  }
}
