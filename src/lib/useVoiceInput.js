import { useState, useRef, useCallback, useEffect } from 'react';
import { wordsToNumber } from './wordsToNumber.js';

const SpeechRecognition = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : null;

export const isVoiceSupported = !!SpeechRecognition;

export function useVoiceInput({ onResult, active }) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState(null);
  const [volume, setVolume] = useState(0); // 0-1 audio level
  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);
  const activeRef = useRef(active);
  const restartTimeoutRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const streamRef = useRef(null);
  onResultRef.current = onResult;
  activeRef.current = active;

  // ── Volume meter via Web Audio API ───────────────────────────────────────
  const startAudioMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        // Average of frequency bins, normalized to 0-1
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 255;
        // Boost low volumes for visibility (power curve)
        setVolume(Math.min(1, avg * 3));
        animFrameRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Mic permission issue — volume meter just won't show
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch {}
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setVolume(0);
  }, []);

  // ── Speech recognition ───────────────────────────────────────────────────
  const stopListening = useCallback(() => {
    clearTimeout(restartTimeoutRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript("");
    setError(null);
  }, []);

  const startListening = useCallback(() => {
    if (!SpeechRecognition || !activeRef.current) return;
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.continuous = true; // keep listening, don't stop after one phrase
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event) => {
      // Process from newest result backward
      for (let r = event.results.length - 1; r >= 0; r--) {
        // Try all alternatives for this result
        for (let a = 0; a < event.results[r].length; a++) {
          const text = event.results[r][a].transcript.trim();
          const num = wordsToNumber(text);
          if (!isNaN(num)) {
            setTranscript(String(num));
            onResultRef.current(num);
            return;
          }
        }
      }
      // No number found yet — show latest interim text as feedback
      const latest = event.results[event.results.length - 1][0].transcript.trim();
      if (latest) setTranscript(latest);
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
        // Silent — just let it keep going
        setError(null);
      } else if (event.error === "not-allowed") {
        setError("mic permission denied");
        setIsListening(false);
      } else if (event.error !== "aborted") {
        setError(event.error);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      // Auto-restart if still active (continuous mode can still end unexpectedly)
      if (activeRef.current) {
        restartTimeoutRef.current = setTimeout(() => {
          if (activeRef.current) startListening();
        }, 100);
      }
    };

    try {
      recognition.start();
    } catch {
      setError("could not start mic");
      setIsListening(false);
    }
  }, []);

  // Auto-start/stop when active changes
  useEffect(() => {
    if (active) {
      const t = setTimeout(() => {
        startListening();
        startAudioMeter();
      }, 200);
      return () => clearTimeout(t);
    } else {
      stopListening();
      stopAudioMeter();
    }
  }, [active, startListening, stopListening, startAudioMeter, stopAudioMeter]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimeout(restartTimeoutRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
      stopAudioMeter();
    };
  }, [stopAudioMeter]);

  return { isListening, transcript, error, volume, clearTranscript, startListening, stopListening };
}
