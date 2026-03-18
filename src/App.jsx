import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from './lib/supabase.js';
import { loadHistory, saveHistory, loadSessions, saveSessions } from './lib/storage.js';
import { makeTheme } from './lib/theme.js';
import { loadSessionsFromSupabase, reconstructHistoryFromSessions, saveSessionToSupabase, migrateLocalToSupabase } from './lib/supabaseData.js';
import {
  arrAvg, fmtTime, timeColor, dotColor, computeSessionBucketStats,
  recordTime, weightedProblem, makeProblem, parseKey,
} from './lib/math.js';

import AuthScreen from './components/AuthScreen.jsx';
import ResultsPanel from './components/ResultsPanel.jsx';
import ImproveTab from './components/ImproveTab.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import { PillToggle, DigitPicker, OpRow, SegmentedControl } from './components/UI.jsx';
import { useVoiceInput, isVoiceSupported } from './lib/useVoiceInput.js';
import { useAudioMeter } from './lib/useAudioMeter.js';

const DURATION_OPTIONS = [
  { label: "30s", value: 30 }, { label: "1 min", value: 60 },
  { label: "2 min", value: 120 }, { label: "3 min", value: 180 },
  { label: "5 min", value: 300 },
];
const MODE_OPTIONS = [{ label: "Train", value: "train" }, { label: "Improve", value: "improve" }, { label: "Scores", value: "scores" }];
const INPUT_MODE_OPTIONS = [{ label: "⌨ Keyboard", value: "keyboard" }, { label: "⏚ Voice", value: "voice" }];

