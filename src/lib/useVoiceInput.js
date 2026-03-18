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

  const startListening = useCallback(() => {
    if (!SpeechRecognition || !activeRef.current) return;
    // Abort any existing session
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    recognition.continuous = false;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event) => {
      // Try each alternative — first one that parses to a valid number wins
      let matched = false;
      for (let i = 0; i < event.results[0].length; i++) {
        const text = event.results[0][i].transcript.trim();
        const num = wordsToNumber(text);
        if (!isNaN(num)) {
          setTranscript(text);
          onResultRef.current(num);
          matched = true;
          break;
        }
      }
      if (!matched) {
        // None parsed — show what we heard
        const heard = event.results[0][0].transcript.trim();
        setTranscript(heard);
        setError("didn't catch a number");
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
        // Silent — just restart
        setError(null);
      } else if (event.error === "not-allowed") {
        setError("mic permission denied");
      } else if (event.error !== "aborted") {
        setError(event.error);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      // Auto-restart if still active
      if (activeRef.current) {
        restartTimeoutRef.current = setTimeout(() => {
          if (activeRef.current) startListening();
        }, 150);
      }
    };

    try {
      recognition.start();
    } catch {
      setError("could not start mic");
      setIsListening(false);
    }
  }, []);

  // Auto-start when active becomes true, stop when false
  useEffect(() => {
    if (active) {
      // Small delay to let the session screen render
      const t = setTimeout(() => startListening(), 300);
      return () => clearTimeout(t);
    } else {
      stopListening();
    }
  }, [active, startListening, stopListening]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimeout(restartTimeoutRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, []);

  return { isListening, transcript, error, startListening, stopListening };
}
