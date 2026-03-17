import { useState } from 'react';
import { MIN_CELL_PROBLEMS } from '../lib/math.js';

export function PillToggle({ value, options, onChange, t }) {
  const idx = options.findIndex(o => o.value === value);
  return (
    <div style={{ position: "relative", display: "flex", background: t.pillTrack, borderRadius: 999, padding: 4 }}>
      <div style={{ position: "absolute", top: 4, bottom: 4, left: `calc(${idx * (100 / options.length)}% + 4px)`, width: `calc(${100 / options.length}% - 8px)`, background: t.pillBg, borderRadius: 999, transition: "left 0.22s cubic-bezier(0.4,0,0.2,1)", boxShadow: "0 1px 4px rgba(0,0,0,0.2)", pointerEvents: "none" }} />
      {options.map(opt => (
        <button key={opt.value} onClick={() => onChange(opt.value)} style={{ flex: 1, padding: "12px 20px", background: "transparent", border: "none", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, lineHeight: 1, color: value === opt.value ? t.pillTextActive : t.pillText, position: "relative", zIndex: 1, transition: "color 0.2s", textAlign: "center" }}>{opt.label}</button>
      ))}
    </div>
  );
}

export function DigitPicker({ value, onChange, t, disabled }) {
  const toggle = d => { if (disabled) return; const next = value.includes(d) ? value.filter(x => x !== d) : [...value, d].sort(); if (next.length === 0) return; onChange(next); };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, opacity: disabled ? 0.35 : 1 }}>
      <span style={{ fontSize: 9, color: t.labelText, letterSpacing: "0.06em", textTransform: "uppercase" }}>digits</span>
      <div style={{ display: "flex", gap: 3 }}>
        {[1, 2, 3].map(d => { const on = value.includes(d); return (
          <button key={d} onClick={() => toggle(d)} style={{ padding: "4px 8px", borderRadius: 4, border: `1px solid ${on ? t.checkBorder : t.rowBorder}`, background: on ? t.checkBg : "transparent", color: on ? "#fff" : t.subText, fontFamily: "inherit", fontSize: 11, fontWeight: 700, cursor: disabled ? "default" : "pointer" }}>{d}</button>
        ); })}
      </div>
    </div>
  );
}

export function OpRow({ symbol, label, active, onToggle, t, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 6, background: active ? t.rowBg : "transparent", border: `1px solid ${active ? t.rowBorder : "transparent"}` }}>
      <button onClick={onToggle} style={{ width: 17, height: 17, borderRadius: 3, flexShrink: 0, padding: 0, border: `1.5px solid ${active ? t.checkBorder : t.checkBorderOff}`, background: active ? t.checkBg : "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {active && <span style={{ fontSize: 10, color: "#fff", fontWeight: 900, lineHeight: 1 }}>✓</span>}
      </button>
      <span style={{ fontSize: 16, fontWeight: 700, width: 16, textAlign: "center", color: active ? t.text : t.checkBorderOff }}>{symbol}</span>
      <span style={{ fontSize: 12, color: active ? t.subText : t.checkBorderOff, flex: 1 }}>{label}</span>
      {children}
    </div>
  );
}

export function SegmentedControl({ options, value, onChange, t }) {
  return (
    <div style={{ display: "flex", background: t.segBg, borderRadius: 6, padding: 3, gap: 2 }}>
      {options.map(opt => (
        <button key={opt.value} onClick={() => onChange(opt.value)} style={{ flex: 1, padding: "7px 10px", borderRadius: 4, border: "none", cursor: "pointer", background: value === opt.value ? t.segActive : "transparent", color: value === opt.value ? t.segTextActive : t.segText, fontFamily: "inherit", fontSize: 12, fontWeight: value === opt.value ? 700 : 400, boxShadow: value === opt.value ? "0 1px 3px rgba(0,0,0,0.15)" : "none" }}>{opt.label}</button>
      ))}
    </div>
  );
}

export function InfoBox({ t, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <button onClick={() => setOpen(o => !o)} style={{ display: "flex", alignItems: "center", gap: 7, background: "none", border: "none", cursor: "pointer", padding: 0, fontFamily: "inherit", width: "fit-content" }}>
        <span style={{ width: 16, height: 16, borderRadius: 999, border: `1.5px solid ${t.subText}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, color: t.subText, flexShrink: 0 }}>i</span>
        <span style={{ fontSize: 11, color: t.subText }}>how improve mode works</span>
        <span style={{ fontSize: 10, color: t.labelText }}>{open ? "▴" : "▾"}</span>
      </button>
      {open && <div style={{ fontSize: 12, color: t.subText, lineHeight: 1.6, padding: "10px 12px", background: t.rowBg, borderRadius: 6, border: `1px solid ${t.rowBorder}` }}>{children}</div>}
    </div>
  );
}
