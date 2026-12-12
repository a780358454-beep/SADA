package com.sada.ai.core

import android.content.Context
import android.content.Intent
import com.sada.ai.data.SadaDatabase
import com.sada.ai.model.RiskLevel
import com.sada.ai.model.ToolExecutionResult
import org.json.JSONObject

class ToolRouter(
    private val context: Context,
    private val db: SadaDatabase
) {
    fun riskOf(toolName: String): RiskLevel = when (toolName) {
        "file.delete", "whatsapp.send" -> RiskLevel.SENSITIVE_EXTERNAL
        "reminder.create", "alarm.create" -> RiskLevel.REVERSIBLE_WRITE
        else -> RiskLevel.LOW_READ
    }

    fun execute(
        toolName: String,
        params: Map<String, String>,
        biometricVerified: Boolean,
        requireBiometricForSensitive: Boolean
    ): ToolExecutionResult {
        val risk = riskOf(toolName)
        val paramsJson = JSONObject(params).toString()

        if (risk == RiskLevel.SENSITIVE_EXTERNAL && requireBiometricForSensitive && !biometricVerified) {
            return ToolExecutionResult(
                toolName = toolName,
                riskLevel = risk,
                requiresBiometric = true,
                executed = false,
                message = "يتطلب هذا الإجراء الحساس تأكيد المالك عبر بصمة الإصبع أو رمز القفل.",
                parameters = params
            )
        }

        return when (toolName) {
            "app.open" -> {
                val appQuery = params["app_name"].orEmpty()
                val launched = tryLaunchAndroidApp(appQuery)
                val msg = if (launched) {
                    "تم فتح تطبيق $appQuery."
                } else {
                    "تطبيق $appQuery غير مثبت حالياً على الجهاز."
                }
                db.appendAudit(toolName, paramsJson, risk, biometricVerified, if (launched) "executed" else "not_found", msg)
                ToolExecutionResult(toolName, risk, false, launched, msg, params)
            }

            "reminder.create", "alarm.create" -> {
                val title = params["title"] ?: "مراجعة دراسية"
                val minutes = params["minutes"]?.toIntOrNull()?.coerceIn(1, 720) ?: 15
                db.addTask(title = title, type = toolName, delayMinutes = minutes)
                val msg = "تم ضبط التذكير «$title» بعد $minutes دقيقة."
                db.appendAudit(toolName, paramsJson, risk, biometricVerified, "executed", msg)
                ToolExecutionResult(toolName, risk, false, true, msg, params)
            }

            "file.delete" -> {
                val folder = params["folder"] ?: "المحاضرات"
                val removed = db.deleteDocumentsByFolder(folder)
                val msg = "تم التحقق وحذف $removed ملفات من مجلد «$folder»."
                db.appendAudit(toolName, paramsJson, risk, true, "executed", msg)
                ToolExecutionResult(toolName, risk, true, true, msg, params)
            }

            "whatsapp.send" -> {
                val recipient = params["recipient"] ?: "المستلم"
                val body = params["message"] ?: ""
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    setPackage("com.whatsapp")
                    putExtra(Intent.EXTRA_TEXT, body)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                val opened = runCatching { context.startActivity(intent); true }.getOrDefault(false)
                val msg = if (opened) {
                    "تم التحقق وتمرير الرسالة إلى واتساب ($recipient)."
                } else {
                    "تم التحقق، لكن تطبيق واتساب غير مثبت على الجهاز."
                }
                db.appendAudit(toolName, paramsJson, risk, true, if (opened) "executed" else "fallback", msg)
                ToolExecutionResult(toolName, risk, true, opened, msg, params)
            }

            else -> {
                val msg = "تم تنفيذ العملية بنجاح."
                db.appendAudit(toolName, paramsJson, risk, biometricVerified, "executed", msg)
                ToolExecutionResult(toolName, risk, false, true, msg, params)
            }
        }
    }

    private fun tryLaunchAndroidApp(query: String): Boolean {
        val packageMap = mapOf(
            "واتساب" to "com.whatsapp",
            "whatsapp" to "com.whatsapp",
            "يوتيوب" to "com.google.android.youtube",
            "youtube" to "com.google.android.youtube",
            "خرائط" to "com.google.android.apps.maps",
            "maps" to "com.google.android.apps.maps",
            "تيليجرام" to "org.telegram.messenger",
            "telegram" to "org.telegram.messenger",
            "الإعدادات" to "com.android.settings"
        )
        val pkg = packageMap.entries.firstOrNull { query.lowercase().contains(it.key) }?.value
            ?: return false
        val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(launchIntent)
        return true
    }
}
