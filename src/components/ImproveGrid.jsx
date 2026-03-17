import { useState } from 'react';
import { IMPROVE_COLS, IMPROVE_COL_HINTS, computeImproveGrid, matchesDig, classifyImproveCell, fmtTime, cellColor } from '../lib/math.js';
import CellHistoryChart from './CellHistoryChart.jsx';

export default function ImproveGrid({ history, digitSize, baselineMs, selectedCells, onToggleCell, onToggleRow, t, light, pastSessions, onViewSession }) {
  const [openCell, setOpenCell] = useState(null);
  const grid = computeImproveGrid(history, digitSize);
  const cellBest = {};
  for (const op of ["+", "−", "×", "÷"]) { cellBest[op] = {}; for (const col of IMPROVE_COLS[op]) { let best = 0; for (const s of pastSessions) { const count = (s.solved || []).filter(p => p.op === op && matchesDig(p.a, p.op, p.b, digitSize) && classifyImproveCell(p.a, p.op, p.b) === col).length; if (count > best) best = count; } cellBest[op][col] = best; } }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      {openCell && (() => { const [op, ...rest] = openCell.split(":"); const col = rest.join(":"); return <CellHistoryChart op={op} col={col} digitSize={digitSize} pastSessions={pastSessions} baselineMs={baselineMs} t={t} light={light} onViewSession={onViewSession} onClose={() => setOpenCell(null)} />; })()}
      {["+", "−", "×", "÷"].map(op => {
        const cols = IMPROVE_COLS[op]; const rowKeys = cols.map(col => `${op}:${col}`); const allSelected = rowKeys.every(k => selectedCells.has(k));
        return (
          <div key={op} style={{ display: "flex", alignItems: "stretch", gap: 6 }}>
            <button onClick={() => onToggleRow(op, !allSelected)} style={{ width: 42, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, background: allSelected ? `${t.checkBg}22` : "transparent", border: `1px solid ${allSelected ? t.checkBorder : t.rowBorder}`, borderRadius: 6, cursor: "pointer", padding: "4px 2px", flexShrink: 0 }}>
              <span style={{ fontSize: 17, fontWeight: 700, color: allSelected ? t.checkBorder : t.text }}>{op}</span>
              <span style={{ fontSize: 8, color: allSelected ? t.checkBorder : t.labelText }}>{allSelected ? "all✓" : "all"}</span>
            </button>
            {cols.map(col => {
              const data = grid[op][col]; const key = `${op}:${col}`; const sel = selectedCells.has(key);
              const { bg, text, border, hasData } = cellColor(data.count, data.median, baselineMs, light);
              const activeBorder = sel ? t.checkBorder : (border ?? t.rowBorder); const fg = hasData ? text : t.subText;
              return (
                <div key={col} style={{ flex: 1, borderRadius: 6, border: `2px solid ${activeBorder}`, background: sel ? `${t.checkBg}18` : (bg || "transparent"), display: "flex", flexDirection: "row", transition: "border-color 0.15s", boxShadow: sel ? `0 0 0 1px ${t.checkBorder}44` : "none" }}>
                  <button onClick={() => onToggleCell(key)} style={{ flex: 1, background: "transparent", border: "none", borderRight: `1px solid ${activeBorder}`, cursor: "pointer", fontFamily: "inherit", padding: "7px 4px 7px 6px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2 }}>
                    <span style={{ fontSize: 9, color: fg, letterSpacing: "0.07em", textTransform: "uppercase", fontWeight: 700 }}>{col}</span>
                    {IMPROVE_COL_HINTS[op]?.[col] && <span style={{ fontSize: 9, color: fg, opacity: 0.7 }}>({IMPROVE_COL_HINTS[op][col]})</span>}
                    <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}><span style={{ fontSize: 10, fontWeight: 600, color: fg }}>avg</span><span style={{ fontSize: 15, fontWeight: 800, color: fg, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{hasData ? fmtTime(data.median) : "—"}</span></div>
                    {hasData && <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}><span style={{ fontSize: 10, fontWeight: 600, color: fg, opacity: 0.7 }}>target</span><span style={{ fontSize: 13, fontWeight: 700, color: fg, opacity: 0.75, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{fmtTime(baselineMs)}</span></div>}
                    <span style={{ fontSize: 9, color: fg, opacity: 0.6 }}>{cellBest[op][col] > 0 ? `best ${cellBest[op][col]}` : "no data"}</span>
                  </button>
                  <button onClick={() => setOpenCell(key)} style={{ width: 22, background: "transparent", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: fg, opacity: 0.5, fontSize: 11, padding: 0, flexShrink: 0 }} title="view history">↗</button>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
