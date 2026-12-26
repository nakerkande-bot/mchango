package cd.mchango.mchango

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.provider.Telephony
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.util.concurrent.Executors

/**
 * SMS de paiement récents, avec l'accord du membre (spec/cycles.md).
 * Le tri se fait ici : les SMS des proches et ceux sans montant ne sortent jamais de cette classe.
 */
class SmsReader(private val activity: Activity) : MethodChannel.MethodCallHandler {
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var pending: MethodChannel.Result? = null

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "granted" -> result.success(granted())
            "request" -> request(result)
            "settings" -> {
                val uri = Uri.fromParts("package", activity.packageName, null)
                activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, uri))
                result.success(null)
            }
            "recent" -> recent((call.argument<Int>("days") ?: 3).coerceIn(1, 31), result)
            else -> result.notImplemented()
        }
    }

    private fun granted() =
        ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED

    private fun request(result: MethodChannel.Result) {
        if (granted()) return result.success("granted")
        // Une demande à la fois
        if (pending != null) return result.success("denied")
        pending = result
        ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.READ_SMS), REQUEST)
    }

    fun onPermissionResult(requestCode: Int) {
        if (requestCode != REQUEST) return
        val answer = when {
            granted() -> "granted"
            ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.READ_SMS) -> "denied"
            // Android ne posera plus la question : il faut passer par les réglages
            else -> "blocked"
        }
        pending?.success(answer)
        pending = null
    }

    private fun recent(days: Int, result: MethodChannel.Result) {
        if (!granted()) return result.success(emptyList<Any>())
        worker.execute {
            val found = runCatching { read(days) }
            main.post {
                found.fold({ result.success(it) }, { result.error("sms", "lecture impossible", null) })
            }
        }
    }

    private fun read(days: Int): List<Map<String, Any>> {
        val since = System.currentTimeMillis() - days * 24L * 60 * 60 * 1000
        val list = mutableListOf<Map<String, Any>>()
        activity.contentResolver.query(
            Telephony.Sms.Inbox.CONTENT_URI,
            arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
            "${Telephony.Sms.DATE} > ?",
            arrayOf(since.toString()),
            "${Telephony.Sms.DATE} DESC",
        )?.use { c ->
            while (c.moveToNext() && list.size < MAX) {
                val sender = c.getString(0) ?: continue
                val body = c.getString(1) ?: continue
                if (!fromService(sender) || !MONEY.containsMatchIn(body)) continue
                list.add(mapOf("sender" to sender, "body" to body, "at" to c.getLong(2)))
            }
        }
        return list
    }

    /** Un opérateur écrit avec un nom (« AirtelMoney ») ou un numéro court ; une personne, avec un numéro entier. */
    private fun fromService(sender: String) = sender.any { it.isLetter() } || sender.count { it.isDigit() } <= 6

    private companion object {
        const val REQUEST = 4107
        const val MAX = 200
        val MONEY = Regex("\\d\\s*(USD|CDF|FC|\\$)|(USD|CDF|FC|\\$)\\s*\\d", RegexOption.IGNORE_CASE)
    }
}
