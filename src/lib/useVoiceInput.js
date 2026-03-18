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
  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);
  const activeRef = useRef(active);
  const restartTimeoutRef = useRef(null);
  onResultRef.current = onResult;
  activeRef.current = active;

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
    recognition.continuous = true;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event) => {
      for (let r = event.results.length - 1; r >= 0; r--) {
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
      const latest = event.results[event.results.length - 1][0].transcript.trim();
      if (latest) setTranscript(latest);
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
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

  useEffect(() => {
    if (active) {
      const t = setTimeout(() => startListening(), 200);
      return () => clearTimeout(t);
    } else {
      stopListening();
    }
  }, [active, startListening, stopListening]);

  useEffect(() => {
    return () => {
      clearTimeout(restartTimeoutRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, []);

  return { isListening, transcript, error, clearTranscript, startListening, stopListening };
}