export default function App() {
  const [lightMode, setLightMode] = useState(true);
  const [screen, setScreen] = useState("loading");
  const [user, setUser] = useState(null);
  const [history, setHistory] = useState({});
  const [pastSessions, setPastSessions] = useState([]);
  const [viewingSession, setViewingSession] = useState(null);
  const [showPast, setShowPast] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);

  const [trainingMode, setTrainingMode] = useState("train");
  const [ops, setOps] = useState(["+"]);
  const [addDigits, setAddDigits] = useState([[1], [1]]);
  const [mulDigits, setMulDigits] = useState([[1], [1]]);
  const [duration, setDuration] = useState(120);

  const [inputMode, setInputMode] = useState("keyboard");
  const [current, setCurrent] = useState(null);
  const [input, setInput] = useState("");
  const [solved, setSolved] = useState([]);
  const [timeLeft, setTimeLeft] = useState(120);

  const problemStartRef = useRef(null);
  const histRef = useRef({});
  const pastSessionsRef = useRef([]);
  const opsRef = useRef(ops);
  const addDigitsRef = useRef(addDigits);
  const mulDigitsRef = useRef(mulDigits);
  const modeRef = useRef("train");
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const solvedRef = useRef([]);
  const userRef = useRef(null);
  const durationRef = useRef(120);
  const weakSpotsRef = useRef([]);
  const inputModeRef = useRef("keyboard");

  const t = makeTheme(lightMode);

  // ── Auth ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const u = session?.user || null;
      setUser(u); userRef.current = u;
      if (u) { doLoadFromSupabase(u.id); } else { doLoadFromLocal(); setScreen("auth"); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user || null;
      setUser(u); userRef.current = u;
      if (u) { doLoadFromSupabase(u.id); }
    });
    return () => subscription.unsubscribe();
  }, []);

  const doLoadFromSupabase = async (userId) => {
    setSyncStatus("syncing");
    await migrateLocalToSupabase(userId);
    const sessions = await loadSessionsFromSupabase(userId);
    const h = reconstructHistoryFromSessions(sessions);
    setPastSessions(sessions); pastSessionsRef.current = sessions;
    setHistory(h); histRef.current = h;
    saveSessions(sessions); saveHistory(h);
    setSyncStatus("synced"); setScreen("home");
  };

  const doLoadFromLocal = async () => {
    const h = await loadHistory(); const ss = await loadSessions();
    setHistory(h); histRef.current = h;
    setPastSessions(ss); pastSessionsRef.current = ss;
  };

  const skipAuth = () => { doLoadFromLocal(); setScreen("home"); setSyncStatus("offline"); };
  const handleLogout = async () => { await supabase.auth.signOut(); setUser(null); userRef.current = null; setSyncStatus("offline"); setScreen("auth"); };

  useEffect(() => { opsRef.current = ops; }, [ops]);
  useEffect(() => { addDigitsRef.current = addDigits; }, [addDigits]);
  useEffect(() => { mulDigitsRef.current = mulDigits; }, [mulDigits]);
  useEffect(() => { modeRef.current = trainingMode; }, [trainingMode]);
  useEffect(() => { solvedRef.current = solved; }, [solved]);
  useEffect(() => { pastSessionsRef.current = pastSessions; }, [pastSessions]);
  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { inputModeRef.current = inputMode; }, [inputMode]);

  // ── Problem spawning ────────────────────────────────────────────────────────
  const spawnNext = useCallback((h, lastKey) => {
    let p;
    if (modeRef.current === "improve" && weakSpotsRef.current.length > 0) {
      // Pick from weak spots, weighted by avg_ms
      const spots = weakSpotsRef.current;
      const weights = spots.map(s => s.avg_ms);
      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      for (let i = 0; i < spots.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          const parsed = parseKey(spots[i].problem_key);
          if (parsed && spots[i].problem_key !== lastKey) {
            p = makeProblem(parsed.a, parsed.op, parsed.b);
            break;
          }
        }
      }
      // Fallback: pick random from weak spots
      if (!p) {
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const parsed = parseKey(spot.problem_key);
        if (parsed) p = makeProblem(parsed.a, parsed.op, parsed.b);
      }
    }
    if (!p) {
      p = weightedProblem(opsRef.current, h, lastKey, addDigitsRef.current, mulDigitsRef.current);
    }
    setCurrent(p); problemStartRef.current = Date.now(); setInput("");
  }, []);

  // ── Session lifecycle ───────────────────────────────────────────────────────
  const finishSession = useCallback((finalSolved) => {
    clearInterval(timerRef.current);
    const sAvg = finalSolved.length ? arrAvg(finalSolved.map(s => s.ms)) : 0;
    const session = { date: Date.now(), solved: finalSolved, avgMs: sAvg, bucketStats: computeSessionBucketStats(finalSolved) };
    const updated = [session, ...pastSessionsRef.current].slice(0, 50);
    saveSessions(updated); setPastSessions(updated); pastSessionsRef.current = updated;
    if (userRef.current) {
      saveSessionToSupabase(userRef.current.id, session, finalSolved, durationRef.current).then(() => setSyncStatus("synced")).catch(() => setSyncStatus("offline"));
    }
    setScreen("results");
  }, []);

  const startSession = useCallback(() => {
    if (trainingMode === "train" && !ops.length) return;
    clearInterval(timerRef.current);
    setSolved([]); solvedRef.current = [];
    setTimeLeft(duration);
    spawnNext(histRef.current, null);
    setScreen("session");
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [ops, trainingMode, spawnNext, duration]);

  const startImproveDrill = useCallback((weakSpots) => {
    if (inputMode === "voice") {
      micCheckPendingRef.current = "improve";
      micCheckWeakSpotsRef.current = weakSpots;
      micCheckPassedRef.current = false;
      setScreen("micCheck");
      return;
    }
    weakSpotsRef.current = weakSpots;
    modeRef.current = "improve";
    clearInterval(timerRef.current);
    setSolved([]); solvedRef.current = [];
    setTimeLeft(60); // always 60s for improve
    durationRef.current = 60;
    spawnNext(histRef.current, null);
    setScreen("session");
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [spawnNext, inputMode]);

  useEffect(() => {
    if (screen !== "session") return;
    timerRef.current = setInterval(() => { setTimeLeft(prev => { if (prev <= 1) { finishSession(solvedRef.current); return 0; } return prev - 1; }); }, 1000);
    return () => clearInterval(timerRef.current);
  }, [screen, finishSession]);

  const handleInput = useCallback((e) => {
    const val = e.target.value.replace(/[^0-9-]/g, "");
    setInput(val);
    if (!current) return;
    if (parseInt(val, 10) === current.answer) {
      const ms = Date.now() - problemStartRef.current;
      const newH = recordTime(histRef.current, current.key, ms);
      histRef.current = newH; setHistory(newH); saveHistory(newH);
      const next = [...solvedRef.current, { ...current, ms }];
      solvedRef.current = next; setSolved(next);
      setTimeout(() => { spawnNext(newH, current.key); inputRef.current?.focus(); }, 0);
    }
  }, [current, spawnNext]);

  // ── Voice input ──────────────────────────────────────────────────────────
  const currentRef = useRef(null);
  useEffect(() => { currentRef.current = current; }, [current]);
  const voiceClearRef = useRef(() => {});

  const handleVoiceResult = useCallback((num) => {
    const c = currentRef.current;
    if (!c) return;
    if (num === c.answer) {
      const ms = Date.now() - problemStartRef.current;
      const newH = recordTime(histRef.current, c.key, ms);
      histRef.current = newH; setHistory(newH); saveHistory(newH);
      const next = [...solvedRef.current, { ...c, ms }];
      solvedRef.current = next; setSolved(next);
      // Clear old transcript immediately, then spawn next problem
      voiceClearRef.current();
      setTimeout(() => { spawnNext(newH, c.key); }, 0);
    }
  }, [spawnNext]);

  const voiceActive = screen === "session" && inputMode === "voice";
  const { isListening, transcript, error: voiceError, clearTranscript, restart: restartVoice, startListening, stopListening } = useVoiceInput({
    onResult: handleVoiceResult,
    active: voiceActive,
  });
  voiceClearRef.current = clearTranscript;

  // Audio meter — active during both mic check and voice session
  const micCheckActive = screen === "micCheck";
  const volume = useAudioMeter(micCheckActive || voiceActive);
  const micCheckPassedRef = useRef(false);

  // When volume crosses threshold during mic check, auto-start session
  useEffect(() => {
    if (screen === "micCheck" && volume > 0.3 && !micCheckPassedRef.current) {
      micCheckPassedRef.current = true;
      // Brief delay so user sees the bar go green before transitioning
      setTimeout(() => {
        if (micCheckPendingRef.current === "improve") {
          // stored weakSpots in ref
          const ws = micCheckWeakSpotsRef.current;
          weakSpotsRef.current = ws;
          modeRef.current = "improve";
          clearInterval(timerRef.current);
          setSolved([]); solvedRef.current = [];
          setTimeLeft(60);
          durationRef.current = 60;
          spawnNext(histRef.current, null);
          setScreen("session");
        } else {
          clearInterval(timerRef.current);
          setSolved([]); solvedRef.current = [];
          setTimeLeft(duration);
          spawnNext(histRef.current, null);
          setScreen("session");
          setTimeout(() => inputRef.current?.focus(), 50);
        }
      }, 400);
    }
  }, [screen, volume, duration, spawnNext]);

  const micCheckPendingRef = useRef("train"); // "train" or "improve"
  const micCheckWeakSpotsRef = useRef([]);

  // Clear transcript when a new problem spawns
  const prevCurrentKey = useRef(null);
  useEffect(() => {
    if (current && current.key !== prevCurrentKey.current) {
      prevCurrentKey.current = current.key;
      clearTranscript();
    }
  }, [current, clearTranscript]);

  const toggleOp = op => setOps(prev => prev.includes(op) ? (prev.length > 1 ? prev.filter(o => o !== op) : prev) : [...prev, op]);

  const mm = String(Math.floor(timeLeft / 60)).padStart(2, "0");
  const ss = String(timeLeft % 60).padStart(2, "0");
  const urgent = timeLeft <= 10;
  const avgMs = solved.length ? arrAvg(solved.map(s => s.ms)) : 0;
  const sectionLabel = { fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: t.labelText };

  const dynCss = `
    * { box-sizing: border-box; } body { margin: 0; background: ${t.bg}; }
    .fadeIn { animation: fadeIn 0.2s ease; }
    @keyframes fadeIn { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:none; } }
    .pulse { animation: pulse 0.65s ease infinite; }
    @keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:0.35;} }
    .scoreReveal { animation: scoreReveal 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    @keyframes scoreReveal { 0% { opacity:0; transform:scale(0.5); } 100% { opacity:1; transform:scale(1); } }
    .micPulse { animation: micPulse 1s ease infinite; }
    @keyframes micPulse { 0%,100%{box-shadow: 0 0 0 0 rgba(74,222,128,0.4);} 50%{box-shadow: 0 0 0 12px rgba(74,222,128,0);} }
    .actionBtn:hover { opacity: 0.82; }
    .sessionRow:hover { background: ${t.sessionRowHover} !important; }
    input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; }
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-track { background: ${t.scrollTrack}; }
    ::-webkit-scrollbar-thumb { background: ${t.scrollThumb}; }
  `;

  const wrap = { minHeight: "100vh", background: t.bg, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'IBM Plex Mono', monospace", color: t.text, padding: "24px 16px", transition: "background 0.25s, color 0.25s" };
  const card = { width: "100%", maxWidth: 460, display: "flex", flexDirection: "column", gap: 26 };

  return (
    <div style={wrap}>
      <style>{dynCss}</style>
      <button onClick={() => setLightMode(l => !l)} style={{ position: "fixed", top: 16, right: 16, background: t.toggleBg, border: "none", borderRadius: 8, width: 36, height: 36, fontSize: 16, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}>{t.toggleIcon}</button>

      {screen === "loading" && <div style={{ color: t.subText, fontSize: 14 }}>loading...</div>}

      {screen === "auth" && <AuthScreen t={t} onAuth={skipAuth} />}

      {/* ── HOME ── */}
      {screen === "home" && (
        <div style={card} className="fadeIn">
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", color: t.logoText }}>⊕ arithmetica</div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {syncStatus && <span style={{ fontSize: 9, color: syncStatus === "synced" ? "#4ade80" : syncStatus === "syncing" ? t.labelText : "#f87171" }}>{syncStatus === "synced" ? "● synced" : syncStatus === "syncing" ? "● syncing" : "● offline"}</span>}
                {user ? <button onClick={handleLogout} style={{ background: "none", border: `1px solid ${t.rowBorder}`, borderRadius: 5, padding: "4px 10px", fontFamily: "inherit", fontSize: 10, color: t.subText, cursor: "pointer" }}>logout</button>
                  : <button onClick={() => setScreen("auth")} style={{ background: "none", border: `1px solid ${t.rowBorder}`, borderRadius: 5, padding: "4px 10px", fontFamily: "inherit", fontSize: 10, color: t.subText, cursor: "pointer" }}>log in</button>}
              </div>
            </div>
            <p style={{ margin: "5px 0 0", fontSize: 12, color: t.subText }}>weighted by your solve time{user && <span style={{ marginLeft: 6, fontSize: 10, color: t.labelText }}>· {user.user_metadata?.display_name || user.email}</span>}</p>
          </div>

          <PillToggle value={trainingMode} options={MODE_OPTIONS} onChange={setTrainingMode} t={t} />

          {/* ── TRAIN TAB ── */}
          {trainingMode === "train" && (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={sectionLabel}>Duration</div>
                <SegmentedControl options={DURATION_OPTIONS} value={duration} onChange={setDuration} t={t} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={sectionLabel}>Input</div>
                <SegmentedControl options={INPUT_MODE_OPTIONS} value={inputMode} onChange={v => { if (v === "voice" && !isVoiceSupported) return; setInputMode(v); }} t={t} />
                {inputMode === "voice" && !isVoiceSupported && <p style={{ margin: 0, fontSize: 10, color: "#f87171" }}>Voice input is not supported in this browser</p>}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={sectionLabel}>Operations</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {[{ sym: "+", label: "Addition" }, { sym: "−", label: "Subtraction" }].map(({ sym, label }) => (
                    <OpRow key={sym} symbol={sym} label={label} active={ops.includes(sym)} onToggle={() => toggleOp(sym)} t={t}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <DigitPicker value={addDigits[0]} onChange={v => setAddDigits([v, addDigits[1]])} t={t} disabled={!ops.includes(sym)} />
                        <span style={{ fontSize: 11, color: t.labelText }}>{sym}</span>
                        <DigitPicker value={addDigits[1]} onChange={v => setAddDigits([addDigits[0], v])} t={t} disabled={!ops.includes(sym)} />
                      </div>
                    </OpRow>
                  ))}
                  {[{ sym: "×", label: "Multiplication" }, { sym: "÷", label: "Division" }].map(({ sym, label }) => (
                    <OpRow key={sym} symbol={sym} label={label} active={ops.includes(sym)} onToggle={() => toggleOp(sym)} t={t}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <DigitPicker value={mulDigits[0]} onChange={v => setMulDigits([v, mulDigits[1]])} t={t} disabled={!ops.includes(sym)} />
                        <span style={{ fontSize: 11, color: t.labelText }}>{sym}</span>
                        <DigitPicker value={mulDigits[1]} onChange={v => setMulDigits([mulDigits[0], v])} t={t} disabled={!ops.includes(sym)} />
                      </div>
                    </OpRow>
                  ))}
                </div>
                <p style={{ margin: 0, fontSize: 10, color: t.labelText }}>+/− share digit settings · ×/÷ share digit settings</p>
              </div>
              <button className="actionBtn" onClick={() => {
                  modeRef.current = "train";
                  if (inputMode === "voice") {
                    micCheckPendingRef.current = "train";
                    micCheckPassedRef.current = false;
                    setScreen("micCheck");
                  } else {
                    startSession();
                  }
                }}
                style={{ padding: "13px 22px", background: t.startBtnBg, color: t.startBtnText, border: "none", borderRadius: 5, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
                start →
              </button>
            </>
          )}

          {/* ── IMPROVE TAB ── */}
          {trainingMode === "improve" && (
            <ImproveTab user={user} t={t} onStartDrill={startImproveDrill} />
          )}

          {/* ── SCORES TAB ── */}
          {trainingMode === "scores" && (
            <Leaderboard user={user} t={t} />
          )}

          {/* ── PAST SESSIONS ── */}
          {pastSessions.length > 0 && trainingMode === "train" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button onClick={() => setShowPast(s => !s)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit", width: "100%" }}>
                <div style={sectionLabel}>previous sessions ({pastSessions.length})</div>
                <span style={{ fontSize: 12, color: t.subText, transform: showPast ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>▾</span>
              </button>
              {showPast && (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {pastSessions.map((s, i) => (
                    <button key={i} className="sessionRow" onClick={() => { setViewingSession(s); setScreen("pastSession"); }}
                      style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 12px", background: t.sessionRowBg, border: `1px solid ${t.rowBorder}`, borderRadius: 5, cursor: "pointer", fontFamily: "inherit", textAlign: "left", width: "100%" }}>
                      <div style={{ flex: 1 }}>
                        <span style={{ fontSize: 12, color: t.text, fontWeight: 600 }}>{new Date(s.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                        <span style={{ fontSize: 11, color: t.subText, marginLeft: 6 }}>{new Date(s.date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <span style={{ fontSize: 11, color: t.subText }}>{s.solved.length} solved</span>
                      <span style={{ fontSize: 12, color: timeColor(s.avgMs), fontWeight: 700, minWidth: 44, textAlign: "right" }}>{fmtTime(s.avgMs)}</span>
                      <span style={{ fontSize: 11, color: t.subText }}>→</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── MIC CHECK ── */}
      {screen === "micCheck" && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 24, width: "100%", maxWidth: 460 }} className="fadeIn">
          <div style={{ fontSize: 20, fontWeight: 700, color: t.text }}>mic check</div>
          <p style={{ fontSize: 13, color: t.subText, textAlign: "center", margin: 0, lineHeight: 1.6 }}>
            Say something to make sure your mic is working.<br />The session will start automatically.
          </p>
          {/* Large volume meter */}
          <div style={{ width: "100%", maxWidth: 300, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={volume > 0.3 ? "#4ade80" : t.subText} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="1" width="6" height="11" rx="3" />
              <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
            <div style={{ width: "100%", height: 12, background: t.segBg, borderRadius: 6, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${Math.round(volume * 100)}%`, background: volume > 0.6 ? "#4ade80" : volume > 0.3 ? "#facc15" : t.subText, borderRadius: 6, transition: "width 0.08s linear, background 0.2s" }} />
            </div>
            <span style={{ fontSize: 12, color: volume > 0.3 ? "#4ade80" : t.labelText, fontWeight: volume > 0.3 ? 700 : 400, transition: "color 0.2s" }}>
              {volume > 0.3 ? "mic detected — starting..." : "waiting for voice..."}
            </span>
          </div>
          <button onClick={() => setScreen("home")} className="actionBtn" style={{ background: "none", border: `1px solid ${t.rowBorder}`, cursor: "pointer", fontFamily: "inherit", fontSize: 12, color: t.subText, padding: "6px 16px", borderRadius: 6, marginTop: 8 }}>
            ← back
          </button>
        </div>
      )}

      {/* ── SESSION ── */}
      {screen === "session" && current && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, width: "100%", maxWidth: 460 }} className="fadeIn">
          {/* Top bar */}
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
            <button onClick={() => finishSession(solvedRef.current)} className="actionBtn" style={{ background: "none", border: `1px solid ${t.rowBorder}`, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, color: t.subText, padding: "6px 14px", borderRadius: 6 }}>✕ end</button>
            <span className={urgent ? "pulse" : ""} style={{ fontSize: 32, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: urgent ? t.timerUrgent : t.timerColor }}>{mm}:{ss}</span>
            {/* Prominent score */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", background: t.startBtnBg, borderRadius: 8, padding: "4px 14px", minWidth: 56 }}>
              <span style={{ fontSize: 24, fontWeight: 800, color: t.startBtnText, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{solved.length}</span>
              <span style={{ fontSize: 8, fontWeight: 600, color: t.startBtnText, opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.08em" }}>solved</span>
            </div>
          </div>

          {/* Problem display */}
          <div style={{ width: "calc(100% + 32px)", marginLeft: -16, display: "flex", alignItems: "center", justifyContent: "center", background: t.rowBg, padding: "18px 16px" }}>
            <div style={{ fontSize: "clamp(40px, 10vw, 70px)", fontWeight: 700, letterSpacing: "-0.03em", color: t.equationText, textAlign: "center" }}>{current.display}</div>
          </div>

          {/* Input */}
          {inputMode === "keyboard" ? (
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ fontSize: 32, color: t.equalsColor, fontWeight: 300 }}>=</span>
              <input ref={inputRef} value={input} onChange={handleInput} style={{ background: "transparent", border: "none", borderBottom: `2px solid ${t.inputBorder}`, color: t.inputText, fontSize: 44, fontWeight: 700, fontFamily: "inherit", width: 150, textAlign: "center", outline: "none", caretColor: t.inputCaret }} inputMode="numeric" autoComplete="off" placeholder="?" />
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <span style={{ fontSize: 32, color: t.equalsColor, fontWeight: 300 }}>=</span>
                <span style={{ fontSize: 44, fontWeight: 700, color: transcript && !voiceError ? t.inputText : t.labelText, fontFamily: "inherit", minWidth: 60, textAlign: "center" }}>{transcript && !voiceError ? transcript : "?"}</span>
              </div>
              {/* Volume meter */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, width: 200 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={isListening ? "#4ade80" : t.subText} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <rect x="9" y="1" width="6" height="11" rx="3" />
                  <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
                  <line x1="12" y1="19" x2="12" y2="23" />
                  <line x1="8" y1="23" x2="16" y2="23" />
                </svg>
                <div style={{ flex: 1, height: 6, background: t.segBg, borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.round(volume * 100)}%`, background: volume > 0.6 ? "#4ade80" : volume > 0.25 ? "#facc15" : t.subText, borderRadius: 3, transition: "width 0.08s linear" }} />
                </div>
              </div>
              <span style={{ fontSize: 11, color: isListening ? "#4ade80" : t.labelText }}>{isListening ? "listening — speak your answer" : "starting mic..."}</span>
              {voiceError && <span style={{ fontSize: 11, color: "#f87171" }}>{voiceError}</span>}
            </div>
          )}

          {/* Progress dots */}
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "center", maxWidth: 380 }}>
            {solved.map((s, i) => <div key={i} style={{ width: 8, height: 8, borderRadius: 2, background: dotColor(s.ms) || t.dotEmpty }} />)}
            <div style={{ width: 8, height: 8, borderRadius: 2, background: t.dotActive, boxShadow: `0 0 5px ${t.dotActive}88` }} />
          </div>
        </div>
      )}

      {/* ── RESULTS ── */}
      {screen === "results" && (
        <div style={card} className="fadeIn">
          <ResultsPanel solved={solved} avgMs={avgMs} pastSessions={pastSessions} history={history} t={t} sectionLabel={sectionLabel} onBack={() => { setScreen("home"); modeRef.current = trainingMode; }} onAgain={() => { modeRef.current = trainingMode; startSession(); }} />
        </div>
      )}

      {/* ── PAST SESSION ── */}
      {screen === "pastSession" && viewingSession && (
        <div style={card} className="fadeIn">
          <ResultsPanel solved={viewingSession.solved} sessionDate={viewingSession.date} avgMs={viewingSession.avgMs} pastSessions={pastSessions} history={history} t={t} sectionLabel={sectionLabel} onBack={() => setScreen("home")} />
        </div>
      )}
    </div>
  );
}
