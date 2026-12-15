import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { fetchRecordsSince, fetchRecordsChanged, fetchPhysical, fetchAthleteRecords, saveTeamSettings, updateAthlete, deleteAthlete, fetchPushSubs, fetchPushLog, pushSendNow, chatToken } from "./api.js";
import { todayKey, addDays, mdw, md, slash, gradeOf, GOALS, toRecord, recKcal, eatCount, pos, alertsFor, LV_ORDER, LV_COLOR, FATIGUE, THROW_MAP, PAIN_LEVELS, avg, mergeSettings, DEFAULT_SETTINGS, kcalTarget, streak, weeklyWeightChange } from "./model.js";
import { Header, TabBar, Seg, Stat, Bar, Spinner, Sheet, toast, kcalColor } from "./ui.jsx";
import { go, back, swap, up, RegisterSheet } from "./App.jsx";
import { ConditionCharts, MealHistory } from "./Charts.jsx";
import PhysicalView from "./Physical.jsx";
import Compare from "./Compare.jsx";
import LifeScoreCard, { lifeEval, GC } from "./LifeScore.jsx";
import MealScore from "./MealScore.jsx";
import AdviceCard from "./AdviceCard.jsx";
import { bodyPlan } from "./advice.js";
import FoodWords from "./FoodWords.jsx";
import { ForecastCard, RiskCard, WeekCard, TeamRisk, TeamWeek, GainWarning } from "./Insights.jsx";
import DayEval from "./DayEval.jsx";
import Chat, { lockCoach, gateToken, getCoachId } from "./Chat.jsx";
import Meeting from "./Meeting.jsx";
import { useUnread } from "./badge.js";
import Weigh from "./Weigh.jsx";

const WINDOW = 120; // 指導者画面で読む日数

