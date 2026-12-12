package com.sada.ai.voice

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

class SadaVoiceEngine(private val context: Context) : TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var speechRecognizer: SpeechRecognizer? = null
    private var lastPartialText = ""
    private var mutePreserveMode = false
    private var listenStartMillis = 0L

    init {
        tts = TextToSpeech(context.applicationContext, this)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val arResult = tts?.setLanguage(Locale("ar", "SA"))
            if (arResult == TextToSpeech.LANG_MISSING_DATA || arResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts?.setLanguage(Locale.US)
            }
            ttsReady = true
        }
    }

    fun speak(
        rawText: String,
        rate: Float = 1.0f,
        pitch: Float = 1.0f,
        onDone: () -> Unit = {}
    ) {
        if (!ttsReady) {
            onDone()
            return
        }
        val clean = cleanSpeechText(rawText)
        if (clean.isBlank()) {
            onDone()
            return
        }

        tts?.stop()
        tts?.setSpeechRate(rate.coerceIn(0.6f, 1.8f))
        tts?.setPitch(pitch.coerceIn(0.8f, 1.2f))

        val hasArabic = clean.any { it in '\u0600'..'\u06FF' }
        tts?.setLanguage(if (hasArabic) Locale("ar", "SA") else Locale.US)

        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = Unit
            override fun onDone(utteranceId: String?) = onDone()
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) = onDone()
        })

        tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "sada_utt_${System.currentTimeMillis()}")
    }

    fun stopSpeaking() {
        tts?.stop()
    }

    fun startPushToTalk(
        onPartial: (String) -> Unit,
        onFinal: (String, Int, Long) -> Unit,
        onMuteSavedDraft: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        stopSpeaking()
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            onError("التعرف الصوتي غير متاح حالياً؛ يمكنك الكتابة مباشرة.")
            return
        }

        mutePreserveMode = false
        lastPartialText = ""
        listenStartMillis = System.currentTimeMillis()

        speechRecognizer?.destroy()
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) = Unit
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() = Unit

                override fun onError(error: Int) {
                    if (mutePreserveMode && lastPartialText.isNotBlank()) {
                        onMuteSavedDraft(lastPartialText)
                        return
                    }
                    onError("تعذر التقاط الصوت (رمز $error)")
                }

                override fun onResults(results: Bundle?) {
                    val elapsedMs = (System.currentTimeMillis() - listenStartMillis).coerceAtLeast(300L)
                    val durationSec = (elapsedMs / 1000L).toInt().coerceAtLeast(1)
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty().ifBlank { lastPartialText }

                    if (mutePreserveMode) {
                        if (text.isNotBlank()) onMuteSavedDraft(text)
                        return
                    }

                    if (text.isNotEmpty()) {
                        onFinal(text, durationSec, elapsedMs)
                    } else {
                        onError("لم يتم التقاط كلام واضح")
                    }
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val partial = partialResults
                        ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()
                        .orEmpty()
                        .trim()
                    if (partial.isNotBlank()) {
                        lastPartialText = partial
                        onPartial(partial)
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) = Unit
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-SA")
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            }
            startListening(intent)
        }
    }

    /**
     * Gemini-Live style Mute: freezes microphone immediately WITHOUT deleting captured partial speech.
     */
    fun muteAndFreeze(): String {
        mutePreserveMode = true
        speechRecognizer?.stopListening()
        return lastPartialText
    }

    fun stopAndFinalize() {
        mutePreserveMode = false
        speechRecognizer?.stopListening()
    }

    fun release() {
        tts?.stop()
        tts?.shutdown()
        speechRecognizer?.destroy()
    }

    private fun cleanSpeechText(raw: String): String = raw
        .replace(Regex("https?://\\S+"), "")
        .replace(Regex("[*_`~#<>\\[\\]{}|«»\"]"), " ")
        .replace(Regex("\\s+"), " ")
        .trim()
}
