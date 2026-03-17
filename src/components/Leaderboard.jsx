import { useState, useEffect } from 'react';
import { fmtTime } from '../lib/math.js';
import { getUserHighScores, loadLeaderboard } from '../lib/supabaseData.js';

const OPS = ["+", "−", "×", "÷"];
const OP_NAMES = { "+": "Add", "−": "Sub", "×": "Mul", "÷": "Div" };
const DIGITS = [1, 2, 3];
const DIGIT_NAMES = ["1d", "2d", "3d"];

function RankingModal({ op, digitSize, userId, t, onClose }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const data = await loadLeaderboard(op, digitSize, 50);
      setRows(data);
      setLoading(false);
    })();
  }, [op, digitSize]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }} onClick={onClose}>
      <div style={{ background: t.bg, border: `1px solid ${t.rowBorder}`, borderRadius: 10, padding: "18px 20px 16px", width: 360, maxWidth: "calc(100vw - 32px)", maxHeight: "80vh", overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: "0 12px 40px rgba(0,0,0,0.4)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexShrink: 0 }}>
          <div>
            <span style={{ fontSize: 15, fontWeight: 800, color: t.text }}>{op} {OP_NAMES[op]}</span>
            <span style={{ fontSize: 11, color: t.subText, marginLeft: 8 }}>{DIGIT_NAMES[digitSize - 1]} · top players</span>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, color: t.subText, padding: 0 }}>✕</button>
        </div>

        {loading ? (
          <p style={{ fontSize: 12, color: t.subText }}>loading...</p>
        ) : rows.length === 0 ? (
          <p style={{ fontSize: 12, color: t.subText }}>no scores yet — be the first!</p>
        ) : (
          <div style={{ overflowY: "auto", flex: 1 }}>
            <div style={{ display: "flex", gap: 8, padding: "0 4px 6px", borderBottom: `1px solid ${t.rowBorder}` }}>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", width: 24 }}>#</span>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", flex: 1 }}>player</span>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 44, textAlign: "right" }}>score</span>
              <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 44, textAlign: "right" }}>avg</span>
            </div>
            {rows.map((row, i) => {
              const isMe = row.user_id === userId;
              const medals = ["🥇", "🥈", "🥉"];
              return (
                <div key={i} style={{
                  display: "flex", alignItems: "center", gap: 8, padding: "7px 4px",
                  background: isMe ? `${t.checkBg}18` : "transparent",
                  border: `1px solid ${isMe ? t.checkBorder : "transparent"}`,
                  borderRadius: 5, marginTop: 2,
                }}>
                  <span style={{ fontSize: 12, width: 24, textAlign: "center" }}>
                    {i < 3 ? medals[i] : <span style={{ fontSize: 10, color: t.labelText }}>{i + 1}</span>}
                  </span>
                  <span style={{ flex: 1, fontSize: 12, fontWeight: isMe ? 700 : 400, color: isMe ? t.checkBorder : t.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {row.display_name}{isMe && " (you)"}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: isMe ? t.checkBorder : t.text, minWidth: 44, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{row.score}</span>
                  <span style={{ fontSize: 11, color: t.subText, minWidth: 44, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{fmtTime(Math.round(row.avg_ms))}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Leaderboard({ user, t }) {
  const [myScores, setMyScores] = useState({});
  const [openCell, setOpenCell] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    (async () => {
      setLoading(true);
      const scores = await getUserHighScores(user.id);
      setMyScores(scores);
      setLoading(false);
    })();
  }, [user]);

  if (!user) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "30px 0" }}>
        <span style={{ fontSize: 32 }}>🔒</span>
        <p style={{ fontSize: 13, color: t.subText, textAlign: "center", margin: 0 }}>log in to see the global leaderboard</p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {openCell && (() => {
        const [op, ds] = [openCell.split(":")[0], parseInt(openCell.split(":")[1])];
        return <RankingModal op={op} digitSize={ds} userId={user.id} t={t} onClose={() => setOpenCell(null)} />;
      })()}

      <div style={{ fontSize: 11, fontWeight: 700, color: t.subText, letterSpacing: "0.06em", textTransform: "uppercase" }}>
        🏆 global leaderboard
      </div>

      {loading ? (
        <p style={{ fontSize: 12, color: t.subText }}>loading...</p>
      ) : (
        <>
          {/* Header row */}
          <div style={{ display: "flex", gap: 8, paddingLeft: 52 }}>
            {DIGITS.map((d, i) => (
              <div key={d} style={{ flex: 1, textAlign: "center", fontSize: 10, fontWeight: 700, color: t.labelText, textTransform: "uppercase" }}>{DIGIT_NAMES[i]}</div>
            ))}
          </div>

          {OPS.map(op => (
            <div key={op} style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
              <div style={{ width: 44, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontSize: 20, fontWeight: 700, color: t.text }}>{op}</span>
                <span style={{ fontSize: 8, color: t.labelText, textTransform: "uppercase" }}>{OP_NAMES[op]}</span>
              </div>
              {DIGITS.map(d => {
                const key = `${op}:${d}`;
                const data = myScores[key];
                const hasScore = data && data.score > 0;
                return (
                  <button key={d} onClick={() => setOpenCell(key)}
                    style={{ flex: 1, padding: "10px 6px", borderRadius: 7, border: `1px solid ${hasScore ? t.checkBorder + "40" : t.rowBorder}`, background: t.rowBg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, minHeight: 70, cursor: "pointer", fontFamily: "inherit", transition: "border-color 0.15s" }}>
                    <span style={{ fontSize: 24, fontWeight: 800, color: hasScore ? t.text : t.labelText, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
                      {hasScore ? data.score : "—"}
                    </span>
                    {hasScore && (
                      <span style={{ fontSize: 9, color: t.subText, fontVariantNumeric: "tabular-nums" }}>{fmtTime(Math.round(data.avg_ms))} avg</span>
                    )}
                    <span style={{ fontSize: 9, color: t.checkBorder, opacity: 0.7 }}>tap to rank</span>
                  </button>
                );
              })}
            </div>
          ))}

          <p style={{ margin: 0, fontSize: 9, color: t.labelText, textAlign: "center" }}>
            scores = most solved in a single session · tap any cell to see rankings
          </p>
        </>
      )}
    </div>
  );
}
