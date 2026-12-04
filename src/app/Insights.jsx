// ②体重の予測 ③体調の予兆 ④週の振り返り の表示
import { weightForecast, riskFor, weeklyReview } from "./insights.js";
import { todayKey, addDays, mdw } from "./model.js";

const sgn = (v, d = 1) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d);
const GOAL_DAYS = [["2027-03-31", "3/31（春）"], ["2027-07-01", "2027/7/1"]];

// ② 体重の予測
export function ForecastCard({ rows, coach, settings }) {
  const f = weightForecast(rows);
  if (!f.ok) {
    const n = f.need;
    return (
      <div className="card ins">
        <h2>📈 体重の予測</h2>
        <div className="small muted" style={{ lineHeight: 1.7 }}>
          予測には、もう少し記録が必要です
          {n.w ? `（体重をあと${n.w}日分` : "（"}{n.span ? `・${n.span}日以上の期間` : ""}{n.k ? `・朝昼夕の3食がそろった日をあと${n.k}日分` : ""}）。<br />
          毎日、体重と3食を入れると、{coach ? "この選手" : "あなた"}に合った「月＋1kgに必要なカロリー」が出ます。
        </div>
      </div>
    );
  }
  const good = f.perMonth >= f.gain * 0.8;
  return (
    <div className="card ins">
      <h2>📈 体重の予測<span className="aside">直近4週の記録から</span></h2>
      <div className="ins-row">
        <div><span>今の体重（推定）</span><b>{f.now.toFixed(1)}<small>kg</small></b></div>
        <div><span>このペースだと</span><b style={{ color: good ? "var(--green)" : f.perMonth < 0 ? "var(--red)" : "#b57b00" }}>{sgn(f.perMonth)}<small>kg/月</small></b></div>
      </div>
      <div className="ins-row">
        {GOAL_DAYS.filter(([d]) => d > todayKey()).map(([d, l]) => <div key={d}><span>{l}には</span><b>{f.at(d).toFixed(1)}<small>kg</small></b></div>)}
      </div>
      <div className="ins-box">
        3食そろった日の平均は <b>{f.kAvg.toLocaleString()}kcal</b>（{f.kN}日分）。<br />
        {coach ? "この選手" : "あなた"}の体重が変わらない量は約 <b>{f.maint.toLocaleString()}kcal</b>。<br />
        月＋{f.gain}kgには、最低でも1日 <b>{f.tgt.toLocaleString()}kcal</b>
        {f.diff > 50 ? <>（今より <b style={{ color: "var(--red)" }}>あと{f.diff.toLocaleString()}kcal</b>：ご飯1杯≒250kcal・おにぎり1個≒180kcal）</> : <>（今の量で体重は増えるペース）</>}<br />
        <span className="muted">チームの目安は1日{(settings?.kcal?.bulk || 4500).toLocaleString()}kcal。筋肉を増やすには、こちらを目指そう。</span>
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>3食そろった日だけで計算しています。食べたのに書き忘れた物があると、量は少なめに出ます。体重はぶれをならした値です。</div>
    </div>
  );
}

// ③ 体調の予兆（選手画面・選手詳細）
export function RiskCard({ athlete, rows, settings, coach }) {
  const r = riskFor(athlete, rows, todayKey(), settings);
  if (!r.enough || !r.level) return null;
  return (
    <div className={"card ins-risk " + r.level}>
      <h2>{r.level === "red" ? "🚨 体調が崩れそうなサイン" : "⚠️ 体調に気をつけたいサイン"}</h2>
      <ul>{r.reasons.map(x => <li key={x.t}>{x.t}</li>)}</ul>
      <div className="small" style={{ marginTop: 6 }}>
        {coach ? "声をかけて、練習量・睡眠・食事を確認してください。" : "今日は早めに寝て、食事と補食をしっかり。痛みや熱があれば指導者に伝えよう。"}
      </div>
    </div>
  );
}

