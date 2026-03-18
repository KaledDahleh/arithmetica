import { useState, useRef, useCallback, useEffect } from 'react';

const SpeechRecognition = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : null;

export const isVoiceSupported = !!SpeechRecognition;

/**
 * Voice input hook — one fresh recognition instance per problem.
 *
 * @param {string[]} acceptedAnswers - list of strings to match against (e.g. ["14", "fourteen"])
 * @param {function} onMatch - called when transcript matches an accepted answer
 * @param {boolean} active - whether voice is currently active
 */
export function useVoiceInput({ acceptedAnswers, onMatch, active }) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState(null);
  const recognitionRef = useRef(null);
  const onMatchRef = useRef(onMatch);
  const activeRef = useRef(active);
  const acceptedRef = useRef(acceptedAnswers);
  const matchedRef = useRef(false);
  const restartTimeoutRef = useRef(null);
  onMatchRef.current = onMatch;
  activeRef.current = active;
  acceptedRef.current = acceptedAnswers;

  const stop = useCallback(() => {
    clearTimeout(restartTimeoutRef.current);
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const start = useCallback(() => {
    if (!SpeechRecognition || !activeRef.current) return;
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }
    matchedRef.current = false;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.continuous = false; // one utterance per instance — clean slate
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event) => {
      if (matchedRef.current) return;
      const accepted = acceptedRef.current || [];

      // Check every result + alternative against accepted answers
      for (let r = 0; r < event.results.length; r++) {
        for (let a = 0; a < event.results[r].length; a++) {
          const heard = event.results[r][a].transcript.trim().toLowerCase();
          for (const form of accepted) {
            if (heard === form.toLowerCase()) {
              matchedRef.current = true;
              setTranscript(heard);
              // Abort immediately — we got a match
              try { recognition.abort(); } catch {}
              onMatchRef.current();
              return;
            }
          }
        }
      }
      // No match yet — don't show raw text, keep "?"
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setError("mic permission denied");
        setIsListening(false);
      }
      // All other errors: silently let it end and restart
    };

    recognition.onend = () => {
      setIsListening(false);
      // Auto-restart if still active and we didn't match
      if (activeRef.current && !matchedRef.current) {
        restartTimeoutRef.current = setTimeout(() => {
          if (activeRef.current && !matchedRef.current) start();
        }, 50);
      }
    };

    try {
      recognition.start();
    } catch {
      setError("could not start mic");
      setIsListening(false);
    }
  }, []);

  // Reset and restart when acceptedAnswers change (= new problem)
  useEffect(() => {
    if (!active || !acceptedAnswers?.length) return;
    setTranscript("");
    matchedRef.current = false;
    // Abort current and start fresh for new problem
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch {}
    }
    const t = setTimeout(() => start(), 50);
    return () => clearTimeout(t);
  }, [acceptedAnswers, active, start]);

  // Start/stop on active change
  useEffect(() => {
    if (active) {
      const t = setTimeout(() => start(), 200);
      return () => clearTimeout(t);
    } else {
      stop();
      setTranscript("");
    }
  }, [active, start, stop]);

  // Cleanup
  useEffect(() => {
    return () => {
      clearTimeout(restartTimeoutRef.current);
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch {}
      }
    };
  }, []);

  return { isListening, transcript, error };
}
