package com.example.mobile_flutter

import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    companion object {
        private const val QR_CHANNEL = "com.guildspace.app/qr_scanner"
    }

    private var isScanning = false

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, QR_CHANNEL)
            .setMethodCallHandler { call, result ->
                if (call.method == "scanQr") {
                    if (isScanning) {
                        result.error("SCAN_IN_PROGRESS", "Pemindaian QR sedang berlangsung.", null)
                        return@setMethodCallHandler
                    }
                    isScanning = true
                    val options = GmsBarcodeScannerOptions.Builder()
                        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
                        .enableAutoZoom()
                        .build()

                    val scanner = GmsBarcodeScanning.getClient(this, options)
                    scanner.startScan()
                        .addOnSuccessListener { barcode ->
                            isScanning = false
                            result.success(barcode.rawValue)
                        }
                        .addOnCanceledListener {
                            isScanning = false
                            result.success(null)
                        }
                        .addOnFailureListener { e ->
                            isScanning = false
                            result.error(
                                "SCAN_ERROR",
                                e.localizedMessage
                                    ?: "Kamera QR scanner tidak tersedia di perangkat ini.",
                                null
                            )
                        }
                } else {
                    result.notImplemented()
                }
            }
    }
}
