import { useMemo, useState } from "react";
import { todayKey, addDays, md, slash, toRecord, recKcal, eatCount, pos, kcalTarget, FATIGUE, THROW_MAP, PAIN_LEVELS, mdw, avg, daysBetween } from "./model.js";
import { Chart, Legend, Seg, Stat, kcalColor, KCAL_RED } from "./ui.jsx";
import { isProtein } from "./RecordForm.jsx";

// 期間内の日付ごとの系列（記録のない日は null）
function daily(rows, from, to, get) {
  const m = {}; rows.forEach(r => { if (r.saved || r.weight || r.sleep) m[r.record_date] = r; });
  const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return { days, values: days.map(d => (m[d] ? get(m[d]) : null)) };
}
function movingAvg(values, n = 7) {
  return values.map((_, i) => avg(values.slice(Math.max(0, i - n + 1), i + 1)));
}

export function ConditionCharts({ athlete, rows, settings }) {
  const [period, setPeriod] = useState(30);
  const today = todayKey();
  const first = rows[0]?.record_date || today;
  const from = period === "all" ? first : addDays(today, -(period - 1));
  const target = kcalTarget(athlete, settings);
  const S = useMemo(() => {
    const W = daily(rows, from, today, r => pos(r.weight));
    // 記録が飛び飛びでも見やすいよう、記録のある日だけで描く系列も作る
    const only = (src) => { const idx = src.values.map((v, i) => (v != null ? i : -1)).filter(i => i >= 0); return { days: idx.map(i => src.days[i]), values: idx.map(i => src.values[i]) }; };
    const w = only(W);
    const sl = only(daily(rows, from, today, r => pos(r.sleep)));
    const fa = only(daily(rows, from, today, r => (r.saved ? toRecord(r).fatigue : null)));
    const kc = only(daily(rows, from, today, r => (r.saved ? recKcal(toRecord(r)) || null : null)));
    const ea = only(daily(rows, from, today, r => (r.saved ? eatCount(toRecord(r)) || null : null)));
    return { w, wma: movingAvg(w.values), sl, fa, kc, ea };
  }, [rows, from, today]);
  const lab = d => slash(d), ax = d => md(d);
  const painDays = rows.filter(r => r.record_date >= from && (toRecord(r).pain || []).length).slice(-20).reverse();
  const throwDays = rows.filter(r => r.record_date >= from && r.saved && ["no_throw", "catch_only", "no_knock"].includes(toRecord(r).throwingStatus)).length;
  const recDays = rows.filter(r => r.saved && r.record_date >= from).length;
  const span = Math.max(1, daysBetween(from, today) + 1);

  return (
    <>
      <div style={{ marginBottom: 10 }}>
        <Seg value={period} onChange={setPeriod} items={[[30, "1か月"], [90, "3か月"], [180, "半年"], ["all", "全部"]]} />
      </div>
      <div className="card">
        <div className="stats">
          <Stat label="記録した日" value={recDays} unit="日" digits={0} sub={`期間の${Math.round((recDays / span) * 100)}%`} />
          <Stat label="睡眠の平均" value={avg(S.sl.values)} unit="h" />
          <Stat label="摂取の平均" value={avg(S.kc.values)} unit="kcal" digits={0} />
        </div>
      </div>
      <div className="card">
        <h2>⚖️ 体重</h2>
        <Chart labels={S.w.days.map(lab)} axis={S.w.days.map(ax)} unit="kg"
          series={[{ key: "w", label: "体重", color: "#c0392b", values: S.w.values }, { key: "ma", label: "7回平均", color: "#18211b", dash: true, values: S.wma }]} />
        <Legend items={[["#c0392b", "体重"], ["#18211b", "直近7回の平均", true]]} />
      </div>
      <div className="card">
        <h2>😴 睡眠</h2>
        <Chart labels={S.sl.days.map(lab)} axis={S.sl.days.map(ax)} unit="時間" refLine={settings.sleepTarget} refLabel={`目標${settings.sleepTarget}h`} fill
          series={[{ key: "s", label: "", color: "#2e6fd8", values: S.sl.values }]} />
      </div>
      <div className="card">
        <h2>🍚 摂取カロリー</h2>
        <Chart labels={S.kc.days.map(lab)} axis={S.kc.days.map(ax)} unit="kcal" digits={0} refLine={target} refLabel={`目標${target}`} low={KCAL_RED} lowLabel={`${KCAL_RED.toLocaleString()}以下`} fill
          series={[{ key: "k", label: "", color: "#d4a20f", values: S.kc.values }]} />
      </div>
      <div className="card">
        <h2>🍙 食事の回数</h2>
        <Chart labels={S.ea.days.map(lab)} axis={S.ea.days.map(ax)} unit="回" digits={0} refLine={settings.eatTarget} refLabel={`目標${settings.eatTarget}回`}
          series={[{ key: "e", label: "", color: "#1e9e5a", values: S.ea.values }]} />
      </div>
      <div className="card">
        <h2>😐 体調（0＝絶好調・4＝限界・5＝発熱など）</h2>
        <Chart labels={S.fa.days.map(lab)} axis={S.fa.days.map(ax)} unit="" digits={0}
          series={[{ key: "f", label: "", color: "#e07b1f", values: S.fa.values }]} />
      </div>
      <div className="card">
        <h2>🩹 痛みの記録<span className="aside">投げる制限 {throwDays}日</span></h2>
        {painDays.length ? painDays.map(r => (
          <div key={r.record_date} className="small" style={{ display: "flex", gap: 8, padding: "5px 0", borderBottom: "1px solid var(--line)" }}>
            <b style={{ width: 70, flexShrink: 0 }}>{mdw(r.record_date)}</b>
            <span>{toRecord(r).pain.map(p => <span key={p.id} className="tag" style={{ background: PAIN_LEVELS[p.level]?.color + "22", color: PAIN_LEVELS[p.level]?.color, marginRight: 4 }}>{p.label}・{PAIN_LEVELS[p.level]?.label}</span>)}
              {toRecord(r).throwingStatus && <span className="tag" style={{ background: "#eee" }}>{THROW_MAP[toRecord(r).throwingStatus]?.short}</span>}</span>
          </div>
        )) : <div className="empty">この期間に痛みの記録はありません</div>}
      </div>
    </>
  );
}

