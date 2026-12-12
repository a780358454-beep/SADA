package com.sada.ai

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.core.content.ContextCompat
import com.sada.ai.core.OrchestratorEngine
import com.sada.ai.core.ToolRouter
import com.sada.ai.data.SadaDatabase
import com.sada.ai.security.BiometricGate
import com.sada.ai.ui.SadaApp
import com.sada.ai.voice.SadaVoiceEngine

class MainActivity : AppCompatActivity() {
    private lateinit var db: SadaDatabase
    private lateinit var toolRouter: ToolRouter
    private lateinit var orchestrator: OrchestratorEngine
    private lateinit var voiceEngine: SadaVoiceEngine

    private val micPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        db = SadaDatabase(this)
        toolRouter = ToolRouter(this, db)
        orchestrator = OrchestratorEngine(db, toolRouter)
        voiceEngine = SadaVoiceEngine(this)

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }

        setContent {
            MaterialTheme {
                Surface {
                    SadaApp(
                        db = db,
                        orchestrator = orchestrator,
                        toolRouter = toolRouter,
                        voiceEngine = voiceEngine,
                        onRequestBiometric = { title, subtitle, onSuccess ->
                            BiometricGate.requestVerification(
                                activity = this,
                                title = title,
                                subtitle = subtitle,
                                onSuccess = onSuccess,
                                onCancelOrFail = { _ -> }
                            )
                        }
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        voiceEngine.release()
        db.close()
        super.onDestroy()
    }
}
