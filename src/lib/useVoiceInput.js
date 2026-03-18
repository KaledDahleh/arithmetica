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
  onResultRef.current = onResult;

  // Create a fresh recognition instance for each listen session
  const startListening = useCallback(() => {
    if (!SpeechRecognition || !active) return;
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
      setTranscript("");
      setError(null);
    };

    recognition.onresult = (event) => {
      // Try each alternative — first one that parses to a valid number wins
      for (let i = 0; i < event.results[0].length; i++) {
        const text = event.results[0][i].transcript.trim();
        const num = wordsToNumber(text);
        if (!isNaN(num)) {
          setTranscript(text);
          onResultRef.current(num);
          return;
        }
      }
      // None parsed — show what we heard
      const heard = event.results[0][0].transcript.trim();
      setTranscript(heard);
      setError("didn't catch a number");
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") {
        setError("no speech detected");
      } else if (event.error === "not-allowed") {
        setError("mic permission denied");
      } else if (event.error !== "aborted") {
        setError(event.error);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch {
      setError("could not start mic");
      setIsListening(false);
    }
  }, [active]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
  }, []);

  // Cleanup on unmount or deactivation
  useEffect(() => {
    if (!active && recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
      setIsListening(false);
    }
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, [active]);

  return { isListening, transcript, error, startListening, stopListening };
}
