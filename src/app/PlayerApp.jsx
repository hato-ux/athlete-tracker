import Countdown from "./Countdown.jsx";
import { useEffect, useMemo, useState, useCallback } from "react";
import { toast, kcalColor } from "./ui.jsx";
import { fetchAthleteRecords, cachedAthleteRecords, fetchPhysical, cachedPhysical, pendingFor, onPending, flushQueue } from "./api.js";
import { todayKey, addDays, mdw, gradeOf, GOALS, toRecord, recKcal, eatCount, pos, streak, windowAvg, weeklyWeightChange, kcalTarget, FATIGUE, THROW_MAP, byDate, alertsFor, LV_COLOR } from "./model.js";
import { Header, TabBar, Stat, Bar, Spinner } from "./ui.jsx";
import { go, swap, up, back, setMe } from "./App.jsx";
import RecordForm from "./RecordForm.jsx";
import { ConditionCharts } from "./Charts.jsx";
import PhysicalView from "./Physical.jsx";
import NotifyCard from "./Notify.jsx";
import LifeScoreCard from "./LifeScore.jsx";
import MealScore from "./MealScore.jsx";
import AdviceCard from "./AdviceCard.jsx";
import { ForecastCard, RiskCard, WeekCard, GainWarning } from "./Insights.jsx";
import DayEval from "./DayEval.jsx";
import Chat from "./Chat.jsx";
import Meeting from "./Meeting.jsx";
import { useUnread } from "./badge.js";
import { bodyPlan } from "./advice.js";

