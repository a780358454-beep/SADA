import { PlatformConfig } from '../types/assistant';

export interface TtsAvailabilityStatus {
  supported: boolean;
  arabicVoiceCount: number;
  englishVoiceCount: number;
  arabicAvailable: boolean;
  sampleVoiceName: string | null;
  voices: Array<{ voiceURI: string; name: string; lang: string }>;
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;

/**
 * Mirrors Android TextToSpeech.isLanguageAvailable(Locale("ar")) check
 * and returns available system voices so the user can pick the best one.
 */
export function checkTtsLanguageAvailability(): TtsAvailabilityStatus {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      supported: false,
      arabicVoiceCount: 0,
      englishVoiceCount: 0,
      arabicAvailable: false,
      sampleVoiceName: null,
      voices: [],
    };
  }

  const rawVoices = window.speechSynthesis.getVoices();
  const arVoices = rawVoices.filter((v) => v.lang.toLowerCase().startsWith('ar'));
  const enVoices = rawVoices.filter((v) => v.lang.toLowerCase().startsWith('en'));

  return {
    supported: true,
    arabicVoiceCount: arVoices.length,
    englishVoiceCount: enVoices.length,
    arabicAvailable: arVoices.length > 0,
    sampleVoiceName: arVoices[0]?.name ?? rawVoices[0]?.name ?? null,
    voices: rawVoices.map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
    })),
  };
}

/**
 * Cleans markdown/URLs/symbols so Arabic & mixed speech flows naturally without reading symbols aloud.
 */
export function cleanSpeechText(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[*_`~#<>[\]{}|]/g, ' ')
    .replace(/[«»"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSpeechSentences(text: string): string[] {
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.!؟،؛])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Merge tiny fragments so cadence stays smooth
  const merged: string[] = [];
  for (const part of rawParts) {
    const prev = merged[merged.length - 1];
    if (prev && prev.length < 28 && prev.length + part.length < 110) {
      merged[merged.length - 1] = `${prev} ${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged.length > 0 ? merged : [cleaned];
}

export function stopSpeaking(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // Ignore cleanup errors
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakLocally(
  text: string,
  rate = 1.0,
  pitch = 1.0,
  preferredVoiceURI = '',
  onSentenceStart?: (index: number, total: number) => void
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const segments = splitSpeechSentences(text);
      if (segments.length === 0) {
        resolve(false);
        return;
      }

      const voices = window.speechSynthesis.getVoices();
      let interrupted = false;

      const speakAt = (idx: number) => {
        if (interrupted || idx >= segments.length) {
          resolve(!interrupted);
          return;
        }

        const chunkText = segments[idx];
        const utterance = new SpeechSynthesisUtterance(chunkText);
        const isMostlyEnglish =
          /[A-Za-z]{4,}/.test(chunkText) && !/[\u0600-\u06FF]/.test(chunkText);

        const userSelectedVoice = preferredVoiceURI
          ? voices.find((v) => v.voiceURI === preferredVoiceURI)
          : undefined;

        const autoPreferred = isMostlyEnglish
          ? voices.find((v) => v.lang.toLowerCase().startsWith('en'))
          : voices.find((v) => v.lang.toLowerCase().startsWith('ar') && v.name.toLowerCase().includes('natural')) ??
            voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

        const chosenVoice = userSelectedVoice ?? autoPreferred;
        if (chosenVoice) utterance.voice = chosenVoice;
        utterance.lang = chosenVoice?.lang ?? (isMostlyEnglish ? 'en-US' : 'ar-SA');
        utterance.rate = Math.max(0.6, Math.min(1.8, rate));
        utterance.pitch = Math.max(0.8, Math.min(1.2, pitch));

        onSentenceStart?.(idx, segments.length);

        let settled = false;
        const finishChunk = (wasCancelled = false) => {
          if (settled) return;
          settled = true;
          if (wasCancelled) {
            interrupted = true;
            resolve(false);
            return;
          }
          speakAt(idx + 1);
        };

        utterance.onend = () => finishChunk(false);
        utterance.onerror = (ev) =>
          finishChunk(ev.error === 'interrupted' || ev.error === 'canceled');
        window.setTimeout(
          () => finishChunk(false),
          Math.min(14000, Math.max(2200, Math.round((chunkText.length * 90) / Math.max(0.6, rate))))
        );
        window.speechSynthesis.speak(utterance);
      };

      speakAt(0);
    } catch {
      resolve(false);
    }
  });
}

async function speakNeuralViaServer(
  text: string,
  voiceName: PlatformConfig['neuralVoiceName'],
  rate: number
): Promise<boolean> {
  const cleaned = cleanSpeechText(text).slice(0, 580);
  if (!cleaned) return false;

  const controller = new AbortController();
  activeAbortController = controller;

  try {
    const res = await fetch('/api/online/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleaned, voiceName }),
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { mimeType?: string; audioBase64?: string };
    if (!data.audioBase64) return false;

    const audio = new Audio(
      `data:${data.mimeType ?? 'audio/wav'};base64,${data.audioBase64}`
    );
    audio.playbackRate = Math.max(0.6, Math.min(1.8, rate));
    activeAudioEl = audio;

    return await new Promise<boolean>((resolve) => {
      audio.onended = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        resolve(true);
      };
      audio.onerror = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        resolve(false);
      };
      void audio.play().catch(() => {
        if (activeAudioEl === audio) activeAudioEl = null;
        resolve(false);
      });
    });
  } catch {
    return false;
  } finally {
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
  }
}

/**
 * Unified SADA Speech Output:
 * Uses Neural TTS via server when selected & online, otherwise uses local system TTS with speed & voice controls.
 */
export async function speakSadaResponse(
  text: string,
  config: Pick<
    PlatformConfig,
    'ttsEngine' | 'connectionMode' | 'ttsRate' | 'ttsPitch' | 'localVoiceURI' | 'neuralVoiceName'
  >
): Promise<boolean> {
  stopSpeaking();

  if (config.ttsEngine === 'neural_cloud_tts' && config.connectionMode !== 'offline') {
    const ok = await speakNeuralViaServer(text, config.neuralVoiceName, config.ttsRate);
    if (ok) return true;
  }

  return speakLocally(text, config.ttsRate, config.ttsPitch, config.localVoiceURI);
}

export function playLocalAlarmChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.28);
    });
  } catch {
    // Ignore audio context restrictions
  }
}
