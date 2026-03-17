import { useState } from 'react';
import { arrAvg, fmtTime, matchesDig, classifyImproveCell } from '../lib/math.js';

export default function CellHistoryChart({ op, col, digitSize, pastSessions, baselineMs, t, light, onViewSession, onClose }) {
  const [hovered, setHovered] = useState(null);
  const points = [...pastSessions].reverse().map(s => {
    const relevant = (s.solved || []).filter(p => p && p.op === op && matchesDig(p.a, p.op, p.b, digitSize) && classifyImproveCell(p.a, p.op, p.b) === col);
    if (!relevant.length) return null;
    return { session: s, avg: arrAvg(relevant.map(p => p.ms)), count: relevant.length };
  }).filter(Boolean);
  const W = 340, H = 140, P = { top: 14, right: 14, bottom: 30, left: 48 };
  const iW = W - P.left - P.right, iH = H - P.top - P.bottom;
  const times = points.map(p => p.avg);
  const minT = Math.min(...times, baselineMs * 0.7), maxT = Math.max(...times, baselineMs * 1.3), rng = maxT - minT || 1000;
  const px = i => P.left + (points.length < 2 ? iW / 2 : (i / (points.length - 1)) * iW);
  const py = ms => P.top + (1 - (ms - minT) / rng) * iH;
  const baselineY = py(baselineMs);
  const hp = hovered !== null ? points[hovered] : null;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }} onClick={onClose}>
      <div style={{ background: t.bg, border: `1px solid ${t.rowBorder}`, borderRadius: 10, padding: "18px 20px 16px", width: 380, maxWidth: "calc(100vw - 32px)", boxShadow: "0 12px 40px rgba(0,0,0,0.4)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: t.text }}>{op} · {col}</span>
            <span style={{ fontSize: 11, color: t.subText }}>{["single","double","triple"][digitSize-1]}-digit · {points.length} sessions</span>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, color: t.subText, padding: 0 }}>✕</button>
        </div>
        {points.length < 1 ? <p style={{ fontSize: 12, color: t.subText, margin: "16px 0" }}>No session data for this bucket yet.</p> : (
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", overflow: "visible" }} onMouseLeave={() => setHovered(null)}>
            {[0, 0.5, 1].map((f, i) => { const y = py(minT + rng * f); return <g key={i}><line x1={P.left} x2={W-P.right} y1={y} y2={y} stroke={t.rowBorder} strokeWidth={0.5} strokeDasharray="3 4" /><text x={P.left-5} y={y+4} textAnchor="end" fill={t.subText} fontSize={9} fontFamily="IBM Plex Mono,monospace">{fmtTime(Math.round(minT+rng*f))}</text></g>; })}
            <line x1={P.left} x2={P.left} y1={P.top} y2={H-P.bottom} stroke={t.rowBorder} strokeWidth={1} />
            <line x1={P.left} x2={W-P.right} y1={H-P.bottom} y2={H-P.bottom} stroke={t.rowBorder} strokeWidth={1} />
            {baselineY >= P.top && baselineY <= H-P.bottom && <><line x1={P.left} x2={W-P.right} y1={baselineY} y2={baselineY} stroke={t.checkBorder} strokeWidth={1.5} strokeDasharray="5 3" opacity={0.7} /><text x={W-P.right+3} y={baselineY+4} fill={t.checkBorder} fontSize={8} fontFamily="IBM Plex Mono,monospace" opacity={0.9}>target</text></>}
            {points.length > 1 && points.slice(0,-1).map((p, i) => <line key={i} x1={px(i)} y1={py(p.avg)} x2={px(i+1)} y2={py(points[i+1].avg)} stroke={t.checkBorder} strokeWidth={2} opacity={0.4} />)}
            {points.map((p, i) => <circle key={i} cx={px(i)} cy={py(p.avg)} r={hovered===i?6.5:4.5} fill={t.checkBorder} stroke={t.bg} strokeWidth={2} style={{cursor:"pointer",transition:"r 0.08s"}} onMouseEnter={()=>setHovered(i)} onClick={()=>{onViewSession(p.session);onClose();}} />)}
            {hp && (() => { const TW=138,TH=50; const tx=Math.min(Math.max(px(hovered)-TW/2,P.left),W-P.right-TW); const ty=py(hp.avg)-TH-12<P.top?py(hp.avg)+14:py(hp.avg)-TH-12; return <g style={{pointerEvents:"none"}}><rect x={tx} y={ty} width={TW} height={TH} rx={5} fill={t.cardBg||t.rowBg} stroke={t.rowBorder} strokeWidth={1}/><text x={tx+TW/2} y={ty+15} textAnchor="middle" fill={t.subText} fontSize={9} fontFamily="IBM Plex Mono,monospace">{hp.session.date?new Date(hp.session.date).toLocaleDateString(undefined,{month:"short",day:"numeric"}):"session"}</text><text x={tx+TW/2} y={ty+31} textAnchor="middle" fill={t.text} fontSize={14} fontFamily="IBM Plex Mono,monospace" fontWeight={800}>{fmtTime(Math.round(hp.avg))}</text><text x={tx+TW/2} y={ty+44} textAnchor="middle" fill={t.subText} fontSize={9} fontFamily="IBM Plex Mono,monospace">{hp.count} solved · click to view</text></g>; })()}
          </svg>
        )}
        <p style={{ margin: "8px 0 0", fontSize: 9, color: t.labelText }}>dashed line = target · click any dot to view that session's full results</p>
      </div>
    </div>
  );
}