// 食事の履歴（日ごとの中身）
export function MealHistory({ athlete, rows, settings }) {
  const target = kcalTarget(athlete, settings);
  const days = rows.filter(r => r.saved).slice(-21).reverse();
  if (!days.length) return <div className="empty">食事の記録がありません</div>;
  return days.map(r => {
    const rec = toRecord(r);
    const k = recKcal(rec);
    const parts = [["朝", rec.meals.morning], ...(rec.snacks || []).filter(s => s.slot === "s1").map(s => ["補①", s]), ["昼", rec.meals.lunch],
      ...(rec.snacks || []).filter(s => s.slot === "s2").map(s => ["補②", s]), ...(rec.snacks || []).filter(s => s.slot === "s3").map(s => ["補③", s]),
      ["夜", rec.meals.dinner], ...(rec.snacks || []).filter(s => !s.slot).map(s => ["補食", s])];
    return (
      <div key={r.record_date} className="card flat" style={{ padding: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <b>{mdw(r.record_date)}</b><span className="small muted">{eatCount(rec)}回</span>
          <span className="num" style={{ marginLeft: "auto", fontSize: 18, color: k >= target ? "#1e9e5a" : kcalColor(k) || "var(--ink)" }}>{k.toLocaleString()}</span><span className="tiny muted">/ {target}kcal</span>
        </div>
        {parts.filter(([, m]) => m && ((m.items || []).length || parseFloat(m.kcal) > 0)).map(([l, m], i) => (
          <div key={i} className="small" style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <b style={{ width: 34, flexShrink: 0, color: "var(--mute)" }}>{l}</b>
            <span style={{ flex: 1 }}>{(m.items || []).length ? m.items.map(it => it.name).join("、") : (m.note || m.menuText || "")}
              {!["朝", "昼", "夜"].includes(l) || !(m.items || []).length || m.items.some(it => isProtein(it.name)) ? "" : <span className="tag" style={{ background: "#fbeee0", color: "#b5651d", marginLeft: 4 }}>たんぱく質なし</span>}</span>
            <span className="num">{Math.round(parseFloat(m.kcal) || 0)}</span>
          </div>
        ))}
      </div>
    );
  });
}
