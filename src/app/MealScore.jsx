import { kcalColor, KCAL_RED } from "./ui.jsx";
// 食事の点数と栄養のチャート（朝・昼・夜それぞれ＋1日の合計）
import { NUTS, sumNut, dayTargets, mealTargets, ratio, scoreNut, notesFor, grade, GRADE_COLOR, kcalPenalty } from "./mealScore.js";

const RED = "#d63a2f";
// 8角形のレーダーチャート。値は目標に対する割合（点線＝目標、外側＝目標の1.5倍）
function Radar({ t, T, size = 120, labels = true, color: col }) {
  const color = col || "#2d5a2d", pad = labels ? 40 : 4, R = size / 2 - pad, c = size / 2, MAX = 1.5, N = NUTS.length;
  const ang = i => -Math.PI / 2 + (i * 2 * Math.PI) / N;
  const pt = (i, r) => [c + Math.cos(ang(i)) * r, c + Math.sin(ang(i)) * r];
  const poly = r => NUTS.map((_, i) => pt(i, r).join(",")).join(" ");
  const vals = NUTS.map(x => Math.min(MAX, Math.max(0, ratio(x.k, t[x.k], T))));
  const shape = vals.map((v, i) => pt(i, (v / MAX) * R).join(",")).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="栄養のチャート">
      <polygon points={poly(R)} fill="none" stroke="#e3dfd4" />
      <polygon points={poly(R / MAX)} fill="#f3f7f0" stroke="#9fb89a" strokeDasharray="3 3" />
      {NUTS.map((_, i) => <line key={i} x1={c} y1={c} x2={pt(i, R)[0]} y2={pt(i, R)[1]} stroke="#eeeae0" />)}
      <polygon points={shape} fill={color} fillOpacity=".28" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      {labels && NUTS.map((x, i) => {
        const [lx, ly] = pt(i, R + 15);
        const red = x.k === "kcal" && color === RED;
        return <text key={x.k} x={lx} y={ly + 4} textAnchor="middle" fontSize="9" fontWeight="800" fill={red ? RED : vals[i] >= 0.95 ? "#1e7a45" : vals[i] >= 0.6 ? "#9a7a10" : "#c0392b"}>{x.label}</text>;
      })}
    </svg>
  );
}

function Badge({ s, big }) {
  const gr = grade(s);
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
      <span style={{ background: GRADE_COLOR[gr], color: "#fff", borderRadius: 8, padding: big ? "2px 10px" : "1px 7px", fontWeight: 900, fontSize: big ? 18 : 13 }}>{gr}</span>
      <span className="num" style={{ fontSize: big ? 34 : 22, fontWeight: 700, lineHeight: 1 }}>{s ?? "--"}</span>
      <span className="tiny muted">点</span>
    </div>
  );
}
const fmt = (k, v) => (k === "fe" ? v.toFixed(1) : Math.round(v).toLocaleString());
const tgtTxt = (k, T) => (k === "fatpct" ? `${T.fatpct[0]}〜${T.fatpct[1]}` : fmt(k, T[k]));