export default function PlayerApp({ athlete, settings, route }) {
  const tab = route[2] || "home";
  const date = (route[2] === "rec" && route[3]) || todayKey();
  const [rows, setRows] = useState(() => cachedAthleteRecords(athlete.id)); // 前回の分をすぐ出す
  const [phys, setPhys] = useState(() => cachedPhysical());
  const load = useCallback(() => fetchAthleteRecords(athlete.id).then(setRows), [athlete.id]);
  useEffect(() => { setRows(cachedAthleteRecords(athlete.id)); load(); }, [load]);
  useEffect(() => { fetchPhysical().then(setPhys); }, []);
  useEffect(() => { const f = () => document.visibilityState === "visible" && load(); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, [load]);
  // まだ送れていない記録
  const [pend, setPend] = useState(() => pendingFor(athlete.id).length);
  useEffect(() => onPending(() => setPend(pendingFor(athlete.id).length)), [athlete.id]);
  const [sending, setSending] = useState(false);
  const sendNow = async () => {
    setSending(true);
    const n = await flushQueue();
    setSending(false);
    const left = pendingFor(athlete.id).length;
    setPend(left);
    toast(left ? "まだ送れませんでした。電波の良い所でもう一度押してください" : `${n}件送りました 👍`);
    if (!left) load();
  };

  const onSaved = row => {
    setRows(rs => [...(rs || []).filter(r => r.record_date !== row.record_date), row].sort((a, b) => (a.record_date < b.record_date ? -1 : 1)));
    up(`/p/${athlete.id}`);
  };
  const unread = useUnread({ id: athlete.id });
  const tabs = [
    { id: "home", icon: "🏠", label: "ホーム" },
    { id: "rec", icon: "✏️", label: "記録" },
    { id: "past", icon: "📅", label: "履歴" },
    { id: "data", icon: "📈", label: "データ" },
    { id: "phys", icon: "💪", label: "フィジカル" },
    { id: "meet", icon: "📝", label: "ミーティング", badge: unread.meet },
    { id: "chat", icon: "💬", label: "連絡", badge: unread.chat },
  ];
  const g = gradeOf(athlete);
  return (
    <>
      <div className="app">
        {pend > 0 && (
          <div className="pend-bar">
            <span>📶 まだ送れていない記録が <b>{pend}件</b> あります（端末には保存済み）</span>
            <button className="btn sm" disabled={sending} onClick={sendNow}>{sending ? "送信中…" : "今すぐ送る"}</button>
          </div>
        )}
        <Header sub={`${g ? g + "年" : ""}${athlete.position ? "・" + athlete.position : ""}　${GOALS[athlete.goal]?.icon || ""}${GOALS[athlete.goal]?.label || ""}`} title={athlete.name}
          onBack={() => { const home = `/p/${athlete.id}`; tab === "home" ? up("/") : tab === "rec" ? back(home) : (tab === "chat" || tab === "meet") && route[3] ? back(home + "/" + tab) : swap(home); }} right={<div style={{display:"flex",gap:6,alignItems:"center"}}><a href="https://hato-ux.github.io/mental/" target="_blank" rel="noopener noreferrer" style={{display:"flex",flexDirection:"column",alignItems:"center",gap:1,padding:"5px 8px",background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.3)",borderRadius:9,textDecoration:"none",lineHeight:1}}><span style={{fontSize:"1.1rem"}}>🔮</span><span style={{fontSize:"0.46rem",color:"#fff",letterSpacing:"0.5px",fontWeight:600,whiteSpace:"nowrap"}}>メンタル</span></a><button className="btn sm gold" onClick={() => { setMe(null); go("/p"); }}>選手を変える</button></div>} />
        {!rows ? <Spinner /> :
          tab === "rec" ? <RecordForm key={date} athlete={athlete} date={date} rows={rows} settings={settings} onSaved={onSaved} onDate={d => swap(`/p/${athlete.id}/rec/${d}`)} phys={phys} /> :
          tab === "past" ? <div className="page"><DayEval athlete={athlete} rows={rows} phys={phys} settings={settings} player onEdit={d => go(`/p/${athlete.id}/rec/${d}`)} /></div> :
          tab === "data" ? <div className="page"><ConditionCharts athlete={athlete} rows={rows} settings={settings} /></div> :
          tab === "meet" ? <Meeting key={athlete.id} id={athlete.id} base={`/p/${athlete.id}/meet`} sub={route.slice(3)} /> :
          tab === "chat" ? <Chat key={athlete.id} id={athlete.id} initialRoom={route[3]} base={`/p/${athlete.id}/chat`} /> :
          tab === "phys" ? <div className="page">{phys ? <PhysicalView athlete={athlete} phys={phys} /> : <Spinner />}</div> :
          <PlayerHome athlete={athlete} rows={rows} settings={settings} phys={phys} />}
      </div>
      {tab !== "rec" && <TabBar items={tabs} value={tab} onChange={t => swap(`/p/${athlete.id}${t === "home" ? "" : "/" + t}`)} />}
    </>
  );
}

function PlayerHome({ athlete, rows, settings, phys }) {
  const today = todayKey();
  const m = byDate(rows);
  const t = m[today]?.saved ? toRecord(m[today]) : null;
  const st = streak(rows, today);
  const w = weeklyWeightChange(rows, today);
  const plan = bodyPlan(athlete, phys, settings, pos(t?.weight) ?? (w.now != null ? Math.round(w.now * 10) / 10 : null));
  const target = plan.kcal || kcalTarget(athlete, settings);
  const from7 = addDays(today, -6);
  const sleep7 = windowAvg(rows, from7, today, r => pos(r.sleep));
  const kcal7 = windowAvg(rows.filter(r => r.saved), from7, today, r => recKcal(toRecord(r)) || null);
  const eat7 = windowAvg(rows.filter(r => r.saved), from7, today, r => eatCount(toRecord(r)) || null);
  const days7 = rows.filter(r => r.saved && r.record_date >= from7 && r.record_date <= today).length;
  const alerts = alertsFor(athlete, rows, today, settings).filter(a => a.lv !== "info");
  const goal = athlete.goal || "bulk";
  const gain = settings.gainPerWeek;
  const wJudge = w.diff == null ? null : goal === "bulk"
    ? (w.diff >= gain.min ? ["up", "順調"] : w.diff >= 0 ? ["", "もう少し"] : ["dn", "減っている"])
    : goal === "cut" ? (w.diff < 0 ? ["up", "順調"] : ["dn", "増えている"]) : (Math.abs(w.diff) <= 0.5 ? ["up", "維持"] : ["", "変動あり"]);
  // 4週間のカレンダー
  const start = addDays(today, -27);
  const cal = Array.from({ length: 28 }, (_, i) => addDays(start, i));
  return (
    <div className="page">
      <Countdown />
      <GainWarning rows={rows} plan={plan} settings={settings} />
      {t ? (
        <div className="card" style={{ borderLeft: "6px solid var(--green2)" }}>
          <h2>✅ 今日の記録は提出済み<span className="aside">{mdw(today)}</span></h2>
          <div className="stats s4">
            <Stat label="体重" value={pos(t.weight)} unit="kg" />
            <Stat label="睡眠" value={pos(t.sleep)} unit="h" />
            <Stat label="体調" value={(FATIGUE[t.fatigue]?.emoji || "") + (FATIGUE[t.fatigue]?.label || "")} />
            <Stat label="食事" value={eatCount(t)} unit="回" digits={0} />
          </div>
          <div style={{ marginTop: 10 }}>
            <div className="small" style={{ display: "flex", fontWeight: 800 }}><span>摂取カロリー</span><span className="num" style={{ marginLeft: "auto", fontSize: 16 }}><span style={{ color: kcalColor(recKcal(t)) }}>{recKcal(t).toLocaleString()}</span> / {target.toLocaleString()}kcal</span></div>
            <Bar ratio={recKcal(t) / target} gold />
          </div>
          <MealScore meals={t.meals} snacks={t.snacks} kcalTarget={target} bw={plan.bw} goal={athlete.goal || "bulk"} plan={plan} />
          <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => go(`/p/${athlete.id}/rec/${today}`)}>記録を直す・食事を足す</button>
        </div>
      ) : (
        <div className="card" style={{ background: "var(--green)", color: "#fff" }}>
          <div className="small" style={{ color: "rgba(255,255,255,.7)", fontWeight: 800 }}>{mdw(today)}</div>
          <div style={{ fontSize: 20, fontWeight: 900, margin: "2px 0 12px" }}>今日の記録はまだです</div>
          <button className="btn gold block" onClick={() => go(`/p/${athlete.id}/rec/${today}`)}>✏️ 今日の記録をつける（30秒）</button>
          {!m[addDays(today, -1)]?.saved && (
            <button className="link" style={{ color: "#fff", marginTop: 10, display: "block" }} onClick={() => go(`/p/${athlete.id}/rec/${addDays(today, -1)}`)}>昨日の分もつける</button>
          )}
        </div>
      )}

      <RiskCard athlete={athlete} rows={rows} settings={settings} />

      {t && <AdviceCard rec={t} meals={t.meals} snacks={t.snacks} plan={plan} settings={settings} avg7={kcal7} />}

      <WeekCard athlete={athlete} rows={rows} settings={settings} />

      <LifeScoreCard athlete={athlete} rows={rows} phys={phys} settings={settings} />

      <ForecastCard rows={rows} settings={settings} />

      <NotifyCard athlete={athlete} />

      {alerts.length > 0 && (
        <div className="card">
          <h2>⚠️ 気をつけること</h2>
          {alerts.map((a, i) => <div key={i} className="small" style={{ fontWeight: 800, color: LV_COLOR[a.lv], padding: "2px 0" }}>● {a.text}</div>)}
          <div className="tiny muted" style={{ marginTop: 6 }}>痛みや体調不良は、我慢せず指導者に伝えてください。</div>
        </div>
      )}

      {athlete.coach_comment && (
        <div className="card" style={{ borderLeft: "6px solid var(--gold)" }}>
          <h2>📋 指導者からのコメント</h2>
          <div style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>{athlete.coach_comment}</div>
        </div>
      )}

      <div className="card">
        <h2>🔥 続けた日数<span className="aside">直近4週間</span></h2>
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 10 }}>
          <span className="num" style={{ fontSize: 44, lineHeight: 1, fontWeight: 700 }}>{st}</span><b>日連続</b>
          <span className="small muted" style={{ marginLeft: "auto" }}>この7日で {days7}/7日</span>
        </div>
        <div className="cal">
          {cal.map(d => <div key={d} className={(m[d]?.saved ? "on" : "") + (d === today ? " today" : "")} title={d} />)}
        </div>
      </div>

      <div className="card">
        <h2>📊 この1週間<span className="aside">{mdw(from7)}〜</span></h2>
        <div className="stats s2">
          <Stat label="体重（7日平均）" value={w.now} unit="kg" sub={w.diff == null ? "前の週と比べるには記録が必要" : `前週比 ${w.diff >= 0 ? "+" : ""}${w.diff.toFixed(2)}kg ${wJudge ? "・" + wJudge[1] : ""}`} subClass={wJudge?.[0]} />
          <Stat label="睡眠（平均）" value={sleep7} unit="時間" sub={sleep7 == null ? "" : sleep7 >= settings.sleepTarget ? "目標達成" : `目標 ${settings.sleepTarget}時間`} subClass={sleep7 >= settings.sleepTarget ? "up" : "dn"} />
          <Stat label="摂取カロリー（平均）" value={kcal7} unit="kcal" digits={0} sub={kcal7 == null ? "" : `目標 ${target.toLocaleString()}kcal`} subClass={kcal7 >= target ? "up" : "dn"} />
          <Stat label="食事の回数（平均）" value={eat7} unit="回" sub={eat7 == null ? "" : `目標 ${settings.eatTarget}回`} subClass={eat7 >= settings.eatTarget ? "up" : "dn"} />
        </div>
        {goal === "bulk" && <div className="tiny muted" style={{ marginTop: 8 }}>増量の目安：体重が週 +{gain.min}〜{gain.max}kg。週+1kgを超えると脂肪がつきやすくなります。</div>}
      </div>
    </div>
  );
}
