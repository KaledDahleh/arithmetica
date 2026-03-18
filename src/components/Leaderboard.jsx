import { useState, useEffect } from 'react';
import { getUserHighScores, getBestScores } from '../lib/supabaseData.js';

const OPS = ["+", "−", "×", "÷"];
const OP_NAMES = { "+": "Add", "−": "Sub", "×": "Mul", "÷": "Div" };
const DIGITS = [1, 2, 3];
const DIGIT_NAMES = ["1d", "2d", "3d"];

export default function Leaderboard({ user, t }) {
  const [myScores, setMyScores] = useState({});
  const [bestScores, setBestScores] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    (async () => {
      setLoading(true);
      const [scores, best] = await Promise.all([
        getUserHighScores(user.id),
        getBestScores(),
      ]);
      setMyScores(scores);
      setBestScores(best);
      setLoading(false);
    })();
  }, [user]);

  if (!user) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "30px 0" }}>
        <span style={{ fontSize: 32 }}>🔒</span>
        <p style={{ fontSize: 13, color: t.subText, textAlign: "center", margin: 0 }}>log in to see the leaderboard</p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: t.subText, letterSpacing: "0.06em", textTransform: "uppercase" }}>
          1-minute sprint scores
        </div>
        <div style={{ fontSize: 10, color: t.labelText, marginTop: 3 }}>
          most problems solved in 1 minute
        </div>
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
                const mine = myScores[key];
                const best = bestScores[key];
                const myScore = mine?.score || 0;
                const bestScore = best?.score || 0;
                const isBest = myScore > 0 && myScore >= bestScore;
                return (
                  <div key={d}
                    style={{ flex: 1, padding: "10px 6px", borderRadius: 7, border: `1px solid ${myScore > 0 ? t.checkBorder + "40" : t.rowBorder}`, background: t.rowBg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, minHeight: 70, fontFamily: "inherit" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                      <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", letterSpacing: "0.05em" }}>you</span>
                      <span style={{ fontSize: 22, fontWeight: 800, color: myScore > 0 ? t.text : t.labelText, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
                        {myScore > 0 ? myScore : "—"}
                      </span>
                    </div>
                    <div style={{ width: 20, height: 1, background: t.rowBorder }} />
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                      <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", letterSpacing: "0.05em" }}>global</span>
                      <span style={{ fontSize: 14, fontWeight: 700, color: bestScore > 0 ? (isBest ? t.checkBorder : t.subText) : t.labelText, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
                        {bestScore > 0 ? bestScore : "—"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
