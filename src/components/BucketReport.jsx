import { useState } from 'react';
import { computeAllTimeBuckets, arrAvg, fmtTime, timeColor, MIN_BUCKET_PROBLEMS, SLOW_THRESHOLD } from '../lib/math.js';

export default function BucketReport({ sessionSolved, pastSessions, history, t, sectionLabel }) {
  const [expanded, setExpanded] = useState(false);
  const allTime = computeAllTimeBuckets(history);
  const sbTimes = {};
  for (const s of sessionSolved) { if (!sbTimes[s.bucket]) sbTimes[s.bucket] = []; sbTimes[s.bucket].push(s.ms); }
  const rows = Object.entries(sbTimes).map(([bk, times]) => {
    const sAvg = arrAvg(times); const at = allTime[bk];
    const isWeak = at && at.count >= MIN_BUCKET_PROBLEMS && sAvg > at.median * SLOW_THRESHOLD;
    const lastWithBucket = pastSessions.slice(1).find(s => s.bucketStats?.[bk]);
    const lastAvg = lastWithBucket?.bucketStats?.[bk]?.avg ?? null;
    const delta = lastAvg != null ? sAvg - lastAvg : null;
    return { bk, sAvg, atMedian: at?.median, isWeak, delta, count: times.length };
  }).sort((a, b) => (b.isWeak ? 1 : 0) - (a.isWeak ? 1 : 0) || b.sAvg - a.sAvg);
  if (!rows.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={sectionLabel}>performance by category</div>
        <button onClick={() => setExpanded(e => !e)} style={{ background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 11, color: t.subText, padding: 0 }}>{expanded ? "hide ▴" : "details ▾"}</button>
      </div>
      {!expanded && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {rows.filter(r => r.isWeak).length === 0
            ? <span style={{ fontSize: 12, color: "#4ade80" }}>✓ no weak spots this session</span>
            : rows.filter(r => r.isWeak).map(r => (
              <span key={r.bk} style={{ fontSize: 11, padding: "3px 9px", borderRadius: 999, background: "#f8717114", color: "#f87171", border: "1px solid #f8717130" }}>⚠ {r.bk}</span>
            ))}
        </div>
      )}
      {expanded && (
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <div style={{ display: "flex", gap: 8, padding: "0 8px 4px", borderBottom: `1px solid ${t.rowBorder}` }}>
            <span style={{ flex: 1, fontSize: 9, color: t.labelText, textTransform: "uppercase", letterSpacing: "0.1em" }}>bucket</span>
            <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 40, textAlign: "right" }}>this</span>
            <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 52, textAlign: "right" }}>median</span>
            <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 44, textAlign: "right" }}>delta</span>
            <span style={{ fontSize: 9, color: t.labelText, textTransform: "uppercase", minWidth: 16, textAlign: "right" }}>n</span>
          </div>
          {rows.map(r => (
            <div key={r.bk} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", borderRadius: 4, background: r.isWeak ? "#f8717108" : "transparent", border: `1px solid ${r.isWeak ? "#f8717125" : t.rowBorder}` }}>
              <span style={{ flex: 1, fontSize: 11, color: r.isWeak ? "#f87171" : t.subText }}>{r.isWeak && "⚠ "}{r.bk}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: timeColor(r.sAvg), minWidth: 40, textAlign: "right" }}>{fmtTime(r.sAvg)}</span>
              <span style={{ fontSize: 11, color: t.labelText, minWidth: 52, textAlign: "right" }}>{r.atMedian != null ? fmtTime(r.atMedian) : "—"}</span>
              <span style={{ fontSize: 11, fontWeight: 700, minWidth: 44, textAlign: "right", color: r.delta == null ? t.labelText : r.delta < 0 ? "#4ade80" : "#f87171" }}>{r.delta == null ? "—" : `${r.delta < 0 ? "▼" : "▲"} ${fmtTime(Math.abs(r.delta))}`}</span>
              <span style={{ fontSize: 10, color: t.labelText, minWidth: 16, textAlign: "right" }}>{r.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
