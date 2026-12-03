// 毎日のアドバイス：InBodyの段階＋その日の睡眠・食事
import { dailyAdvice, mdShort } from "./advice.js";
import { grade, GRADE_COLOR } from "./mealScore.js";

export default function AdviceCard({ rec, meals, snacks, plan, settings, avg7, title = "今日のアドバイス" }) {
  const A = dailyAdvice({ rec, meals, snacks, plan, settings, avg7 });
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
      {A.alert && <div className="adv-alert">⚠️ {A.alert}</div>}
      {A.good.length > 0 && <div className="small" style={{ color: "#1e7a45", fontWeight: 800 }}>できている：{A.good.join("　")}</div>}
      {A.tips.map((t, i) => (
        <div key={i} className="small adv-tip"><b>{i + 1}</b><span>{t}</span></div>
      ))}
      {!A.tips.length && !A.content.length && <div className="small" style={{ fontWeight: 800, marginTop: 6 }}>今日は言うことなし。この調子で続けよう。</div>}
      {A.content.length > 0 && <>
        <div className="adv-sub">🍽 食べる内容の指導</div>
        {A.content.map((t, i) => <div key={i} className="small adv-tip"><b>●</b><span>{t}</span></div>)}
      </>}
      {A.improve && A.improve.lines.length > 0 && (
        <div className="adv-improve">
          <div style={{ fontWeight: 900, fontSize: 14 }}>🍳 改善案（明日はこう食べよう）</div>
          {A.improve.lines.map((x, i) => (
            <div key={i} className="small" style={{ padding: "5px 0", borderTop: i ? "1px dashed var(--line)" : 0 }}>
              <b style={{ display: "inline-block", width: 34 }}>{x.l}</b><span className="tiny muted">{x.now}</span>
              <div style={{ marginLeft: 34, fontWeight: 700, color: "var(--green2)" }}>{x.chg.join("　")}</div>
            </div>
          ))}
          <div className="small" style={{ marginTop: 6, fontWeight: 800 }}>改善すると：約{A.improve.kcal.toLocaleString()}kcal（{A.improve.dk >= 0 ? "+" : ""}{A.improve.dk.toLocaleString()}）・たんぱく質{A.improve.p}g（{A.improve.dp >= 0 ? "+" : ""}{A.improve.dp}）・脂質{A.improve.fatpct}%</div>
        </div>
      )}
      {A.family.length > 0 && (
        <div className="adv-family">
          <div style={{ fontWeight: 900, fontSize: 14 }}>🏠 おうちの人にお願いしてみよう</div>
          <div className="tiny" style={{ margin: "2px 0 6px" }}>体づくりは、家での食事が一番の土台です。毎日ごはんを作ってくれるおうちの人に、今日の記録を見せて相談してみよう。「ありがとう」も忘れずに。</div>
          {A.family.map((t, i) => <div key={i} className="small" style={{ display: "flex", gap: 6, padding: "2px 0" }}><b>・</b><span>{t}</span></div>)}
        </div>
      )}
      <div className="tiny muted" style={{ marginTop: 6 }}>{plan.phase === "cut" ? "体脂肪率が基準以上のため、食べる中身（脂質25%以下・揚げ物とお菓子）を厳しめに評価しています。" : "カロリーの目安はチームの目標値です。"}</div>
    </div>
  );
}
