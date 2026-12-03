// 毎日のアドバイス：InBodyの段階＋その日の睡眠・食事
import { dailyAdvice, mdShort } from "./advice.js";
import { grade, GRADE_COLOR } from "./mealScore.js";

export default function AdviceCard({ rec, meals, snacks, plan, settings, title = "今日のアドバイス" }) {
  const A = dailyAdvice({ rec, meals, snacks, plan, settings });
  const g = grade(A.score);
  return (
    <div className="card adv" style={{ borderLeft: `6px solid ${GRADE_COLOR[g]}` }}>
      <h2>💬 {title}<span className="aside">{plan.ib ? `InBody ${mdShort(plan.ib.date)}を元に` : "チーム目標で評価"}</span></h2>
      <div className="adv-plan">
        <div><b>今の段階：{plan.label}</b></div>
        <div className="tiny">{plan.why}</div>
        {plan.ib && <div className="tiny muted" style={{ marginTop: 3 }}>体重{plan.ib.w}kg・除脂肪{plan.ib.ffm}kg・体脂肪率{Math.round(plan.ib.pbf * 10) / 10}%{plan.ib.dffm != null ? `（${plan.ib.months}ヶ月で除脂肪${plan.ib.dffm >= 0 ? "+" : ""}${Math.round(plan.ib.dffm * 10) / 10}kg）` : ""}</div>}
        <div className="small" style={{ marginTop: 4, fontWeight: 800 }}>1日の目安：{plan.kcal.toLocaleString()}kcal・たんぱく質{plan.p}g・炭水化物{plan.c}g・睡眠{settings.sleepTarget}時間</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0 6px" }}>
        <span style={{ background: GRADE_COLOR[g], color: "#fff", borderRadius: 10, padding: "4px 12px", fontWeight: 900, fontSize: 20 }}>{g}</span>
        <span className="num" style={{ fontSize: 30, fontWeight: 700, lineHeight: 1 }}>{A.score}</span><span className="tiny muted">点（睡眠30・カロリー25・たんぱく質25・その他20）</span>
      </div>
      {A.good.length > 0 && <div className="small" style={{ color: "#1e7a45", fontWeight: 800 }}>できている：{A.good.join("　")}</div>}
      {A.tips.map((t, i) => (
        <div key={i} className="small adv-tip"><b>{i + 1}</b><span>{t}</span></div>
      ))}
      {!A.tips.length && <div className="small" style={{ fontWeight: 800, marginTop: 6 }}>今日は言うことなし。この調子で続けよう。</div>}
      {plan.ib && <div className="tiny muted" style={{ marginTop: 6 }}>カロリーの目安は除脂肪量から計算した推定です（基礎代謝 370＋21.6×除脂肪量、毎日練習する時期の活動量1.9倍{plan.phase === "bulk" ? "＋増量分400kcal" : ""}）。</div>}
    </div>
  );
}