// ④ 週の振り返り
export function WeekCard({ athlete, rows, settings, coach }) {
  const t = todayKey(), dow = new Date().getDay();
  // 日曜は今日まで、それ以外は先週の日曜まで（月〜土は前の週の振り返りを見る）
  let end = dow === 0 ? t : addDays(t, -dow);
  let w = weeklyReview(athlete, rows, end, settings), mid = false;
  // 先週の記録がないときは、今週ここまでの分を出す
  if (!w.days && end !== t) { end = t; w = weeklyReview(athlete, rows, t, settings); mid = true; }
  const fresh = dow === 0 || dow === 1;
  return (
    <div className="card ins" style={fresh ? { borderLeft: "6px solid var(--gold)" } : null}>
      <h2>🗓 {mid ? "この7日の振り返り" : fresh ? "今週の振り返り" : "先週の振り返り"}<span className="aside">{w.label}</span></h2>
      <div className="ins-row four">
        <div><span>記録</span><b>{w.days}<small>/7日</small></b></div>
        <div><span>睡眠</span><b>{w.sl != null ? w.sl.toFixed(1) : "—"}<small>h</small></b></div>
        <div><span>食事</span><b>{w.k != null ? w.k.toLocaleString() : "—"}<small>kcal</small></b></div>
        <div><span>体重</span><b>{w.wTxt || "—"}</b></div>
      </div>
      {w.good.length > 0 && <div className="ins-list good"><b>👍 よかったこと</b><ul>{w.good.map(x => <li key={x}>{x}</li>)}</ul></div>}
      {w.fix.length > 0 && <div className="ins-list fix"><b>⚠ 足りなかったこと</b><ul>{w.fix.map(x => <li key={x}>{x}</li>)}</ul></div>}
      <div className="ins-goal"><span>{coach ? "来週の目標（選手に表示）" : "来週の目標"}</span><b>🎯 {w.goal}</b></div>
    </div>
  );
}

// 指導者：③予兆のある選手 と ④今週要注意の5人
export function TeamRisk({ roster, byAthlete, settings, go }) {
  const list = roster.map(a => ({ a, r: riskFor(a, byAthlete[a.id] || [], todayKey(), settings) })).filter(x => x.r.level)
    .sort((x, y) => (x.r.level === y.r.level ? y.r.score - x.r.score : x.r.level === "red" ? -1 : 1));
  return (
    <div className="card">
      <h2>🩺 体調が崩れる前に気づきたい選手<span className="aside">直近3〜7日</span></h2>
      {!list.length && <div className="small muted">いまは目立ったサインはありません 👍</div>}
      {list.map(({ a, r }) => (
        <button key={a.id} className={"ins-person " + r.level} onClick={() => go(`/c/a/${a.id}`)}>
          <b>{r.level === "red" ? "🚨" : "⚠️"} {a.name}</b>
          <span>{r.reasons.map(x => x.t).join("／")}</span>
        </button>
      ))}
      <div className="tiny muted" style={{ marginTop: 6 }}>睡眠不足・疲労・体力の残り・痛み・体重の減少・食事量・練習量の増え方が重なると出ます。</div>
    </div>
  );
}

export function TeamWeek({ roster, byAthlete, settings, go }) {
  const t = todayKey(), dow = new Date().getDay();
  let end = dow === 0 ? t : addDays(t, -dow);
  if (!roster.some(a => (byAthlete[a.id] || []).some(r => r.saved && r.record_date > addDays(end, -7) && r.record_date <= end))) end = t;
  const rows = roster.map(a => {
    const w = weeklyReview(a, byAthlete[a.id] || [], end, settings);
    const r = riskFor(a, byAthlete[a.id] || [], end, settings);
    return { a, w, r, s: w.fix.length * 2 + r.score + (7 - w.days) };
  }).sort((x, y) => y.s - x.s).slice(0, 5);
  return (
    <div className="card">
      <h2>🗓 {end === t ? "この7日で" : dow === 0 || dow === 1 ? "今週" : "先週"}要注意の5人<span className="aside">{mdw(addDays(end, -6))}〜{mdw(end)}</span></h2>
      {rows.map(({ a, w }) => (
        <button key={a.id} className="ins-person" onClick={() => go(`/c/a/${a.id}`)}>
          <b>{a.name}<small>　記録{w.days}/7日・睡眠{w.sl != null ? w.sl.toFixed(1) : "—"}h・食事{w.k != null ? w.k.toLocaleString() : "—"}kcal</small></b>
          <span>{w.fix.slice(0, 2).join("／") || "—"}</span>
          <span className="g">🎯 {w.goal}</span>
        </button>
      ))}
    </div>
  );
}
