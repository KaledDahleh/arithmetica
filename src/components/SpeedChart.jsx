import { useState } from 'react';
import { fmtTime, speedColor } from '../lib/math.js';

export default function SpeedChart({ solved, t }) {
  const [hovered, setHovered] = useState(null);
  if (solved.length < 2) return null;
  const W = 440, H = 150, P = { top: 14, right: 10, bottom: 28, left: 44 };
  const iW = W - P.left - P.right, iH = H - P.top - P.bottom;
  const times = solved.map(s => s.ms);
  const minT = Math.min(...times), maxT = Math.max(...times), rng = maxT - minT || 1000;
  const px = i => P.left + (i / (solved.length - 1)) * iW;
  const py = ms => P.top + (1 - (ms - minT) / rng) * iH;
  const norm = ms => (ms - minT) / rng;
  const pts = solved.map((s, i) => ({ x: px(i), y: py(s.ms), ms: s.ms, n: norm(s.ms) }));
  const yTicks = [0, 0.33, 0.66, 1].map(f => ({ y: py(minT + rng * f), label: fmtTime(Math.round(minT + rng * f)) }));
  const xStep = Math.max(1, Math.floor(solved.length / 7));
  const xTicks = solved.map((_, i) => i).filter(i => i === 0 || (i + 1) % xStep === 0 || i === solved.length - 1);
  const hp = hovered !== null ? pts[hovered] : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", overflow: "visible" }} onMouseLeave={() => setHovered(null)}>
      {yTicks.map((tk, i) => <line key={i} x1={P.left} x2={W-P.right} y1={tk.y} y2={tk.y} stroke={t.rowBorder} strokeWidth={0.5} strokeDasharray="3 4" />)}
      <line x1={P.left} x2={P.left} y1={P.top} y2={H-P.bottom} stroke={t.rowBorder} strokeWidth={1} />
      <line x1={P.left} x2={W-P.right} y1={H-P.bottom} y2={H-P.bottom} stroke={t.rowBorder} strokeWidth={1} />
      {pts.slice(0,-1).map((p,i) => <line key={i} x1={p.x} y1={p.y} x2={pts[i+1].x} y2={pts[i+1].y} stroke={speedColor((p.n+pts[i+1].n)/2)} strokeWidth={2.5} strokeLinecap="round" />)}
      {pts.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r={hovered===i?5.5:3.5} fill={speedColor(p.n)} stroke={t.bg} strokeWidth={1.5} style={{cursor:"crosshair",transition:"r 0.08s"}} onMouseEnter={()=>setHovered(i)} />)}
      {hp && (() => {
        const TW=94, TH=40;
        const tx = Math.min(Math.max(hp.x-TW/2, P.left), W-P.right-TW);
        const ty = hp.y-TH-12 < P.top ? hp.y+14 : hp.y-TH-12;
        return <g>
          <rect x={tx} y={ty} width={TW} height={TH} rx={4} fill={t.rowBg} stroke={t.rowBorder} strokeWidth={1}/>
          <text x={tx+TW/2} y={ty+14} textAnchor="middle" fill={t.text} fontSize={10} fontFamily="IBM Plex Mono,monospace" fontWeight={600}>{solved[hovered].display}</text>
          <text x={tx+TW/2} y={ty+30} textAnchor="middle" fill={speedColor(hp.n)} fontSize={12} fontFamily="IBM Plex Mono,monospace" fontWeight={700}>{fmtTime(hp.ms)}</text>
        </g>;
      })()}
      {yTicks.map((tk,i) => <text key={i} x={P.left-6} y={tk.y+4} textAnchor="end" fill={t.labelText} fontSize={9} fontFamily="IBM Plex Mono,monospace">{tk.label}</text>)}
      {xTicks.map(i => <text key={i} x={px(i)} y={H-5} textAnchor="middle" fill={t.labelText} fontSize={9} fontFamily="IBM Plex Mono,monospace">{i+1}</text>)}
    </svg>
  );
}
