import Countdown from "./Countdown.jsx";
import { useEffect, useMemo, useState, useCallback } from "react";
import "./styles.css";
import { fetchRoster, cachedRoster, fetchTeamSettings, flushQueue, pendingCount, saveAthlete, fetchFoodAlias, cachedAlias, fetchSubmitted } from "./api.js";
import { setLearned } from "./foodText.js";
setLearned(cachedAlias());
import { gradeOf, mergeSettings, GOALS, POSITIONS, genId, schoolYear, todayKey, addDays, mdw } from "./model.js";
import { Header, Seg, Sheet, ToastHost, toast, Spinner } from "./ui.jsx";
import PlayerApp from "./PlayerApp.jsx";
import CoachApp from "./CoachApp.jsx";

// ---- かんたんなルーター（#/... ）。戻るボタンが効くようにハッシュで画面を持つ ----
function useRoute() {
  const get = () => (location.hash.replace(/^#/, "") || "/").split("/").filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => { const f = () => setR(get()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  return r;
}
export const go = path => { if (location.hash !== "#" + path) location.hash = path; };
export const back = fallback => { if (history.length > 1) history.back(); else go(fallback || "/"); };

const ME_KEY = "kgf2_me";
export const getMe = () => { try { return localStorage.getItem(ME_KEY); } catch { return null; } };
export const setMe = id => { try { id ? localStorage.setItem(ME_KEY, id) : localStorage.removeItem(ME_KEY); } catch {} };

export default function App() {
  const route = useRoute();
  const [roster, setRoster] = useState(cachedRoster);
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState(() => mergeSettings(null));

  const reload = useCallback(async () => {
    const [r, s, al] = await Promise.all([fetchRoster(), fetchTeamSettings(), fetchFoodAlias()]);
    setLearned(al);
    setRoster(r); setSettings(mergeSettings(s)); setLoaded(true);
  }, []);
  useEffect(() => {
    reload();
    flushQueue().then(n => n && toast(`未送信だった記録 ${n}件を送りました`));
    const on = () => flushQueue().then(n => n && toast(`未送信だった記録 ${n}件を送りました`));
    const vis = () => { if (document.visibilityState === "visible") on(); };
    window.addEventListener("online", on);
    document.addEventListener("visibilitychange", vis);
    const iv = setInterval(() => { if (pendingCount()) on(); }, 60000);
    return () => { window.removeEventListener("online", on); document.removeEventListener("visibilitychange", vis); clearInterval(iv); };
  }, [reload]);

  const [a, b] = route;
  let view;
  if (a === "p" && b) {
    const athlete = roster.find(x => x.id === b);
    view = athlete ? <PlayerApp athlete={athlete} settings={settings} route={route} onRosterChange={reload} />
      : loaded ? <NotFound /> : <Spinner />;
  } else if (a === "p") view = <PlayerSelect roster={roster} loaded={loaded} onAdded={reload} />;
  else if (a === "c") view = <CoachApp roster={roster} settings={settings} route={route} reload={reload} setSettings={setSettings} />;
  else view = <Top roster={roster} />;
  return <>{view}<ToastHost /></>;
}

function NotFound() {
  return (
    <div className="app">
      <Header title="選手が見つかりません" onBack={() => go("/p")} />
      <div className="page"><div className="card">名簿から外れた可能性があります。選手一覧から選び直してください。
        <div style={{ marginTop: 12 }}><button className="btn" onClick={() => { setMe(null); go("/p"); }}>選手一覧へ</button></div></div></div>
    </div>
  );
}

function Top({ roster }) {
  // 昨日の記録がまだの選手（1・2年）
  const yday = addDays(todayKey(), -1);
  const [subIds, setSubIds] = useState(null);
  useEffect(() => {
    const f = () => fetchSubmitted(yday).then(setSubIds);
    f();
    const vis = () => document.visibilityState === "visible" && f();
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [yday]);
  const targets = roster.filter(a => [1, 2].includes(gradeOf(a)));
  const notYet = subIds ? targets.filter(a => !subIds.includes(a.id)).sort((x, y) => gradeOf(x) - gradeOf(y) || x.name.localeCompare(y.name, "ja")) : null;
  return (
    <div className="top">
      <div style={{ maxWidth: 520, margin: "0 auto", width: "100%" }}>
        <img src="/logo.png" alt="KANTO" style={{ width: 170, height: "auto", display: "block", margin: "0 0 10px", filter: "drop-shadow(0 6px 16px rgba(0,0,0,.6))" }} />
        <div className="brand">KANTO GAKUEN BASEBALL</div>
        <h1>コンディション<br />管理</h1>
        <Countdown dark />
        {notYet && targets.length > 0 && (
          <div className={"yday" + (notYet.length ? "" : " ok")}>
            <div className="yday-h">
              {notYet.length ? <>⚠️ {mdw(yday)}（昨日）の記録がまだの人</> : <>✅ {mdw(yday)}（昨日）は全員記録できました</>}
              <span className="yday-n">{targets.length - notYet.length}/{targets.length}人</span>
            </div>
            {notYet.length > 0 && <>
              <div className="yday-names">
                {notYet.map(a => <button key={a.id} onClick={() => { setMe(a.id); go(`/p/${a.id}/rec/${yday}`); }}>{a.name}</button>)}
              </div>
              <div className="yday-foot">自分の名前を押すと、昨日の記録をそのまま入れられます</div>
            </>}
          </div>
        )}
        <button className="choice" onClick={() => go("/p")}>
          <b>⚾ 選手</b><span>自分の名前を選んで、今日の記録をつける</span>
        </button>
        <button className="choice" onClick={() => go("/c")}>
          <b>📋 指導者</b><span>提出状況・要注意の選手・学年比較・フィジカル</span>
        </button>
      </div>
    </div>
  );
}

const GKEY = "kgf2_ptab";
function PlayerSelect({ roster, loaded, onAdded }) {
  const [tab, setTab] = useState(() => { try { return JSON.parse(localStorage.getItem(GKEY)) ?? "all"; } catch { return "all"; } });
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const active = roster.filter(a => gradeOf(a) !== 3);
  const list = useMemo(() => {
    let l = tab === "all" ? roster : roster.filter(a => gradeOf(a) === tab);
    if (q.trim()) l = l.filter(a => a.name.replace(/\s/g, "").includes(q.replace(/\s/g, "")));
    return [...l].sort((x, y) => (gradeOf(x) || 9) - (gradeOf(y) || 9) || x.name.localeCompare(y.name, "ja"));
  }, [roster, tab, q]);
  const pick = a => { setMe(a.id); go(`/p/${a.id}`); };
  const setT = v => { setTab(v); try { localStorage.setItem(GKEY, JSON.stringify(v)); } catch {} };
  return (
    <div className="app">
      <Header sub="選手" title="自分の名前を選ぶ" onBack={() => go("/")}>
        <div style={{ marginTop: 12 }}>
          <Seg dark value={tab} onChange={setT} items={[["all", "全員", roster.length], ...[1, 2, 3].map(g => [g, g + "年", roster.filter(a => gradeOf(a) === g).length])]} />
        </div>
      </Header>
      <div className="page">
        <input className="input" placeholder="名前で探す" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 10 }} />
        {!loaded && !roster.length ? <Spinner /> : (
          <div className="list">
            {list.map(a => (
              <button key={a.id} className="row-item" onClick={() => pick(a)}>
                <span className="avatar">{a.name.slice(0, 1)}</span>
                <span><span className="name">{a.name}</span><br /><span className="meta">{gradeOf(a) ? gradeOf(a) + "年" : "学年未設定"}{a.position ? "・" + a.position : ""}</span></span>
                <span className="end muted">›</span>
              </button>
            ))}
            {!list.length && <div className="empty">該当する選手がいません</div>}
          </div>
        )}
        <div className="center" style={{ margin: "18px 0" }}>
          <button className="link" onClick={() => setAdding(true)}>名前がないときは新しく登録</button>
        </div>
        {active.length === 0 && loaded && <div className="empty">選手が登録されていません</div>}
      </div>
      {adding && <RegisterSheet roster={roster} onClose={() => setAdding(false)} onDone={async a => { await onAdded(); setAdding(false); pick(a); }} />}
    </div>
  );
}

export function RegisterSheet({ roster, onClose, onDone, initial }) {
  const [f, setF] = useState(() => initial ? { ...initial, grade: gradeOf(initial) || 1 } : { name: "", grade: 1, position: "投手", goal: "bulk", height: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const submit = async () => {
    const name = f.name.trim();
    if (!name) return setErr("名前を入れてください");
    if (roster.some(a => a.name.replace(/\s/g, "") === name.replace(/\s/g, "") && a.id !== initial?.id)) return setErr("同じ名前の選手がすでにいます");
    setBusy(true);
    const a = { ...(initial || {}), id: initial?.id || genId(), name, position: f.position, goal: f.goal, height: f.height, grade: f.grade, grade_base_year: schoolYear() };
    try { await saveAthlete(a); toast(initial ? "保存しました" : "登録しました"); onDone(a); }
    catch (e) { setErr("保存できませんでした。通信を確認してください。"); setBusy(false); }
  };
  return (
    <Sheet title={initial ? "選手の情報を編集" : "選手を登録"} onClose={onClose}>
      <div className="field"><label>名前（フルネーム）</label><input className="input" value={f.name} onChange={e => set("name", e.target.value)} placeholder="例：関東太郎" /></div>
      <div className="field"><label>学年（今年度）</label><Seg value={f.grade} onChange={v => set("grade", v)} items={[[1, "1年"], [2, "2年"], [3, "3年"]]} /></div>
      <div className="field"><label>ポジション</label><Seg value={f.position} onChange={v => set("position", v)} items={POSITIONS.map(p => [p, p])} /></div>
      <div className="field"><label>目標</label><Seg value={f.goal} onChange={v => set("goal", v)} items={Object.entries(GOALS).map(([k, g]) => [k, g.icon + " " + g.label])} /></div>
      <div className="field"><label>身長（cm・任意）</label><input className="input" inputMode="decimal" value={f.height} onChange={e => set("height", e.target.value)} /></div>
      {err && <div className="small" style={{ color: "var(--red)", fontWeight: 800, marginBottom: 10 }}>{err}</div>}
      <button className="btn block" disabled={busy} onClick={submit}>{busy ? "保存中…" : initial ? "保存する" : "登録する"}</button>
    </Sheet>
  );
}
