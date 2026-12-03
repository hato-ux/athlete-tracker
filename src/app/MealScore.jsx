// 食事の点数とバランスのチャート（朝・昼・夜それぞれ＋1日の合計）
import { GROUPS, DAY_TARGET, scoreMeal, scoreDay, grade, GRADE_COLOR, round1, mealGroups } from "./mealScore.js";

const MEAL_TARGET = { staple: 1, main: 1, side: 1, dairy: 0.5, fruit: 0.5 };

// 5角形のレーダーチャート。値は目標に対する割合（1＝目標ちょうど、最大1.5まで表示）
function Radar({ g, target, size = 120, labels = true, color = "#2d5a2d" }) {
  const pad = labels ? 26 : 4, R = size / 2 - pad, c = size / 2, MAX = 1.5;
  const ang = i => -Math.PI / 2 + (i * 2 * Math.PI) / GROUPS.length;
  const pt = (i, r) => [c + Math.cos(ang(i)) * r, c + Math.sin(ang(i)) * r];
  const poly = r => GROUPS.map((_, i) => pt(i, r).join(",")).join(" ");
  const vals = GROUPS.map(x => Math.min(MAX, (g[x.k] || 0) / target[x.k]));
  const shape = vals.map((v, i) => pt(i, (v / MAX) * R).join(",")).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="食事バランスのチャート">
      <polygon points={poly(R)} fill="none" stroke="#e3dfd4" />
      <polygon points={poly(R / MAX)} fill="#f3f7f0" stroke="#9fb89a" strokeDasharray="3 3" />
      {GROUPS.map((_, i) => <line key={i} x1={c} y1={c} x2={pt(i, R)[0]} y2={pt(i, R)[1]} stroke="#eeeae0" />)}
      <polygon points={shape} fill={color} fillOpacity=".28" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      {vals.map((v, i) => { const [x, y] = pt(i, (v / MAX) * R); return <circle key={i} cx={x} cy={y} r="2.5" fill={color} />; })}
      {labels && GROUPS.map((x, i) => {
        const [lx, ly] = pt(i, R + 13);
        return <text key={x.k} x={lx} y={ly + 4} textAnchor="middle" fontSize="10" fontWeight="800" fill={vals[i] >= 1 ? "#1e7a45" : "#6b7268"}>{x.label}</text>;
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

export default function MealScore({ meals, snacks, kcalTarget, eatTarget }) {
  const mealK = Math.round(kcalTarget * 0.25 / 50) * 50;
  const snackItems = (snacks || []).flatMap(s => s.items || []);
  const day = scoreDay(meals, snackItems, kcalTarget, eatTarget);
  const list = [["morning", "朝"], ["lunch", "昼"], ["dinner", "夜"]].map(([id, l]) => ({ ...scoreMeal(meals?.[id]?.items, mealK), id, l }));
  const sg = mealGroups(snackItems), sk = snackItems.reduce((t, i) => t + (parseFloat(i.kcal) || 0), 0);
  if (day.score == null) return null;
  return (
    <div className="ms">
      <div className="ms-day">
        <Radar g={day.g} target={DAY_TARGET} size={150} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="tiny muted" style={{ fontWeight: 800 }}>1日の合計（朝・昼・夜・補食）</div>
          <Badge s={day.score} big />
          <div className="small" style={{ marginTop: 4 }}><b className="num" style={{ fontSize: 16 }}>{Math.round(day.k).toLocaleString()}</b> / {kcalTarget.toLocaleString()}kcal・{day.eats}回</div>
          <div className="ms-bars">
            {GROUPS.map(x => (
              <div key={x.k} className="ms-bar"><span>{x.label}</span><i><b style={{ width: `${Math.min(100, day.g[x.k] / DAY_TARGET[x.k] * 100)}%`, background: day.g[x.k] >= DAY_TARGET[x.k] ? "#1e9e5a" : day.g[x.k] >= DAY_TARGET[x.k] * 0.6 ? "#d4a20f" : "#d63a2f" }} /></i><em>{round1(day.g[x.k])}/{DAY_TARGET[x.k]}</em></div>
            ))}
          </div>
        </div>
      </div>
      {day.notes.length > 0 && <div className="small ms-note">● {day.notes.slice(0, 3).join("　● ")}</div>}

      <div className="ms-meals">
        {list.map(m => (
          <div key={m.id} className="ms-meal">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}><b>{m.l}</b>{m.score != null && <span className="tiny muted" style={{ marginLeft: "auto" }}>{Math.round(m.k)}kcal</span>}</div>
            {m.score == null ? <div className="tiny muted" style={{ padding: "26px 0", textAlign: "center" }}>記録なし</div> : <>
              <Badge s={m.score} />
              <div style={{ display: "flex", justifyContent: "center" }}><Radar g={m.g} target={MEAL_TARGET} size={96} labels={false} /></div>
              <div className="tiny" style={{ color: m.notes.length ? "#b5651d" : "#1e7a45", fontWeight: 700, minHeight: 28 }}>{m.notes.length ? m.notes[0] : "バランス◎"}</div>
            </>}
          </div>
        ))}
      </div>
      <div className="small ms-snack"><b>補食</b>{snackItems.length ? <> {Math.round(sk)}kcal・{snackItems.map(i => i.name).join("、")}{sg.sweet >= 1 ? <span className="tag" style={{ background: "#fbeee0", color: "#b5651d", marginLeft: 4 }}>お菓子多め</span> : ""}</> : <span className="muted"> なし（練習前後におにぎり・牛乳などを）</span>}</div>
      <div className="tiny muted" style={{ marginTop: 6 }}>チャートは主食・主菜・副菜・乳製品・果物を、目標の量（点線＝目標）と比べたものです。1食の目安 {mealK}kcal。</div>
    </div>
  );
}
