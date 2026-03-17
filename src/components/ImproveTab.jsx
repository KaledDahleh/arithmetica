import { useState, useEffect } from 'react';
import { fmtTime, timeColor } from '../lib/math.js';
import { loadWeakSpots, getWeakSpotCount } from '../lib/supabaseData.js';

const MIN_PROBLEMS_FOR_IMPROVE = 30;

function SpeedBar({ ms, maxMs, t }) {
  const pct = Math.min(100, (ms / maxMs) * 100);
  return (
    <div style={{ width: 80, height: 6, background: t.rowBorder, borderRadius: 3, overflow: "hidden", flexShrink: 0 }}>
      <div style={{ width: `${pct}%`, height: "100%", background: timeColor(ms), borderRadius: 3, transition: "width 0.3s" }} />
    </div>
  );
}

export default function ImproveTab({ user, t, onStartDrill }) {
  const [weakSpots, setWeakSpots] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    (async () => {
      setLoading(true);
      const [spots, count] = await Promise.all([
        loadWeakSpots(user.id, 30),
        getWeakSpotCount(user.id),
      ]);
      setWeakSpots(spots);
      setTotalCount(count);
      setLoading(false);
    })();
  }, [user]);

  if (!user) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "30px 0" }}>
        <span style={{ fontSize: 32 }}>🔒</span>
        <p style={{ fontSize: 13, color: t.subText, textAlign: "center", margin: 0 }}>log in to track your weak spots and drill them</p>
      </div>
    );
  }

  if (loading) {
    return <div style={{ padding: "30px 0", textAlign: "center", color: t.subText, fontSize: 13 }}>loading your data...</div>;
  }

  if (totalCount < MIN_PROBLEMS_FOR_IMPROVE) {
    const remaining = MIN_PROBLEMS_FOR_IMPROVE - totalCount;
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "30px 0" }}>
        <span style={{ fontSize: 32 }}>📊</span>
        <p style={{ fontSize: 13, color: t.subText, textAlign: "center", margin: 0, lineHeight: 1.6 }}>
          complete a few more sessions to unlock improve mode
        </p>
        <div style={{ width: "100%", maxWidth: 200, height: 6, background: t.rowBorder, borderRadius: 3, overflow: "hidden" }}>
          <div style={{ width: `${(totalCount / MIN_PROBLEMS_FOR_IMPROVE) * 100}%`, height: "100%", background: t.checkBorder, borderRadius: 3, transition: "width 0.3s" }} />
        </div>
        <p style={{ fontSize: 11, color: t.labelText, margin: 0 }}>
          {totalCount} / {MIN_PROBLEMS_FOR_IMPROVE} unique problems seen
        </p>
      </div>
    );
  }

  const maxMs = weakSpots.length ? weakSpots[0].avg_ms : 5000;
  const visible = showAll ? weakSpots : weakSpots.slice(0, 10);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: t.text }}>your weak spots</div>
          <div style={{ fontSize: 11, color: t.subText, marginTop: 2 }}>sorted slowest first · 1 min drill</div>
        </div>
        <span style={{ fontSize: 11, color: t.labelText }}>{weakSpots.length} problems</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {visible.map((spot, i) => (
          <div key={spot.problem_key} style={{
            display: "flex", alignItems: "center", gap: 10, padding: "8px 10px",
            borderRadius: 5, background: i < 3 ? (t.bg === "#0a0a0a" ? "#1a1508" : "#fdf6e3") : "transparent",
            border: `1px solid ${i < 3 ? (t.bg === "#0a0a0a" ? "#f0c04020" : "#e0d0a040") : "transparent"}`,
          }}>
            <span style={{ fontSize: 10, color: t.labelText, width: 20, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
            <span style={{ fontSize: 14, fontWeight: 600, color: t.text, flex: 1, fontVariantNumeric: "tabular-nums" }}>{spot.problem_key}</span>
            <SpeedBar ms={spot.avg_ms} maxMs={maxMs} t={t} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", minWidth: 48 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: timeColor(spot.avg_ms), fontVariantNumeric: "tabular-nums" }}>{fmtTime(Math.round(spot.avg_ms))}</span>
              <span style={{ fontSize: 8, color: t.labelText }}>avg time</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", minWidth: 28 }}>
              <span style={{ fontSize: 11, color: t.labelText, fontVariantNumeric: "tabular-nums" }}>{spot.count}</span>
              <span style={{ fontSize: 8, color: t.labelText }}>seen</span>
            </div>
          </div>
        ))}
      </div>

      {weakSpots.length > 10 && (
        <button onClick={() => setShowAll(s => !s)} style={{ background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 11, color: t.subText, padding: 0 }}>
          {showAll ? "show less ▴" : `show all ${weakSpots.length} ▾`}
        </button>
      )}

      <button className="actionBtn" onClick={() => onStartDrill(weakSpots)}
        style={{ padding: "13px 22px", background: t.startBtnBg, color: t.startBtnText, border: "none", borderRadius: 5, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
        drill weak spots →
      </button>
    </div>
  );
}
