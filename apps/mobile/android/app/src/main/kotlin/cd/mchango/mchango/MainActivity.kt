package cd.mchango.mchango

import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

// FragmentActivity : nécessaire à la fenêtre d'empreinte (local_auth)
class MainActivity : FlutterFragmentActivity() {
    private val sms by lazy { SmsReader(this) }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "mchango/sms").setMethodCallHandler(sms)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        sms.onPermissionResult(requestCode)
    }
}
