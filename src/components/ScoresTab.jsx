import { useState } from 'react';
import { matchesDig, arrAvg, fmtTime } from '../lib/math.js';

function ScoreHistoryModal({ op, digitName, digitSize, pastSessions, t, onClose }) {
  const chronological = [...pastSessions].reverse();
  let runningBest = 0; const progression = [];
  for (const s of chronological) { const count = (s.solved || []).filter(p => p.op === op && matchesDig(p.a, p.op, p.b, digitSize)).length; if (count > runningBest) { runningBest = count; progression.push({ session: s, count, date: s.date }); } }
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }} onClick={onClose}>
      <div style={{ background: t.bg, border: `1px solid ${t.rowBorder}`, borderRadius: 10, padding: "18px 20px 16px", width: 360, maxWidth: "calc(100vw - 32px)", boxShadow: "0 12px 40px rgba(0,0,0,0.4)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div><span style={{ fontSize: 15, fontWeight: 800, color: t.text }}>{op} · {digitName}-digit</span><span style={{ fontSize: 11, color: t.subText, marginLeft: 8 }}>high score history</span></div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, color: t.subText, padding: 0 }}>✕</button>
        </div>
        {progression.length === 0 ? <p style={{ fontSize: 12, color: t.subText, margin: "16px 0" }}>No sessions with this operation yet.</p> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", gap: 10, padding: "0 4px 6px", borderBottom: `1px solid ${t.rowBorder}` }}>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", flex: 1 }}>date</span>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 60, textAlign: "right" }}>solved</span>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 40, textAlign: "right" }}>avg</span>
            </div>
            {[...progression].reverse().map((p, i) => {
              const isLatest = i === 0;
              const relevant = (p.session.solved || []).filter(s => s.op === op && matchesDig(s.a, s.op, s.b, digitSize));
              const avg = relevant.length ? arrAvg(relevant.map(s => s.ms)) : null;
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 4px", background: isLatest ? `${t.checkBg}18` : "transparent", border: `1px solid ${isLatest ? t.checkBorder : "transparent"}`, borderRadius: 6 }}>
                  <div style={{ flex: 1 }}><span style={{ fontSize: 12, color: t.text, fontWeight: 600 }}>{new Date(p.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>{isLatest && <span style={{ fontSize: 9, color: t.checkBorder, marginLeft: 6, fontWeight: 700 }}>current best</span>}</div>
                  <span style={{ fontSize: 15, fontWeight: 800, color: isLatest ? t.checkBorder : t.text, minWidth: 60, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.count}</span>
                  <span style={{ fontSize: 11, color: t.subText, minWidth: 40, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{avg ? fmtTime(Math.round(avg)) : "—"}</span>
                </div>
              );
            })}
          </div>
        )}
        <p style={{ margin: "12px 0 0", fontSize: 9, color: t.labelText }}>each row is a session that set a new personal best</p>
      </div>
    </div>
  );
}

export default function ScoresTab({ pastSessions, t }) {
  const [openCell, setOpenCell] = useState(null);
  const ops = ["+", "−", "×", "÷"]; const opNames = { "+": "Addition", "−": "Subtraction", "×": "Multiplication", "÷": "Division" };
  const digits = [1, 2, 3]; const digitNames = ["single", "double", "triple"];
  const highScores = {};
  for (const op of ops) { highScores[op] = {}; for (const d of digits) { let best = null, bestSession = null; for (const s of pastSessions) { const count = (s.solved || []).filter(p => p.op === op && matchesDig(p.a, p.op, p.b, d)).length; if (count > 0 && (best === null || count > best)) { best = count; bestSession = s; } } highScores[op][d] = { count: best, session: bestSession }; } }
  const hasAny = ops.some(op => digits.some(d => highScores[op][d].count !== null));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {openCell && (() => { const [op, ds] = openCell.split(":"); const d = parseInt(ds); return <ScoreHistoryModal op={op} digitName={digitNames[d-1]} digitSize={d} pastSessions={pastSessions} t={t} onClose={() => setOpenCell(null)} />; })()}
      <div style={{ fontSize: 11, fontWeight: 700, color: t.subText, letterSpacing: "0.06em", textTransform: "uppercase" }}>🏆 high scores — most solved per session</div>
      {!hasAny && <p style={{ fontSize: 13, color: t.subText, margin: 0 }}>no scores yet — complete a session to see your high scores</p>}
      {ops.map(op => (
        <div key={op}>
          <div style={{ fontSize: 11, fontWeight: 700, color: t.subText, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 6 }}>{op} {opNames[op]}</div>
          <div style={{ display: "flex", gap: 8 }}>
            {digits.map((d, i) => { const { count, session } = highScores[op][d]; return (
              <button key={d} onClick={() => setOpenCell(`${op}:${d}`)} style={{ flex: 1, padding: "10px 8px", borderRadius: 7, border: `1px solid ${count ? t.checkBorder + "60" : t.rowBorder}`, background: t.rowBg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, minHeight: 80, cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase" }}>{digitNames[i]}</span>
                <span style={{ fontSize: 28, fontWeight: 800, color: count !== null ? t.text : t.labelText, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{count !== null ? count : "—"}</span>
                <span style={{ fontSize: 9, color: t.subText, minHeight: 14 }}>{count !== null ? "solved" : ""}</span>
                <span style={{ fontSize: 8, color: t.labelText, minHeight: 12 }}>{session?.date ? new Date(session.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""}</span>
              </button>
            ); })}
          </div>
        </div>
      ))}
    </div>
  );
}
