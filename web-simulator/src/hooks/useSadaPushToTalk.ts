import { useCallback, useEffect, useRef, useState } from 'react';
import { VoiceState } from '../types/assistant';
import { stopSpeaking } from '../lib/tts';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

/**
 * Push-to-Talk + Instant Mute/Stop (Gemini Live style):
 * - Auto-stops at end of utterance (no open hot mic picking up ambient noise)
 * - Mute/Stop freezes incoming audio immediately WITHOUT erasing already captured text
 */
export function useSadaPushToTalk(options: {
  sttLanguage: 'multi' | 'ar' | 'en';
  onUtteranceFinal: (transcript: string, durationSec: number, latencyMs: number) => void;
  onVoiceError?: (message: string) => void;
}) {
  const { sttLanguage, onUtteranceFinal, onVoiceError } = options;

  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [interimText, setInterimText] = useState('');
  const [capturedDraft, setCapturedDraft] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>(new Array(12).fill(4));
  const [elapsedSec, setElapsedSec] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const latestBufferRef = useRef<string>('');
  const mutePreserveModeRef = useRef<boolean>(false);

  const onFinalRef = useRef(onUtteranceFinal);
  onFinalRef.current = onUtteranceFinal;
  const onErrorRef = useRef(onVoiceError);
  onErrorRef.current = onVoiceError;

  const cleanupAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setAudioLevels(new Array(12).fill(4));
  }, []);

  /**
   * Instant Stop / Mute (Gemini Live pattern):
   * Immediately blocks incoming microphone audio and keeps whatever text was captured so far
   * ready for editing or sending, never deleting previously sent messages.
   */
  const muteAndFreezeListening = useCallback(() => {
    mutePreserveModeRef.current = true;
    const preserved = latestBufferRef.current.trim();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    cleanupAudioMeter();
    if (preserved) {
      setCapturedDraft(preserved);
    }
    setInterimText('');
    setVoiceState('IDLE');
  }, [cleanupAudioMeter]);

  const stopListeningAndSend = useCallback(() => {
    mutePreserveModeRef.current = false;
    const textToSend = latestBufferRef.current.trim();
    const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const latencyMs = Math.max(15, Date.now() - startedAtRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    cleanupAudioMeter();
    latestBufferRef.current = '';
    setInterimText('');
    setCapturedDraft('');
    if (textToSend) {
      onFinalRef.current(textToSend, durationSec, latencyMs);
    } else {
      setVoiceState('IDLE');
    }
  }, [cleanupAudioMeter]);

  const interruptSpeaking = useCallback(() => {
    stopSpeaking();
    setVoiceState('IDLE');
  }, []);

  const clearDraft = useCallback(() => {
    setCapturedDraft('');
  }, []);

  const startPushToTalk = useCallback(async () => {
    setMicError(null);
    stopSpeaking();
    mutePreserveModeRef.current = false;
    latestBufferRef.current = '';
    setCapturedDraft('');
    setElapsedSec(0);
    startedAtRef.current = Date.now();

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      const msg = 'متصفحك لا يدعم التعرف الصوتي المباشر؛ يمكنك الكتابة مباشرة أو استخدام متصفح Chrome على أندرويد.';
      setMicError(msg);
      onErrorRef.current?.(msg);
      return;
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        streamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          const src = ctx.createMediaStreamSource(stream);
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(bins);
            const next = Array.from({ length: 12 }, (_, idx) => {
              const v = bins[idx * 2] ?? 0;
              return Math.max(4, Math.min(28, Math.round((v / 255) * 28)));
            });
            setAudioLevels(next);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Proceed with SpeechRecognition even if AudioContext visualization is unavailable
      }
    }

    timerRef.current = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000)));
    }, 500);

    const rec = new SpeechRecCtor();
    rec.lang = sttLanguage === 'en' ? 'en-US' : 'ar-SA';
    rec.continuous = false; // Automatically ends once user finishes speaking a sentence
    rec.interimResults = true;
    recognitionRef.current = rec;

    let capturedFinal = '';
    setVoiceState('LISTENING');
    setInterimText('');

    rec.onresult = (event) => {
      setVoiceState('TRANSCRIBING');
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript ?? '';
        if (res.isFinal) {
          capturedFinal += `${txt} `;
        } else {
          interim += txt;
        }
      }
      const combined = (capturedFinal + interim).trim();
      latestBufferRef.current = combined;
      setInterimText(combined);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed') {
        const msg = 'تم رفض إذن الميكروفون. فعّل الإذن أو استخدم الإدخال النصي.';
        setMicError(msg);
        onErrorRef.current?.(msg);
      } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
        const msg = `تعذر التقاط الصوت (${ev.error}).`;
        setMicError(msg);
        onErrorRef.current?.(msg);
      }
      cleanupAudioMeter();
      setVoiceState('IDLE');
    };

    rec.onend = () => {
      cleanupAudioMeter();
      const textToSend = (capturedFinal.trim() || latestBufferRef.current).trim();
      const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const latencyMs = Math.max(20, Date.now() - startedAtRef.current);
      recognitionRef.current = null;
      setInterimText('');

      if (mutePreserveModeRef.current) {
        if (textToSend) setCapturedDraft(textToSend);
        setVoiceState('IDLE');
        return;
      }

      latestBufferRef.current = '';
      if (textToSend) {
        onFinalRef.current(textToSend, durationSec, latencyMs);
      } else {
        setVoiceState('IDLE');
      }
    };

    try {
      rec.start();
    } catch {
      cleanupAudioMeter();
      setVoiceState('IDLE');
    }
  }, [cleanupAudioMeter, sttLanguage]);

  useEffect(() => {
    return () => {
      muteAndFreezeListening();
    };
  }, [muteAndFreezeListening]);

  return {
    voiceState,
    setVoiceState,
    interimText,
    capturedDraft,
    clearDraft,
    micError,
    audioLevels,
    elapsedSec,
    startPushToTalk,
    stopListening: stopListeningAndSend,
    muteAndFreezeListening,
    interruptSpeaking,
  };
}
