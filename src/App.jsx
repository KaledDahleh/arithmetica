import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from './lib/supabase.js';
import { loadHistory, saveHistory, loadSessions, saveSessions } from './lib/storage.js';
import { makeTheme } from './lib/theme.js';
import { loadSessionsFromSupabase, reconstructHistoryFromSessions, saveSessionToSupabase, migrateLocalToSupabase } from './lib/supabaseData.js';
import {
  arrAvg, fmtTime, timeColor, dotColor, computeSessionBucketStats, computeImproveGrid,
  recordTime, weightedProblem, generateForCell,
  IMPROVE_COLS, MIN_CELL_PROBLEMS,
} from './lib/math.js';

import AuthScreen from './components/AuthScreen.jsx';
import ResultsPanel from './components/ResultsPanel.jsx';
import ImproveGrid from './components/ImproveGrid.jsx';
import ScoresTab from './components/ScoresTab.jsx';
import { PillToggle, DigitPicker, OpRow, SegmentedControl, InfoBox } from './components/UI.jsx';

const DURATION_OPTIONS = [
  { label: "30s", value: 30 }, { label: "1 min", value: 60 },
  { label: "2 min", value: 120 }, { label: "3 min", value: 180 },
  { label: "5 min", value: 300 },
];
const MODE_OPTIONS = [{ label: "Train", value: "train" }, { label: "Improve", value: "improve" }, { label: "Scores", value: "scores" }];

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
  const [improveDigitSize, setImproveDigitSize] = useState(1);
  const [baselineMs, setBaselineMs] = useState(3000);
  const [selectedCells, setSelectedCells] = useState(new Set());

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
  const improveDigitSizeRef = useRef(1);
  const baselineMsRef = useRef(3000);
  const selectedCellsRef = useRef(new Set());
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const solvedRef = useRef([]);
  const userRef = useRef(null);
  const durationRef = useRef(120);

  const t = makeTheme(lightMode);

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
  useEffect(() => { improveDigitSizeRef.current = improveDigitSize; }, [improveDigitSize]);
  useEffect(() => { baselineMsRef.current = baselineMs; }, [baselineMs]);
  useEffect(() => { selectedCellsRef.current = selectedCells; }, [selectedCells]);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  const canImprove = selectedCells.size > 0;

  const spawnNext = useCallback((h, lastKey) => {
    let p;
    if (modeRef.current === "improve") {
      const cells = [...selectedCellsRef.current];
      if (cells.length > 0) {
        const grid = computeImproveGrid(h, improveDigitSizeRef.current);
        const weighted = cells.map(ck => { const [op, col] = ck.split(":"); const data = grid[op]?.[col]; const w = data?.count >= MIN_CELL_PROBLEMS ? Math.max(data.median / baselineMsRef.current, 0.3) : 1; return { op, col, weight: w }; });
        const total = weighted.reduce((s, c) => s + c.weight, 0);
        let r = Math.random() * total, chosen = weighted[weighted.length - 1];
        for (const c of weighted) { r -= c.weight; if (r <= 0) { chosen = c; break; } }
        p = generateForCell(chosen.op, chosen.col, improveDigitSizeRef.current, lastKey);
      }
      if (!p) p = weightedProblem(opsRef.current, h, lastKey, addDigitsRef.current, mulDigitsRef.current);
    } else {
      p = weightedProblem(opsRef.current, h, lastKey, addDigitsRef.current, mulDigitsRef.current);
    }
    setCurrent(p); problemStartRef.current = Date.now(); setInput("");
  }, []);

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
    if (trainingMode === "improve" && !canImprove) return;
    clearInterval(timerRef.current);
    setSolved([]); solvedRef.current = [];
    setTimeLeft(duration);
    spawnNext(histRef.current, null);
    setScreen("session");
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [ops, trainingMode, canImprove, spawnNext, duration]);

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
    .actionBtn:hover { opacity: 0.82; }
    .sessionRow:hover { background: ${t.sessionRowHover} !important; }
    input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; }
    .vertSlider { writing-mode: vertical-lr; cursor: pointer; accent-color: ${t.checkBorder}; }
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
            <p style={{ margin: "5px 0 0", fontSize: 12, color: t.subText }}>weighted by your solve time{user && <span style={{ marginLeft: 6, fontSize: 10, color: t.labelText }}>· {user.email}</span>}</p>
          </div>

          <PillToggle value={trainingMode} options={MODE_OPTIONS} onChange={setTrainingMode} t={t} />

          {trainingMode !== "scores" && <div style={{ display: "flex", flexDirection: "column", gap: 10 }}><div style={sectionLabel}>Duration</div><SegmentedControl options={DURATION_OPTIONS} value={duration} onChange={setDuration} t={t} /></div>}

          {trainingMode === "train" ? (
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
          ) : trainingMode === "improve" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <InfoBox t={t}>Select cells to drill. Colors show your median time vs the baseline — green means faster, red means slower. Grey cells need at least {MIN_CELL_PROBLEMS} answers to show data.</InfoBox>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}><div style={sectionLabel}>Digit size</div><SegmentedControl options={[{label:"single",value:1},{label:"double",value:2},{label:"triple",value:3}]} value={improveDigitSize} onChange={setImproveDigitSize} t={t} /></div>
              <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <div style={{ display: "flex", flexDirection: "row", gap: 6, flexShrink: 0, alignItems: "stretch" }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, paddingTop: 2 }}>
                    <span style={{ fontSize: 8, color: t.labelText, textTransform: "uppercase", textAlign: "center", lineHeight: 1.3 }}>how ready<br/>are you</span>
                    <input type="range" min={0} max={8000} step={100} value={baselineMs} onChange={e => setBaselineMs(+e.target.value)} className="vertSlider" style={{ height: 160, width: 22 }} />
                    <span style={{ fontSize: 10, fontWeight: 700, color: t.subText, fontVariantNumeric: "tabular-nums" }}>{(baselineMs/1000).toFixed(1)}s</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", paddingTop: 22, paddingBottom: 16 }}>
                    {[{ ms: 500, label: "Jane Street" }, { ms: 1500, label: "Citadel" }, { ms: 3000, label: "Two Sigma" }, { ms: 5000, label: "Optiver" }, { ms: 7500, label: "intern" }].map(({ ms, label }) => {
                      const active = Math.abs(baselineMs - ms) < 600;
                      return <button key={label} onClick={() => setBaselineMs(ms)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", fontFamily: "inherit" }}><span style={{ fontSize: 9, color: active ? t.checkBorder : t.labelText, fontWeight: active ? 700 : 400 }}>{label}</span></button>;
                    })}
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <ImproveGrid history={history} digitSize={improveDigitSize} baselineMs={baselineMs} selectedCells={selectedCells}
                    onToggleCell={key => setSelectedCells(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; })}
                    onToggleRow={(op, select) => setSelectedCells(prev => { const n = new Set(prev); IMPROVE_COLS[op].forEach(col => select ? n.add(`${op}:${col}`) : n.delete(`${op}:${col}`)); return n; })}
                    t={t} light={lightMode} pastSessions={pastSessions} onViewSession={s => { setViewingSession(s); setScreen("results"); }} />
                </div>
              </div>
              {selectedCells.size === 0 && <p style={{ margin: 0, fontSize: 11, color: "#f87171" }}>select at least one cell to start</p>}
            </div>
          ) : null}

          {trainingMode === "scores" && <ScoresTab pastSessions={pastSessions} t={t} />}

          {pastSessions.length > 0 && trainingMode !== "scores" && (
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

          {trainingMode !== "scores" && (
            <button className="actionBtn" onClick={startSession} disabled={trainingMode === "improve" && selectedCells.size === 0}
              style={{ padding: "13px 22px", background: trainingMode === "improve" && selectedCells.size === 0 ? t.rowBorder : t.startBtnBg, color: trainingMode === "improve" && selectedCells.size === 0 ? t.labelText : t.startBtnText, border: "none", borderRadius: 5, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: trainingMode === "improve" && selectedCells.size === 0 ? "not-allowed" : "pointer" }}>
              start →
            </button>
          )}
        </div>
      )}

      {screen === "session" && current && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, width: "100%", maxWidth: 460 }} className="fadeIn">
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
            <button onClick={() => finishSession(solvedRef.current)} className="actionBtn" style={{ background: "none", border: `1px solid ${t.rowBorder}`, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, color: t.subText, padding: "6px 14px", borderRadius: 6 }}>✕ end</button>
            <span className={urgent ? "pulse" : ""} style={{ fontSize: 32, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: urgent ? t.timerUrgent : t.timerColor }}>{mm}:{ss}</span>
            <span style={{ fontSize: 13, color: t.solvedColor }}>{solved.length} solved</span>
          </div>
          <div style={{ width: "calc(100% + 32px)", marginLeft: -16, display: "flex", alignItems: "center", justifyContent: "center", background: t.rowBg, padding: "18px 16px" }}>
            <div style={{ fontSize: "clamp(40px, 10vw, 70px)", fontWeight: 700, letterSpacing: "-0.03em", color: t.equationText, textAlign: "center" }}>{current.display}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontSize: 32, color: t.equalsColor, fontWeight: 300 }}>=</span>
            <input ref={inputRef} value={input} onChange={handleInput} style={{ background: "transparent", border: "none", borderBottom: `2px solid ${t.inputBorder}`, color: t.inputText, fontSize: 44, fontWeight: 700, fontFamily: "inherit", width: 150, textAlign: "center", outline: "none", caretColor: t.inputCaret }} inputMode="numeric" autoComplete="off" placeholder="?" />
          </div>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "center", maxWidth: 380 }}>
            {solved.map((s, i) => <div key={i} style={{ width: 8, height: 8, borderRadius: 2, background: dotColor(s.ms) || t.dotEmpty }} />)}
            <div style={{ width: 8, height: 8, borderRadius: 2, background: t.dotActive, boxShadow: `0 0 5px ${t.dotActive}88` }} />
          </div>
        </div>
      )}

      {screen === "results" && (
        <div style={card} className="fadeIn">
          <ResultsPanel solved={solved} avgMs={avgMs} pastSessions={pastSessions} history={history} t={t} sectionLabel={sectionLabel} onBack={() => setScreen("home")} onAgain={startSession} />
        </div>
      )}

      {screen === "pastSession" && viewingSession && (
        <div style={card} className="fadeIn">
          <ResultsPanel solved={viewingSession.solved} sessionDate={viewingSession.date} avgMs={viewingSession.avgMs} pastSessions={pastSessions} history={history} t={t} sectionLabel={sectionLabel} onBack={() => setScreen("home")} />
        </div>
      )}
    </div>
  );
}
