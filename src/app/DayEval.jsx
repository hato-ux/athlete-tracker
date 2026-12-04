// 日ごとの記録の振り返り（食事の評価・アドバイス）。指導者の選手画面と、選手のホームで共通
import { useState } from "react";
import { todayKey, addDays, mdw, toRecord, recKcal, eatCount, pos, avg, FATIGUE, kcalTarget } from "./model.js";
import { Stat } from "./ui.jsx";
import MealScore from "./MealScore.jsx";
import AdviceCard from "./AdviceCard.jsx";
import { bodyPlan } from "./advice.js";

export default function DayEval({ athlete, rows, phys, settings, player, onEdit }) {
  const today = todayKey();
  const all = rows.filter(r => r.saved).map(r => r.record_date).sort().reverse();
  const recent = all.filter(d => d >= addDays(today, -20));
  const [d, setD] = useState(recent[0] || all[0]);
  const title = player ? "📅 過去の記録" : "🍽 日ごとの食事の評価";
  if (!all.length) return <div className="card"><h2>{title}</h2><div className="small muted">まだ記録がありません。</div></div>;
  const cur = all.includes(d) ? d : all[0];
  const chips = recent.includes(cur) ? recent : [cur, ...recent];
  const rec = toRecord(rows.find(r => r.record_date === cur));
  const plan = bodyPlan(athlete, phys, settings, pos(rec.weight));
  const target = plan.kcal || kcalTarget(athlete, settings);
  const k7 = rows.filter(r => r.saved && r.record_date >= addDays(cur, -6) && r.record_date <= cur).map(r => recKcal(toRecord(r))).filter(v => v > 0);
  const avg7 = k7.length ? avg(k7) : null;
  return <>
    <div className="card">
      <h2>{title}<span className="aside">{player ? "日付を押すとその日の評価" : "選手に表示されている内容"}</span></h2>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div className="chips scroll-x" style={{ flexWrap: "nowrap", flex: 1, minWidth: 0 }}>{chips.map(x => <button key={x} className={"chip" + (x === cur ? " on" : "")} style={x === cur ? { background: "var(--green)", color: "#fff", flex: "none" } : { flex: "none" }} onClick={() => setD(x)}>{mdw(x)}</button>)}</div>
        <label className="date-pick" title="もっと前の日を選ぶ">
          <span className="small" style={{ fontWeight: 800 }}>📅 前の日</span>
          <input type="date" value={cur} max={today} onChange={e => { const v = e.target.value; if (!v) return; const hit = all.find(x => x <= v); hit && setD(hit); }} />
        </label>
      </div>
      <div className="stats s4" style={{ marginTop: 10 }}>
        <Stat label="体重" value={pos(rec.weight)} unit="kg" />
        <Stat label="睡眠" value={pos(rec.sleep)} unit="h" sub={rec.bed && rec.wake ? `${rec.bed}→${rec.wake}` : ""} />
        <Stat label="体調" value={FATIGUE[rec.fatigue]?.label} />
        <Stat label="摂取" value={recKcal(rec)} unit="kcal" digits={0} sub={`${eatCount(rec)}食`} />
      </div>
      <MealScore meals={rec.meals} snacks={rec.snacks} kcalTarget={target} bw={plan.bw} goal={athlete.goal || "bulk"} plan={plan} />
      {rec.memo && <div className="small" style={{ marginTop: 8 }}>💬 {rec.memo}</div>}
      {player && onEdit && cur >= addDays(today, -6) && <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={() => onEdit(cur)}>✏️ この日の記録を直す</button>}
    </div>
    <AdviceCard rec={rec} meals={rec.meals} snacks={rec.snacks} plan={plan} settings={settings} avg7={avg7} />
  </>;
}
