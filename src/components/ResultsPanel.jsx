import { fmtTime, timeColor } from '../lib/math.js';
import SpeedChart from './SpeedChart.jsx';
import BucketReport from './BucketReport.jsx';

export default function ResultsPanel({ solved, sessionDate, avgMs, pastSessions, history, t, sectionLabel, onBack, onAgain }) {
  const sortedSolved = [...solved].sort((a, b) => b.ms - a.ms);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
      <div>
        <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", color: t.logoText }}>{sessionDate ? "past session" : "time's up"}</div>
        <p style={{ margin: "5px 0 0", fontSize: 12, color: t.subText }}>
          {sessionDate && new Date(sessionDate).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) + " · "}
          {solved.length} solved{solved.length > 0 ? ` · ${fmtTime(avgMs)} avg` : ""}
        </p>
      </div>
      {solved.length >= 2 && (<div style={{ display: "flex", flexDirection: "column", gap: 10 }}><div style={sectionLabel}>speed over session</div><SpeedChart solved={solved} t={t} /></div>)}
      <BucketReport sessionSolved={solved} pastSessions={pastSessions} history={history} t={t} sectionLabel={sectionLabel} />
      {sortedSolved.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={sectionLabel}>slowest this session</div>
          <div style={{ display: "flex", flexDirection: "column", maxHeight: 220, overflowY: "auto" }}>
            {sortedSolved.map((p, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: `1px solid ${t.lbBorder}` }}>
                <span style={{ flex: 1, fontSize: 14 }}>{p.display}</span>
                <span style={{ fontSize: 13, color: t.subText }}>= {p.answer}</span>
                <span style={{ fontSize: 14, fontWeight: 700, minWidth: 56, textAlign: "right", color: timeColor(p.ms) }}>{fmtTime(p.ms)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 10 }}>
        <button className="actionBtn" onClick={onBack} style={{ padding: "13px 22px", background: t.secondBtnBg, color: t.secondBtnText, border: `1px solid ${t.secondBtnBorder}`, borderRadius: 5, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>← {sessionDate ? "back" : "home"}</button>
        {onAgain && (<button className="actionBtn" onClick={onAgain} style={{ padding: "13px 22px", background: t.startBtnBg, color: t.startBtnText, border: "none", borderRadius: 5, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>again →</button>)}
      </div>
    </div>
  );
}
