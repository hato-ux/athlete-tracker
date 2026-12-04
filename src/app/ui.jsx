import { useEffect, useRef, useState } from "react";

export function Header({ sub, title, onBack, right, children }) {
  return (
    <div className="hdr">
      {onBack && <button className="back" data-back onClick={onBack}>‹ 戻る</button>}
      <div className="row">
        <div>
          {sub && <div className="sub">{sub}</div>}
          <h1>{title}</h1>
        </div>
        {right && <div className="right">{right}</div>}
      </div>
      {children}
    </div>
  );
}

export function Seg({ items, value, onChange, dark }) {
  return (
    <div className={"seg" + (dark ? " dark" : "")} role="group">
      {items.map(([v, label, n]) => (
        <button key={String(v)} aria-pressed={value === v} onClick={() => onChange(v)}>
          {label}{n != null && <span className="n">{n}</span>}
        </button>
      ))}
    </div>
  );
}

export function TabBar({ items, value, onChange, wide }) {
  return (
    <nav className={"tabbar" + (wide ? " wide" : "")}>
      <div className="in">
        {items.map(t => (
          <button key={t.id} className={String(t.label).length >= 6 ? "long" : undefined} aria-current={value === t.id ? "page" : undefined} onClick={() => onChange(t.id)}>
            <span className="i">{t.icon}{t.badge ? <span className="badge">{t.badge > 99 ? "99+" : t.badge}</span> : null}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const k = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  return (
    <div className="sheet-bg" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="sheet-h"><span className="t">{title}</span><button className="x" onClick={onClose} aria-label="閉じる">✕</button></div>
        <div className="sheet-b">{children}</div>
      </div>
    </div>
  );
}

let toastSetter = null;
export function ToastHost() {
  const [msg, setMsg] = useState(null);
  useEffect(() => { toastSetter = setMsg; return () => (toastSetter = null); }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t); }, [msg]);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}
export const toast = m => toastSetter && toastSetter(m);

// カロリーは4,000kcal以下を赤
export const KCAL_RED = 4000;
export const kcalColor = v => (v != null && v > 0 && v <= KCAL_RED ? "var(--red)" : undefined);
export function Stat({ label, value, unit, digits = 1, sub, subClass }) {
  const red = unit === "kcal" && typeof value === "number" && kcalColor(value);
  return (
    <div className="stat">
      <div className="l">{label}</div>
      <div className={"v" + (typeof value === "string" ? " txt" : "")} style={red ? { color: red } : null}>{value == null ? "--" : typeof value === "number" ? value.toFixed(digits) : value}{value != null && unit && <small>{unit}</small>}</div>
      {sub && <div className={"d " + (subClass || "")}>{sub}</div>}
    </div>
  );
}

export function Bar({ ratio, gold }) {
  const r = Math.max(0, Math.min(1, ratio || 0));
  return <div className={"bar" + (gold ? " gold" : "")}><i style={{ width: r * 100 + "%" }} /></div>;
}

export const Spinner = () => <div className="spinner" aria-label="読み込み中" />;

// ---- 横にスライドできる折れ線グラフ（タップで日付と数値） ----
// labels: ツールチップ用の表示（例 2026/11/28）, axis: 軸ラベル（例 11/28）
// series: [{key,label,color,values,dash?,counts?}]
export function Chart({ labels, axis, series, unit = "", height = 160, step = 34, digits = 1, refLine = null, refLabel, band = null, fill = false, low = null, lowLabel, empty = "データが2件以上になるとグラフが出ます" }) {
  const [sel, setSel] = useState(null);
  const [cw, setCw] = useState(0);
  const box = useRef(null);
  const n = labels.length;
  useEffect(() => {
    const el = box.current; if (!el) return;
    const upd = () => setCw(el.clientWidth);
    upd();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(upd) : null;
    ro && ro.observe(el);
    return () => ro && ro.disconnect();
  }, []);
  useEffect(() => { const el = box.current; if (el) el.scrollLeft = el.scrollWidth; setSel(null); }, [n, cw > 0]);
  const pts = series.flatMap(s => s.values.filter(v => v != null));
  if (n < 2 || pts.length < 2) return <div className="empty">{empty}</div>;
  const AX = 34, T = 10, B = 22, PX = 12, H = height;
  const PW = Math.max(cw || 0, (n - 1) * step + PX * 2);
  const extra = [refLine, low, band?.[0], band?.[1]].filter(v => v != null);
  let min = Math.min(...pts, ...extra), max = Math.max(...pts, ...extra);
  const pd = (max - min) * 0.12 || 1; min -= pd; max += pd;
  const x = i => PX + (i / (n - 1)) * (PW - PX * 2);
  const y = v => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = [min + pd, (min + max) / 2, max - pd];
  const gap = (PW - PX * 2) / (n - 1);
  const every = Math.max(1, Math.ceil(40 / gap));
  const tdig = digits === 0 || Math.abs(max - min) > 30 ? 0 : 1;
  const fmt = v => (v == null ? "--" : v.toFixed(digits));
  return (
    <div>
      <div style={{ display: "flex" }}>
        <svg width={AX} height={H} style={{ flexShrink: 0, display: "block" }} aria-hidden>
          {ticks.map((t, i) => <text key={i} x={AX - 4} y={y(t) + 3} fontSize="10" textAnchor="end" fill="#8a8f86" fontFamily="Barlow Condensed">{t.toFixed(tdig)}</text>)}
        </svg>
        <div ref={box} className="scroll-x" style={{ flex: 1 }}>
          <svg width={PW} height={H} style={{ display: "block", touchAction: "pan-x" }}>
            {band && <rect x={0} width={PW} y={y(band[1])} height={Math.max(0, y(band[0]) - y(band[1]))} fill="#1e9e5a" opacity=".08" />}
            {ticks.map((t, i) => <line key={i} x1={0} x2={PW} y1={y(t)} y2={y(t)} stroke="#ece9e0" />)}
            {low != null && <>
              <rect x={0} width={PW} y={y(low)} height={Math.max(0, H - B - y(low))} fill="#d63a2f" opacity=".07" />
              <line x1={0} x2={PW} y1={y(low)} y2={y(low)} stroke="#d63a2f" strokeDasharray="3 3" opacity=".7" />
              {lowLabel && <text x={PW - 4} y={y(low) + 12} fontSize="10" textAnchor="end" fill="#d63a2f" fontWeight="700">{lowLabel}</text>}
            </>}
            {refLine != null && <>
              <line x1={0} x2={PW} y1={y(refLine)} y2={y(refLine)} stroke="#1e9e5a" strokeDasharray="5 4" />
              {refLabel && <text x={PW - 4} y={y(refLine) - 4} fontSize="10" textAnchor="end" fill="#1e9e5a" fontWeight="700">{refLabel}</text>}
            </>}
            {labels.map((l, i) => ((i % every === 0 && n - 1 - i >= every) || i === n - 1) && (
              <text key={i} x={x(i)} y={H - 6} fontSize="10" textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fill="#8a8f86">{(axis || labels)[i]}</text>
            ))}
            {sel != null && <line x1={x(sel)} x2={x(sel)} y1={T} y2={H - B} stroke="#18211b" strokeDasharray="3 2" opacity=".45" />}
            {series.map(s => {
              const p = s.values.map((v, i) => (v == null ? null : [x(i), y(v), i])).filter(Boolean);
              const d = p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" ");
              return (
                <g key={s.key}>
                  {fill && !s.dash && p.length > 1 && <path d={`${d} L${p[p.length - 1][0]} ${H - B} L${p[0][0]} ${H - B} Z`} fill={s.color} opacity=".08" />}
                  <path d={d} fill="none" stroke={s.color} strokeWidth={s.dash ? 1.5 : 2.2} strokeDasharray={s.dash ? "4 3" : undefined} strokeLinejoin="round" />
                  {!s.dash && p.map(q => <circle key={q[2]} cx={q[0]} cy={q[1]} r={sel === q[2] ? 5 : n > 60 ? 2.5 : 3.5} fill={(low != null && s.values[q[2]] <= low) ? "#d63a2f" : s.color} stroke={sel === q[2] ? "#fff" : "none"} strokeWidth="1.5" />)}
                </g>
              );
            })}
            {labels.map((l, i) => (
              <rect key={i} x={x(i) - gap / 2} y={0} width={gap} height={H} fill="transparent"
                onMouseEnter={() => setSel(i)} onClick={() => setSel(i)} onTouchStart={() => setSel(i)} />
            ))}
          </svg>
        </div>
      </div>
      {sel != null ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "var(--soft)", borderRadius: 10, padding: "7px 10px", marginTop: 6, fontSize: 13 }}>
          <b>{labels[sel]}</b>
          {series.map(s => (
            <span key={s.key} style={{ color: s.color, fontWeight: 800 }}>
              {(series.length > 1 || s.label) && s.label + " "}<span className="num" style={{ fontSize: 17 }}>{fmt(s.values[sel])}</span>
              {s.counts?.[sel] ? <span className="tiny muted"> ({s.counts[sel]}人)</span> : null}
            </span>
          ))}
          <span className="tiny muted">{unit}</span>
          <button onClick={() => setSel(null)} style={{ marginLeft: "auto", border: 0, background: "none", color: "#999", fontSize: 15 }} aria-label="閉じる">✕</button>
        </div>
      ) : (
        <div className="tiny muted center" style={{ marginTop: 4 }}>{PW > cw + 1 ? "← 横にスライドで過去・" : ""}タップで日付と数値</div>
      )}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", fontSize: 12, fontWeight: 800, marginTop: 6 }}>
      {items.map(([c, l, dash]) => (
        <span key={l} style={{ color: c, display: "inline-flex", alignItems: "center", gap: 4 }}>
          <svg width="18" height="8"><line x1="0" x2="18" y1="4" y2="4" stroke={c} strokeWidth="2.5" strokeDasharray={dash ? "4 3" : undefined} /></svg>{l}
        </span>
      ))}
    </div>
  );
}