export default function CoachApp({ roster, settings, route, reload, setSettings }) {
  const sub = route[1] || "today";
  const [rows, setRows] = useState(null);
  const [phys, setPhys] = useState(null);
  const unread = useUnread({ coach: true });
  const [updated, setUpdated] = useState(null);
  // 最初と「更新」ボタン・10分ごとは全部、それ以外（1分ごと・画面に戻ったとき）は変わった分だけ取る
  const rowsRef = useRef(null), fullAt = useRef(0);
  const load = useCallback(async (full = true) => {
    const from = addDays(todayKey(), -WINDOW);
    const doFull = full || !rowsRef.current || Date.now() - fullAt.current > 10 * 60e3;
    const r = await (doFull ? fetchRecordsSince(from) : fetchRecordsChanged(from, rowsRef.current)).catch(() => null);
    if (r) { if (doFull) fullAt.current = Date.now(); if (r !== rowsRef.current) { rowsRef.current = r; setRows(r); } setUpdated(new Date()); }
  }, []);
  useEffect(() => {
    load(true);
    const t = setInterval(() => document.visibilityState === "visible" && load(false), 60000);
    const v = () => document.visibilityState === "visible" && load(false);
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [load]);
  useEffect(() => { if (!phys && (sub === "cmp" || sub === "a" || sub === "list")) fetchPhysical().then(setPhys); }, [sub, phys]);
  const byAthlete = useMemo(() => {
    const m = {}; (rows || []).forEach(r => (m[r.athlete_id] = m[r.athlete_id] || []).push(r)); return m;
  }, [rows]);

  if (sub === "a") {
    const a = roster.find(x => x.id === route[2]);
    if (!a) return <div className="app"><Header title="選手が見つかりません" onBack={() => back("/c/list")} /></div>;
    return <AthleteDetail athlete={a} tab={route[3] || "eval"} settings={settings} phys={phys} roster={roster} reload={reload} />;
  }
  const tabs = [
    { id: "today", icon: "📋", label: "今日" },
    { id: "list", icon: "👥", label: "選手" },
    { id: "cmp", icon: "📊", label: "学年比較" },
    { id: "meet", icon: "📝", label: "ミーティング" },
    { id: "chat", icon: "💬", label: "連絡", badge: unread.chat },
    { id: "food", icon: "🍙", label: "食事の言葉" },
    { id: "set", icon: "⚙️", label: "設定" },
  ];
  return (
    <>
      <div className="app wide">
        <Header sub="指導者" title={{ today: "今日のチーム", list: "選手一覧", cmp: "学年比較", food: "食事の言葉", chat: "部員連絡", meet: "ミーティング", set: "設定", weigh: "ウェイト体重" }[sub]} onBack={() => sub === "today" ? up("/") : (sub === "chat" || sub === "meet") && route[2] ? back("/c/" + sub) : swap("/c/today")}
          right={<span style={{ display: "flex", gap: 6, alignItems: "center" }}><a href="https://hato-ux.github.io/mental/" target="_blank" rel="noopener noreferrer" style={{display:"flex",flexDirection:"column",alignItems:"center",gap:1,padding:"5px 8px",background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.3)",borderRadius:9,textDecoration:"none",lineHeight:1}}><span style={{fontSize:"1.1rem"}}>🔮</span><span style={{fontSize:"0.46rem",color:"#fff",letterSpacing:"0.5px",fontWeight:600,whiteSpace:"nowrap"}}>メンタル</span></a><button className="btn sm gold" onClick={() => { load(); reload(); toast("最新にしました"); }}>🔄 更新</button><button className="btn sm ghost" style={{ color: "#fff", borderColor: "rgba(255,255,255,.5)" }} onClick={lockCoach}>🔒</button></span>} />
        {!rows ? <Spinner /> :
          sub === "today" ? <Today roster={roster} byAthlete={byAthlete} settings={settings} updated={updated} /> :
          sub === "list" ? <PlayerList roster={roster} byAthlete={byAthlete} settings={settings} phys={phys} /> :
          sub === "meet" ? <Meeting coach base="/c/meet" sub={route.slice(2)} /> :
          sub === "chat" ? <><Chat id="coach" coach base="/c/chat" roster={[...roster].filter(a => gradeOf(a)).sort((x, y) => gradeOf(x) - gradeOf(y) || x.name.localeCompare(y.name, "ja"))} initialRoom={route[2]} /></> :
          sub === "weigh" ? <Weigh roster={roster} tokens={[getCoachId() && chatToken(getCoachId()), gateToken()]} /> :
          sub === "food" ? <FoodWords roster={roster} /> :
          sub === "cmp" ? (phys ? <Compare roster={roster} rows={rows} phys={phys} settings={settings} /> : <Spinner />) :
          <Settings settings={settings} setSettings={setSettings} roster={roster} reload={reload} />}
      </div>
      <TabBar wide items={tabs} value={sub} onChange={t => swap("/c/" + t)} />
    </>
  );
}

// ---------- 今日 ----------
function Today({ roster, byAthlete, settings, updated }) {
  const [day, setDay] = useState(todayKey());
  const [subs, setSubs] = useState(new Set());
  useEffect(() => { fetchPushSubs().then(l => setSubs(new Set(l.map(x => x.athlete_id)))); }, []);
  const [g, setG] = useState("all");
  const active = roster.filter(a => [1, 2].includes(gradeOf(a)) || (gradeOf(a) === 3 && (byAthlete[a.id] || []).some(r => r.record_date >= addDays(todayKey(), -30))));
  const scope = g === "all" ? active : active.filter(a => gradeOf(a) === g);
  const info = scope.map(a => {
    const rs = byAthlete[a.id] || [];
    const row = rs.find(r => r.record_date === day);
    return { a, rec: row?.saved ? toRecord(row) : null, alerts: alertsFor(a, rs, day, settings) };
  });
  const done = info.filter(x => x.rec);
  // 何日続けて出していないか（その日を含む）
  const missDays = a => { const rs = byAthlete[a.id] || []; let n = 0; for (let d = day; n < 30; d = addDays(d, -1)) { if (rs.some(r => r.record_date === d && r.saved)) break; n++; } return n; };
  const notYet = info.filter(x => !x.rec).map(x => ({ ...x, miss: missDays(x.a) })).sort((p, q) => q.miss - p.miss);
  const noBell = notYet.filter(x => !subs.has(x.a.id));
  const copyNames = async () => {
    const t = `【${mdw(day)}の記録がまだの人】\n${notYet.map(x => x.a.name + (x.miss >= 3 ? `（${x.miss >= 30 ? "30日以上" : x.miss + "日"}出ていない）` : "")).join("\n")}\n体重・睡眠・食事を記録しよう！`;
    try { await navigator.clipboard.writeText(t); toast("名前をコピーしました。LINEに貼り付けられます"); } catch { prompt("コピーしてください", t); }
  };
  // 選手ごとに1行（理由はまとめて表示）
  const alerts = info.map(x => ({ a: x.a, list: x.alerts.filter(al => al.lv !== "info" || al.code === "throw").sort((p, q) => LV_ORDER[p.lv] - LV_ORDER[q.lv]) }))
    .filter(x => x.list.length).map(x => ({ ...x, lv: x.list[0].lv }))
    .sort((p, q) => LV_ORDER[p.lv] - LV_ORDER[q.lv] || q.list.length - p.list.length);
  const reds = alerts.filter(x => x.lv === "red").length;
  const byGrade = [1, 2, 3].map(gr => { const l = active.filter(a => gradeOf(a) === gr); return { gr, n: l.length, d: l.filter(a => (byAthlete[a.id] || []).some(r => r.record_date === day && r.saved)).length }; }).filter(x => x.n);
  const fat = avg(done.map(x => (x.rec.fatigue <= 4 ? x.rec.fatigue : null)));
  const sl = avg(done.map(x => pos(x.rec.sleep)));
  const kc = avg(done.map(x => recKcal(x.rec) || null));
  return (
    <div className="page">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <button className="btn sm ghost" onClick={() => setDay(addDays(day, -1))} aria-label="前の日">‹</button>
        <label className="date-pick" title="日付を選ぶ">
          <b style={{ fontSize: 17 }}>📅 {mdw(day)}{day === todayKey() ? "（今日）" : ""}</b>
          <input type="date" value={day} max={todayKey()} min={addDays(todayKey(), -WINDOW + 1)} onChange={e => e.target.value && setDay(e.target.value > todayKey() ? todayKey() : e.target.value)} />
        </label>
        <button className="btn sm ghost" onClick={() => setDay(addDays(day, 1))} disabled={day >= todayKey()} aria-label="次の日">›</button>
        {day !== todayKey() && <button className="chip" onClick={() => setDay(todayKey())}>今日へ</button>}
        {updated && <span className="tiny muted" style={{ marginLeft: "auto" }}>{updated.getHours()}:{String(updated.getMinutes()).padStart(2, "0")} 更新</span>}
      </div>
      <div style={{ marginBottom: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><Seg value={g} onChange={setG} items={[["all", "全員"], [1, "1年"], [2, "2年"], [3, "3年"]]} />
        <button className="btn sm" style={{ marginLeft: "auto" }} onClick={() => go("/c/weigh")}>🏋️ ウェイトの日の体重</button></div>

      <div className="grid2 lg">
        <div className="card">
          <h2>📝 提出状況<span className="aside">{done.length}/{scope.length}人</span></h2>
          {byGrade.map(x => (
            <div key={x.gr} style={{ marginBottom: 8 }}>
              <div className="small" style={{ display: "flex", fontWeight: 800 }}><span>{x.gr}年</span><span style={{ marginLeft: "auto" }} className="num">{x.d}/{x.n}</span></div>
              <Bar ratio={x.d / x.n} />
            </div>
          ))}
          {notYet.length > 0 && <>
            <div className="lab" style={{ marginTop: 10, display: "flex", alignItems: "center" }}>まだの選手（{notYet.length}人）
              <button className="btn sm ghost" style={{ marginLeft: "auto", minHeight: 30 }} onClick={copyNames}>📋 名前をコピー</button></div>
            <div className="chips">{notYet.map(x => (
              <button key={x.a.id} className="chip" onClick={() => go(`/c/a/${x.a.id}`)}
                style={x.miss >= 3 ? { background: "#fdecea", borderColor: "#e5a59a", color: "#a1281b" } : null}>
                {x.a.name}{x.miss >= 3 ? `（${x.miss >= 30 ? "30日〜" : x.miss + "日"}）` : ""}{subs.has(x.a.id) ? " 🔔" : " 🔕"}
              </button>))}</div>
            <div className="tiny muted" style={{ marginTop: 6 }}>赤＝3日以上続けて出していない　🔔＝通知オン　🔕＝通知オフ{noBell.length ? `（${noBell.length}人は通知が届きません。選手のホームの「通知をオンにする」を押すよう声かけを）` : ""}</div>
            {day === todayKey() && <NotifyNow notYet={notYet.filter(x => [1, 2].includes(gradeOf(x.a)))} subs={subs} settings={settings} />}
          </>}
        </div>
        {day === todayKey() && <TeamRisk roster={scope} byAthlete={byAthlete} settings={settings} go={go} />}
        {day === todayKey() && <TeamWeek roster={scope.filter(a => [1, 2].includes(gradeOf(a)))} byAthlete={byAthlete} settings={settings} go={go} />}
        <div className="card">
          <h2>🩺 提出した選手の平均</h2>
          <div className="stats">
            <Stat label="体調" value={fat} digits={1} sub="0＝絶好調〜4＝限界" />
            <Stat label="睡眠" value={sl} unit="h" sub={sl == null ? "" : sl >= settings.sleepTarget ? "目標以上" : `目標${settings.sleepTarget}h`} subClass={sl >= settings.sleepTarget ? "up" : "dn"} />
            <Stat label="摂取" value={kc} unit="kcal" digits={0} />
          </div>
          <div className="small muted" style={{ marginTop: 10, fontWeight: 700 }}>
            発熱・咳 {done.filter(x => x.rec.fatigue === 5).length}人 ／ 痛みあり {done.filter(x => (x.rec.pain || []).length).length}人 ／ 投球制限 {done.filter(x => ["no_throw", "catch_only", "no_knock", "game_limit"].includes(x.rec.throwingStatus)).length}人
          </div>
        </div>
      </div>

      <div className="card">
        <h2>⚠️ 要注意{reds > 0 && <span className="tag" style={{ background: LV_COLOR.red, color: "#fff" }}>すぐ確認 {reds}</span>}<span className="aside">{alerts.length}人</span></h2>
        {alerts.length ? (
          <div className="list">
            {alerts.map((al, i) => (
              <button key={i} className="alert" style={{ borderLeftColor: LV_COLOR[al.lv] }} onClick={() => go(`/c/a/${al.a.id}`)}>
                <span style={{ flex: 1 }}><span className="who">{al.a.name}</span> <span className="tiny muted">{gradeOf(al.a)}年</span><br />
                  {al.list.map((x, j) => <span key={j} className="why" style={{ color: LV_COLOR[x.lv], marginRight: 10, display: "inline-block" }}>● {x.text}</span>)}</span>
                <span className="muted">›</span>
              </button>
            ))}
          </div>
        ) : <div className="empty">要注意の選手はいません</div>}
        <details style={{ marginTop: 10 }}><summary className="small" style={{ fontWeight: 800, cursor: "pointer" }}>判定のしかた</summary><AlertRules /></details>
      </div>

      <ConditionBoard day={day} done={done} byAthlete={byAthlete} />

      {done.some(x => x.rec.memo) && (
        <div className="card">
          <h2>💬 選手のメモ</h2>
          {done.filter(x => x.rec.memo).map(x => (
            <div key={x.a.id} className="small" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}><b>{x.a.name}</b>：{x.rec.memo}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function NotifyNow({ notYet, subs, settings }) {
  const [busy, setBusy] = useState(false);
  const can = notYet.filter(x => subs.has(x.a.id)).length;
  const send = async () => {
    if (!confirm(`記録がまだの選手のうち、通知をオンにしている${can}人に通知を送ります。`)) return;
    setBusy(true);
    try { const r = await pushSendNow(); toast(`${r.sent}人に送りました${r.failed ? `（${r.failed}件失敗）` : ""}`); }
    catch { toast("送れませんでした"); }
    setBusy(false);
  };
  return (
    <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: "var(--soft)" }}>
      <div className="small" style={{ fontWeight: 800 }}>🔔 通知オンの選手：まだの{notYet.length}人中 {can}人</div>
      <div className="tiny muted">毎日 {(settings.reminders || []).join("・") || "（なし）"} に自動で送ります（設定で変更）</div>
      <button className="btn sm" style={{ marginTop: 8 }} disabled={busy || !can} onClick={send}>{busy ? "送信中…" : "今すぐ通知する"}</button>
    </div>
  );
}

export function AlertRules() {
  return (
    <ul className="small muted" style={{ paddingLeft: "1.2em", margin: "6px 0 0", lineHeight: 1.8 }}>
      <li><b style={{ color: LV_COLOR.red }}>赤</b>：発熱・咳／体調「限界」／「強い」以上の痛み</li>
      <li><b style={{ color: LV_COLOR.yellow }}>黄</b>：睡眠6時間未満／直近3日の睡眠平均6.5時間未満／3日続けて「疲れ気味」以上／同じ部位の痛みが3日以上／体重の7日平均が前の週より1.5%以上減</li>
      <li><b>灰</b>：ノースロー・キャッチボールまで／3日以上記録なし</li>
    </ul>
  );
}

// ---------- 選手一覧 ----------
function PlayerList({ roster, byAthlete, settings, phys }) {
  const [g, setG] = useState(() => { try { return JSON.parse(localStorage.getItem("kgf2_ctab")) ?? 1; } catch { return 1; } });
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("name");
  const today = todayKey();
  const setT = v => { setG(v); try { localStorage.setItem("kgf2_ctab", JSON.stringify(v)); } catch {} };
  const list = useMemo(() => {
    let l = g === "all" ? roster : g === "none" ? roster.filter(a => !gradeOf(a)) : roster.filter(a => gradeOf(a) === g);
    if (q.trim()) l = l.filter(a => a.name.includes(q.trim()));
    const data = l.map(a => {
      const rs = byAthlete[a.id] || [];
      const t = rs.find(r => r.record_date === today && r.saved);
      return { a, rs, t: t ? toRecord(t) : null, al: alertsFor(a, rs, today, settings), st: streak(rs, today), w: weeklyWeightChange(rs, today), E: phys ? lifeEval(a, rs, phys, settings, today) : null };
    });
    const sev = d => Math.min(9, ...d.al.map(x => LV_ORDER[x.lv]));
    data.sort((x, y) => sort === "alert" ? sev(x) - sev(y) : sort === "streak" ? y.st - x.st : sort === "life" ? (x.E?.total ?? 999) - (y.E?.total ?? 999) : x.a.name.localeCompare(y.a.name, "ja"));
    return data;
  }, [roster, byAthlete, g, q, sort, today, settings, phys]);
  const count = gr => roster.filter(a => gradeOf(a) === gr).length;
  return (
    <div className="page">
      <div style={{ marginBottom: 8 }}><Seg value={g} onChange={setT} items={[[1, "1年", count(1)], [2, "2年", count(2)], [3, "3年", count(3)], ["all", "全員", roster.length]]} /></div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <input className="input" placeholder="名前で探す" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input" style={{ width: 130 }} value={sort} onChange={e => setSort(e.target.value)} aria-label="並び順">
          <option value="name">名前順</option><option value="alert">要注意順</option><option value="streak">継続日数順</option><option value="life">評価の低い順</option>
        </select>
      </div>
      <div className="list">
        {list.map(({ a, t, al, st, w, E }) => {
          const top = al.filter(x => x.lv !== "info")[0];
          return (
            <button key={a.id} className="row-item" onClick={() => go(`/c/a/${a.id}`)}>
              <span className="dot" style={{ background: t ? FATIGUE[t.fatigue]?.color : "#d8d4c8" }} />
              <span style={{ minWidth: 0 }}>
                <span className="name">{a.name}</span> <span className="meta">{a.position || ""} {GOALS[a.goal]?.icon || ""}</span><br />
                <span className="meta">{t ? <>{`${pos(t.weight) ?? "--"}kg・睡眠${pos(t.sleep) ?? "--"}h・${eatCount(t)}食・`}<span style={{ color: kcalColor(recKcal(t)), fontWeight: kcalColor(recKcal(t)) ? 800 : undefined }}>{recKcal(t).toLocaleString()}kcal</span></> : "今日は未提出"}{w.diff != null ? `・週${w.diff >= 0 ? "+" : ""}${w.diff.toFixed(1)}kg` : ""}</span>
              </span>
              <span className="end">
                {top && <span className="tag" style={{ background: LV_COLOR[top.lv] + "1f", color: LV_COLOR[top.lv] }}>{top.text}</span>}
                {t?.throwingStatus && t.throwingStatus !== "game_ok" && <span className="tag" style={{ background: "#eee" }}>{THROW_MAP[t.throwingStatus]?.short}</span>}
                {E && <span className="tag" style={{ background: GC[E.grade], color: "#fff" }}>{E.grade} {E.total}点</span>}
                <span className="tag" style={{ background: "var(--soft)" }}>🔥{st}</span>
              </span>
            </button>
          );
        })}
        {!list.length && <div className="empty">該当する選手がいません</div>}
      </div>
    </div>
  );
}

// ---------- 選手の詳細 ----------
function AthleteDetail({ athlete, tab, settings, phys, roster, reload }) {
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(false);
  useEffect(() => { fetchAthleteRecords(athlete.id).then(setRows); }, [athlete.id]);
  const today = todayKey();
  const g = gradeOf(athlete);
  const tabs = [["eval", "評価"], ["cond", "コンディション"], ["meal", "食事"], ["phys", "フィジカル"], ["note", "コメント"]];
  const al = rows ? alertsFor(athlete, rows, today, settings) : [];
  const t = rows?.find(r => r.record_date === today && r.saved);
  return (
    <div className="app wide">
      <Header sub={`${g ? g + "年" : "学年未設定"}${athlete.position ? "・" + athlete.position : ""}・${GOALS[athlete.goal]?.label || ""}`} title={athlete.name}
        onBack={() => back("/c/list")} right={<button className="btn sm gold" onClick={() => setEdit(true)}>編集</button>}>
        <div style={{ marginTop: 12 }}>
          <Seg dark value={tab} onChange={v => swap(`/c/a/${athlete.id}/${v}`)} items={tabs} />
        </div>
      </Header>
      {!rows ? <Spinner /> : (
        <div className="page">
          {tab === "eval" && (phys ? <>
            <GainWarning rows={rows} plan={bodyPlan(athlete, phys, settings, null)} settings={settings} />
            <RiskCard athlete={athlete} rows={rows} settings={settings} coach />
            <LifeScoreCard athlete={athlete} rows={rows} phys={phys} settings={settings} />
            <ForecastCard rows={rows} settings={settings} coach />
            <WeekCard athlete={athlete} rows={rows} settings={settings} coach />
            <DayEval athlete={athlete} rows={rows} phys={phys} settings={settings} />
          </> : <Spinner />)}
          {tab === "cond" && <>
            <div className="card">
              <h2>{mdw(today)}<span className="aside">🔥 {streak(rows, today)}日連続</span></h2>
              {t ? (() => { const r = toRecord(t); return (
                <div className="stats s4">
                  <Stat label="体重" value={pos(r.weight)} unit="kg" />
                  <Stat label="睡眠" value={pos(r.sleep)} unit="h" />
                  <Stat label="体調" value={FATIGUE[r.fatigue]?.label} />
                  <Stat label="摂取" value={recKcal(r)} unit="kcal" digits={0} sub={`${eatCount(r)}食`} />
                </div>); })() : <div className="small muted">今日は未提出</div>}
              {al.length > 0 && <div style={{ marginTop: 10 }}>{al.map((x, i) => <div key={i} className="small" style={{ fontWeight: 800, color: LV_COLOR[x.lv] }}>● {x.text}</div>)}</div>}
              {t && toRecord(t).memo && <div className="small" style={{ marginTop: 8 }}>💬 {toRecord(t).memo}</div>}
            </div>
            <ConditionCharts athlete={athlete} rows={rows} settings={settings} />
          </>}
          {tab === "meal" && <><div className="card"><h2>🍚 目標 {kcalTarget(athlete, settings).toLocaleString()}kcal・{settings.eatTarget}食</h2>
            <div className="small muted">直近3週間の食事。目標はチーム設定（{GOALS[athlete.goal]?.label}）です。</div></div>
            <MealHistory athlete={athlete} rows={rows} settings={settings} /></>}
          {tab === "phys" && (phys ? <PhysicalView athlete={athlete} phys={phys} /> : <Spinner />)}
          {tab === "note" && <CommentBox athlete={athlete} reload={reload} />}
        </div>
      )}
      {edit && <RegisterSheet roster={roster} initial={athlete} onClose={() => setEdit(false)} onDone={async () => { await reload(); setEdit(false); }} />}
    </div>
  );
}

function CommentBox({ athlete, reload }) {
  const [v, setV] = useState(athlete.coach_comment || "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await updateAthlete(athlete.id, { coach_comment: v }); await reload(); toast("コメントを保存しました"); }
    catch { toast("保存できませんでした"); }
    setBusy(false);
  };
  return (
    <div className="card">
      <h2>📋 選手へのコメント</h2>
      <div className="small muted" style={{ marginBottom: 8 }}>選手のホーム画面に表示されます。</div>
      <textarea className="input" style={{ minHeight: 140 }} value={v} onChange={e => setV(e.target.value)} placeholder="例：睡眠が足りていません。23時までに寝よう。" />
      <button className="btn block" style={{ marginTop: 10 }} disabled={busy || v === (athlete.coach_comment || "")} onClick={save}>{busy ? "保存中…" : "保存する"}</button>
    </div>
  );
}

// ---------- 設定 ----------
function Settings({ settings, setSettings, roster, reload }) {
  const [s, setS] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(null);
  useEffect(() => setS(settings), [settings]);
  const save = async () => {
    setBusy(true);
    try { await saveTeamSettings(s); setSettings(mergeSettings(s)); toast("設定を保存しました"); } catch { toast("保存できませんでした"); }
    setBusy(false);
  };
  const n = (v, f) => { const x = parseFloat(v); return isFinite(x) ? x : f; };
  const ungraded = roster.filter(a => !gradeOf(a));
  return (
    <div className="page">
      <div className="card">
        <h2>🎯 チームの目標</h2>
        {Object.entries(GOALS).map(([k, g]) => (
          <div key={k} className="field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <label style={{ margin: 0, width: 140 }}>{g.icon} {g.label}の摂取目標</label>
            <input className="input" inputMode="numeric" value={s.kcal[k]} onChange={e => setS({ ...s, kcal: { ...s.kcal, [k]: n(e.target.value, 0) } })} />
            <span className="small muted">kcal</span>
          </div>
        ))}
        <div className="field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ margin: 0, width: 140 }}>睡眠の目標</label>
          <input className="input" inputMode="decimal" value={s.sleepTarget} onChange={e => setS({ ...s, sleepTarget: n(e.target.value, 8) })} /><span className="small muted">時間</span>
        </div>
        <div className="field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ margin: 0, width: 140 }}>食事の回数の目標</label>
          <input className="input" inputMode="numeric" value={s.eatTarget} onChange={e => setS({ ...s, eatTarget: n(e.target.value, 6) })} /><span className="small muted">回</span>
        </div>
        <div className="field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ margin: 0, width: 140 }}>増量の目安（週）</label>
          <input className="input" inputMode="decimal" value={s.gainPerWeek.min} onChange={e => setS({ ...s, gainPerWeek: { ...s.gainPerWeek, min: n(e.target.value, 0.25) } })} />
          <span>〜</span>
          <input className="input" inputMode="decimal" value={s.gainPerWeek.max} onChange={e => setS({ ...s, gainPerWeek: { ...s.gainPerWeek, max: n(e.target.value, 0.5) } })} /><span className="small muted">kg</span>
        </div>
        <div className="field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ margin: 0, width: 140 }}>脂肪を落とす選手</label>
          <span className="small muted">体脂肪率</span>
          <input className="input" inputMode="decimal" value={s.cutFat ?? 14} onChange={e => setS({ ...s, cutFat: n(e.target.value, 14) })} /><span className="small muted">%以上は中身の改善（脂質25%以下）</span>
        </div>
        <div className="field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{ margin: 0, width: 140 }}>例外（通常にする）</label>
          <span className="small muted">身長−体重が</span>
          <input className="input" inputMode="numeric" value={s.cutSpare ?? 97} onChange={e => setS({ ...s, cutSpare: n(e.target.value, 97) })} /><span className="small muted">以上</span>
        </div>
        <div className="field">
          <label>未提出の選手に通知する時刻（日本時間）</label>
          <div className="chips">
            {(s.reminders || []).map((t, i) => (
              <span key={i} className="chip" style={{ gap: 6 }}>
                <input type="time" value={t} step="900" onChange={e => { const r = [...s.reminders]; r[i] = e.target.value; setS({ ...s, reminders: r }); }} style={{ border: 0, background: "none", fontWeight: 800 }} />
                <button className="x" style={{ border: 0, background: "none", color: "var(--mute)" }} onClick={() => setS({ ...s, reminders: s.reminders.filter((_, j) => j !== i) })} aria-label="消す">✕</button>
              </span>
            ))}
            {(s.reminders || []).length < 4 && <button className="chip add" onClick={() => setS({ ...s, reminders: [...(s.reminders || []), "21:00"] })}>＋ 時刻を追加</button>}
          </div>
          <div className="tiny muted" style={{ marginTop: 4 }}>15分単位。その時刻に、1・2年で記録がまだの選手（通知をオンにした人）に届きます。</div>
        </div>
        <div className="field" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <label style={{ margin: 0 }}>前の日の記録がまだの選手に、朝も通知</label>
          <input type="time" className="input" step="900" value={s.remindYesterday || ""} onChange={e => setS({ ...s, remindYesterday: e.target.value })} style={{ maxWidth: 140 }} />
          <button className="chip" onClick={() => setS({ ...s, remindYesterday: "" })}>送らない</button>
          <div className="tiny muted" style={{ width: "100%" }}>押すと前の日の記録画面が開き、そのまま入れられます。</div>
        </div>
        {[["remindMorning", "今朝の分（体重・睡眠・朝食）が足りない選手に通知", "08:00"], ["remindDay", "今日の分（体重・睡眠・朝昼夕食）が足りない選手に通知", "21:00"], ["weeklyReview", "日曜に「今週の振り返り」を1・2年全員に通知", "20:00"]].map(([k, lab]) => (
          <div key={k} className="field" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label style={{ margin: 0 }}>{lab}</label>
            <input type="time" className="input" step="900" value={s[k] || ""} onChange={e => setS({ ...s, [k]: e.target.value })} style={{ maxWidth: 140 }} />
            <button className="chip" onClick={() => setS({ ...s, [k]: "" })}>送らない</button>
          </div>
        ))}
        <div className="tiny muted" style={{ marginTop: -4, marginBottom: 10 }}>足りない項目（例：体重・朝食）を通知に書いて送ります。トップ画面にも同じ人が出ます。</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" disabled={busy} onClick={save}>{busy ? "保存中…" : "保存する"}</button>
          <button className="btn ghost" onClick={() => setS(mergeSettings(DEFAULT_SETTINGS))}>初期値に戻す</button>
        </div>
      </div>

      <PushStatus roster={roster} />

      <div className="card">
        <h2>⚠️ 要注意の判定</h2>
        <AlertRules />
      </div>

      <div className="card">
        <h2>👥 名簿</h2>
        <div className="small muted" style={{ marginBottom: 8 }}>学年・目標・ポジションの変更は、選手の画面の「編集」から。名簿から外しても体調の記録は残ります。</div>
        {ungraded.length > 0 && <div className="small" style={{ marginBottom: 8, fontWeight: 800 }}>学年が未設定：{ungraded.map(a => a.name).join("、")}</div>}
        <div className="list">
          {[...roster].sort((x, y) => (gradeOf(x) || 9) - (gradeOf(y) || 9) || x.name.localeCompare(y.name, "ja")).map(a => (
            <div key={a.id} className="row-item" style={{ padding: "8px 12px" }}>
              <span><span className="name" style={{ fontSize: 14 }}>{a.name}</span> <span className="meta">{gradeOf(a) ? gradeOf(a) + "年" : "学年なし"}・{GOALS[a.goal]?.label || ""}</span></span>
              <span className="end">
                <button className="btn sm ghost" onClick={() => go(`/c/a/${a.id}`)}>開く</button>
                <button className="btn sm ghost" style={{ color: "var(--red)", borderColor: "var(--red)" }} onClick={() => setDel(a)}>外す</button>
              </span>
            </div>
          ))}
        </div>
      </div>
      {del && (
        <Sheet title="名簿から外す" onClose={() => setDel(null)}>
          <p><b>{del.name}</b> を名簿から外します。体調の記録はデータベースに残り、あとで戻せます。</p>
          <button className="btn red block" onClick={async () => { try { await deleteAthlete(del.id); await reload(); toast("名簿から外しました"); } catch { toast("できませんでした"); } setDel(null); }}>外す</button>
        </Sheet>
      )}
    </div>
  );
}

function PushStatus({ roster }) {
  const [subs, setSubs] = useState(null);
  const [log, setLog] = useState([]);
  useEffect(() => { fetchPushSubs().then(setSubs); fetchPushLog().then(setLog); }, []);
  if (!subs) return null;
  const ids = new Set(subs.map(x => x.athlete_id));
  const active = roster.filter(a => [1, 2].includes(gradeOf(a)));
  const off = active.filter(a => !ids.has(a.id));
  return (
    <div className="card">
      <h2>🔔 通知<span className="aside">オン {active.length - off.length}/{active.length}人</span></h2>
      {off.length > 0 && <><div className="lab">まだ通知をオンにしていない選手</div>
        <div className="small" style={{ marginBottom: 8 }}>{off.map(a => a.name).join("、")}</div>
        <div className="tiny muted" style={{ marginBottom: 10 }}>選手が自分のホーム画面で「通知をオンにする」を押すと登録されます。iPhoneはホーム画面に追加してから。</div></>}
      <div className="lab">最近の送信</div>
      {log.length ? log.map((l, i) => <div key={i} className="small">{l.day.slice(5).replace("-", "/")} {l.slot.replace("manual-", "手動 ")}：まだ{l.targets}人 → {l.sent}人に送信{l.failed ? `（失敗${l.failed}）` : ""}</div>)
        : <div className="small muted">まだ送っていません</div>}
    </div>
  );
}


// 選手が入れたコンディション（その日）：疲労・痛み・体力・睡眠・体重・投球・メモ
function ConditionBoard({ day, done, byAthlete }) {
  const [f, setF] = useState("all");
  const prevW = a => { const rs = byAthlete[a.id] || []; for (let i = rs.length - 1; i >= 0; i--) { const r = rs[i]; if (r.record_date < day && r.saved && pos(r.weight)) return pos(r.weight); } return null; };
  const rows = done.map(x => {
    const r = x.rec, fat = FATIGUE[r.fatigue] || null, pain = r.pain || [], th = THROW_MAP[r.throwingStatus];
    const w = pos(r.weight), pw = prevW(x.a), st = Number(r.stamina);
    const painMax = pain.reduce((m, p) => Math.max(m, (p.level ?? 0) + 1), 0);
    const score = painMax * 10 + (r.fatigue ?? 2) * 3 + (st && st < 40 ? 4 : 0) + (pos(r.sleep) && pos(r.sleep) < 6 ? 3 : 0);
    return { ...x, fat, pain, th, w, dw: w && pw ? w - pw : null, st, score };
  }).sort((p, q) => q.score - p.score);
  const shown = f === "pain" ? rows.filter(x => x.pain.length) : f === "tired" ? rows.filter(x => (x.rec.fatigue ?? 0) >= 3 || (x.st && x.st < 40)) : rows;
  const nPain = rows.filter(x => x.pain.length).length, nTired = rows.filter(x => (x.rec.fatigue ?? 0) >= 3 || (x.st && x.st < 40)).length;
  return (
    <div className="card">
      <h2>🩺 選手のコンディション<span className="aside">{mdw(day)}・{rows.length}人</span></h2>
      {!rows.length ? <div className="empty">まだ記録した選手はいません</div> : <>
        <div className="chips" style={{ marginBottom: 10 }}>
          {[["all", `全員 ${rows.length}`], ["pain", `🩹 痛みあり ${nPain}`], ["tired", `😓 疲れ ${nTired}`]].map(([k, l]) => (
            <button key={k} className="chip" aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>
          ))}
        </div>
        <div className="cond-list">
          {shown.map(x => (
            <button key={x.a.id} className="cond" onClick={() => go(`/c/a/${x.a.id}`)}>
              <div className="cond-top">
                <b>{x.a.name}</b><span className="tiny muted">{gradeOf(x.a)}年{x.a.position ? "・" + x.a.position : ""}</span>
                {x.fat && <span className="cond-fat" style={{ background: x.fat.color }}>{x.fat.emoji} {x.fat.label}</span>}
              </div>
              <div className="cond-nums">
                <span><i>体力</i>{x.st >= 0 && !isNaN(x.st) ? <b style={{ color: x.st < 40 ? "var(--red)" : x.st < 60 ? "#d4a20f" : "var(--green)" }}>{x.st}%</b> : "－"}</span>
                <span><i>睡眠</i>{pos(x.rec.sleep) ? <b style={{ color: pos(x.rec.sleep) < 6 ? "var(--red)" : undefined }}>{pos(x.rec.sleep)}h</b> : "－"}</span>
                <span><i>体重</i>{x.w ? <b>{x.w}<small>kg</small></b> : "－"}{x.dw != null && Math.abs(x.dw) >= 0.1 && <em style={{ color: x.dw < -0.7 ? "var(--red)" : "var(--mute)" }}>{x.dw > 0 ? "+" : ""}{x.dw.toFixed(1)}</em>}</span>
                {x.th && <span><i>投球</i><b style={{ color: x.th.color, fontSize: 13 }}>{x.th.short}</b></span>}
              </div>
              {x.pain.length > 0 && <div className="cond-pain">{x.pain.map((p, i) => <span key={i} className="tag" style={{ background: (PAIN_LEVELS[p.level]?.color || "#999") + "22", color: PAIN_LEVELS[p.level]?.color }}>🩹 {p.label}・{PAIN_LEVELS[p.level]?.label}</span>)}</div>}
              {x.rec.memo && <div className="cond-memo">💬 {x.rec.memo}</div>}
            </button>
          ))}
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>痛み・疲れ・体力の少ない選手が上に来ます。押すとその選手の詳細が開きます。</div>
      </>}
    </div>
  );
}