export default function MealScore({ meals, snacks, kcalTarget, bw, goal, plan }) {
  const T = { ...dayTargets(bw || 65, plan?.kcal || kcalTarget, goal), ...(plan ? { p: plan.p, c: plan.c, fatpct: [20, plan.fatMax] } : {}) };
  kcalTarget = T.kcal;
  const MT = mealTargets(T);
  const snackItems = (snacks || []).flatMap(s => s.items || []);
  const mealItems = ["morning", "lunch", "dinner"].map(k => meals?.[k]?.items || []);
  const all = [...mealItems.flat(), ...snackItems];
  if (!all.length) return null;
  const day = sumNut(all), dayNotes = notesFor(day, T);
  // 増量の選手はカロリー不足を大きく減点（夕食がまだなら、入れた食事の回数分の目標で判定）
  const bulk = !plan?.cut && (goal || "bulk") === "bulk";
  const done = mealItems.filter(x => x.length).length;
  const partial = !mealItems[2].length;
  const kT = partial ? T.kcal * Math.max(1, done) / 3 : T.kcal;
  const pen = bulk ? kcalPenalty(day.kcal, kT) : 0;
  // 増量の選手は1日4,000kcalを超えていなければA以上にしない（最高69点＝B）
  const capB = bulk && day.kcal <= KCAL_RED;
  const dayScore = Math.min(capB ? 69 : 100, Math.max(0, scoreNut(day, T) - pen));
  const list = [["朝", 0], ["昼", 1], ["夜", 2]].map(([l, i]) => {
    const it = mealItems[i]; if (!it.length) return { l, empty: true };
    const t = sumNut(it); return { l, t, s: Math.max(0, scoreNut(t, MT) - (bulk ? Math.round(kcalPenalty(t.kcal, MT.kcal) / 2) : 0)), notes: notesFor(t, MT, true).filter(x => !x.startsWith("たんぱく質")) };
  });
  const sn = sumNut(snackItems);
  const e = day.p * 4 + day.f * 9 + day.c * 4;
  const pc = e ? [day.p * 4, day.f * 9, day.c * 4].map(x => x / e * 100) : [0, 0, 0];
  return (
    <div className="ms">
      <div className="ms-day">
        <Radar t={day} T={T} size={180} color={day.kcal <= KCAL_RED ? RED : undefined} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="tiny muted" style={{ fontWeight: 800 }}>1日の合計（朝・昼・夜・補食）</div>
          <Badge s={dayScore} big />
          <div className="small" style={{ marginTop: 4 }}><b className="num" style={{ fontSize: 16, color: kcalColor(day.kcal) }}>{Math.round(day.kcal).toLocaleString()}</b> / {kcalTarget.toLocaleString()}kcal</div>
          {capB && pen === 0 && <div className="ms-pen">⚠ 4,000kcalを超えるまではB以下です</div>}
          {pen > 0 && <div className="ms-pen">⚠ カロリー不足で <b>−{pen}点</b>{partial ? `（夕食前：${done}食分の目標${Math.round(kT).toLocaleString()}kcalで判定）` : `（目標の${Math.round(day.kcal / kT * 100)}%）`}</div>}
          <div className="pfc" title="エネルギーの内訳">
            <i style={{ width: pc[0] + "%", background: "#c0392b" }} /><i style={{ width: pc[1] + "%", background: "#d4a20f" }} /><i style={{ width: pc[2] + "%", background: "#2d5a2d" }} />
          </div>
          <div className="tiny muted">たんぱく質{Math.round(pc[0])}%・脂質{Math.round(pc[1])}%・炭水化物{Math.round(pc[2])}%</div>
        </div>
      </div>
      <div className="ms-bars">
        {NUTS.map(x => {
          const r = ratio(x.k, day[x.k], T);
          return (
            <div key={x.k} className="ms-bar">
              <span>{x.label}</span>
              <i><b style={{ width: `${Math.min(100, r * 100)}%`, background: x.k === "kcal" && day.kcal <= KCAL_RED ? RED : r >= 0.95 ? "#1e9e5a" : r >= 0.6 ? "#d4a20f" : "#d63a2f" }} /></i>
              <em style={x.k === "kcal" && day.kcal <= KCAL_RED ? { color: RED } : null}>{fmt(x.k, day[x.k])}<small> / {tgtTxt(x.k, T)}{x.unit}</small></em>
            </div>
          );
        })}
      </div>
      {dayNotes.length > 0 && <div className="small ms-note">{dayNotes.slice(0, 3).map((n, i) => <span key={i} style={n.startsWith("カロリー") && day.kcal <= KCAL_RED ? { color: RED, fontWeight: 800 } : null}>{i ? "　" : ""}● {n}</span>)}</div>}

      <div className="ms-meals">
        {list.map(m => (
          <div key={m.l} className="ms-meal">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}><b>{m.l}</b>{!m.empty && <span className="tiny muted" style={{ marginLeft: "auto" }}>{Math.round(m.t.kcal)}kcal</span>}</div>
            {m.empty ? <div className="tiny muted" style={{ padding: "26px 0", textAlign: "center" }}>記録なし</div> : <>
              <Badge s={m.s} />
              <div style={{ display: "flex", justifyContent: "center" }}><Radar t={m.t} T={MT} size={96} labels={false} /></div>
              <div className="tiny" style={{ fontWeight: 800, color: m.t.p >= MT.p ? "#1e7a45" : "#c0392b" }}>たんぱく質 {Math.round(m.t.p)}g{m.t.p >= MT.p ? " ✓" : `（目標${MT.p}g）`}</div>
              <div className="tiny" style={{ color: m.notes.length ? "#b5651d" : "#1e7a45", fontWeight: 700, minHeight: 28 }}>{m.notes.length ? m.notes[0] : "栄養◎"}</div>
            </>}
          </div>
        ))}
      </div>
      <div className="small ms-snack"><b>補食</b>{snackItems.length ? <> {Math.round(sn.kcal)}kcal・たんぱく質{Math.round(sn.p)}g・炭水化物{Math.round(sn.c)}g</> : <span className="muted"> なし（練習前後におにぎり・牛乳などを）</span>}</div>
      {day.unknownKcal > 0 && <div className="tiny" style={{ color: "#b5651d", marginTop: 4 }}>※リストにない食べ物（{Math.round(day.unknownKcal)}kcal分）は栄養素に入っていません。</div>}
      <div className="tiny muted" style={{ marginTop: 6 }}>目標は{plan?.ib ? "InBodyの段階と" : ""}体重{bw || 65}kgで計算（たんぱく質{T.p}g・炭水化物{T.c}g・脂質はエネルギーの20〜{T.fatpct[1]}%、カルシウム・鉄・食物繊維・ビタミンCは食事摂取基準の15〜17歳男性）。1食の目安は1日の4分の1、たんぱく質は1食20g以上。栄養素：日本食品標準成分表2020年版（八訂）から引用（料理は材料から推定）。</div>
    </div>
  );
}
