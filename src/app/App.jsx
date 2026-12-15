import Countdown from "./Countdown.jsx";
import { CoachLock } from "./Chat.jsx";
import ManagerApp from "./ManagerApp.jsx";
import { useEffect, useMemo, useState, useCallback, lazy, Suspense } from "react";
import "./styles.css";
import "./theme-pro.css";
// 見た目の強化版（theme-pro.css）。元に戻すときはこの端末で kgf2_theme=classic
try { if (localStorage.getItem("kgf2_theme") !== "classic") document.documentElement.classList.add("pro"); } catch { document.documentElement.classList.add("pro"); }
import { fetchRoster, cachedRoster, fetchTeamSettings, flushQueue, pendingCount, saveAthlete, fetchFoodAlias, cachedAlias, fetchSubmitted, fetchDayRows } from "./api.js";
import { setLearned } from "./foodText.js";
setLearned(cachedAlias());
import { gradeOf, mergeSettings, GOALS, POSITIONS, genId, schoolYear, todayKey, addDays, mdw } from "./model.js";
import { Header, Seg, Sheet, ToastHost, toast, Spinner } from "./ui.jsx";
import PlayerApp from "./PlayerApp.jsx";
const CoachApp = lazy(() => import("./CoachApp.jsx").catch(() => { location.reload(); return new Promise(() => {}); })); // 更新直後で古いファイルが無いときは開き直す
// // 指導者画面は開いたときだけ読み込む（選手の起動を軽く）

// ---- かんたんなルーター（#/... ）。戻るボタンが効くようにハッシュで画面を持つ ----
function useRoute() {
  const get = () => (location.hash.replace(/^#/, "") || "/").split("/").filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => { const f = () => setR(get()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  return r;
}
// アプリ内でたどった画面の記録（ブラウザの履歴と同じ順）
const cur = () => location.hash.replace(/^#/, "") || "/";
const stack = [cur()];
let replacing = false;
window.addEventListener("hashchange", () => {
  const h = cur();
  if (replacing) { replacing = false; stack[stack.length - 1] = h; }
  else if (stack.length > 1 && stack[stack.length - 2] === h) stack.pop(); // 戻った
  else stack.push(h);
});
export const go = path => { if (cur() !== path) location.hash = path; };
// 履歴を増やさずに切り替える（タブ・日付など）
export const swap = path => { if (cur() !== path) { replacing = true; location.replace("#" + path); } };
// 「戻る」：一つ前の画面が親ならそこへ戻る。なければ親の画面へ
export const up = parent => {
  if (stack.length > 1 && stack[stack.length - 2] === parent) history.back();
  else swap(parent || "/");
};
// 「戻る」：一つ前の画面へ（アプリ内に前がなければ fallback へ）
export const back = fallback => { if (stack.length > 1) history.back(); else swap(fallback || "/"); };

// 画面の左端から右へスワイプで「戻る」（iPhoneのホーム画面アプリには戻るボタンがないため）
let sx = null, sy = 0;
window.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX < 28 ? t.clientX : null; sy = t.clientY; }, { passive: true });
window.addEventListener("touchend", e => {
  if (sx == null) return;
  const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy); sx = null;
  if (dx > 70 && dy < 60) { const b = [...document.querySelectorAll("[data-back]")].pop(); b?.click(); }
}, { passive: true });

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
  else if (a === "m") view = <ManagerApp route={route} roster={roster} />;
  else if (a === "c") view = <CoachLock><Suspense fallback={<div className="page"><Spinner /></div>}><CoachApp roster={roster} settings={settings} route={route} reload={reload} setSettings={setSettings} /></Suspense></CoachLock>;
  else view = <Top roster={roster} settings={settings} />;
  return <>{view}<ToastHost /></>;
}

function NotFound() {
  return (
    <div className="app">
      <Header title="選手が見つかりません" onBack={() => up("/p")} />
      <div className="page"><div className="card">名簿から外れた可能性があります。選手一覧から選び直してください。
        <div style={{ marginTop: 12 }}><button className="btn" onClick={() => { setMe(null); go("/p"); }}>選手一覧へ</button></div></div></div>
    </div>
  );
}

const MEAL_JA = { morning: "朝食", lunch: "昼食", dinner: "夕食" };
// まだの人の一覧（トップ画面）
function MissPanel({ title, okText, people, total, foot, onPick }) {
  if (!total) return null;
  return (
    <div className={"yday" + (people.length ? "" : " ok")}>
      <div className="yday-h">
        {people.length ? <>⚠️ {title}</> : <>✅ {okText}</>}
        <span className="yday-n">{total - people.length}/{total}人</span>
      </div>
      {people.length > 0 && <>
        <div className="yday-names">
          {people.map(p => (
            <button key={p.a.id} onClick={() => onPick(p.a)}>
              {p.a.name}{p.miss && p.miss.length < 5 ? <small>{p.miss.join("・")}</small> : null}
            </button>
          ))}
        </div>
        <div className="yday-foot">{foot}</div>
      </>}
    </div>
  );
}

function Top({ roster, settings }) {
  const today = todayKey(), yday = addDays(today, -1);
  const [ydayRows, setYdayRows] = useState(null);
  const [todayRows, setTodayRows] = useState(null);
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const [hour, setHour] = useState(nowMin);
  useEffect(() => {
    const f = () => { setHour(nowMin()); fetchDayRows(yday).then(setYdayRows); fetchDayRows(today).then(setTodayRows); };
    f();
    const vis = () => document.visibilityState === "visible" && f();
    document.addEventListener("visibilitychange", vis);
    const iv = setInterval(f, 5 * 60 * 1000);
    return () => { document.removeEventListener("visibilitychange", vis); clearInterval(iv); };
  }, [yday, today]);
  const targets = roster.filter(a => [1, 2].includes(gradeOf(a))).sort((x, y) => gradeOf(x) - gradeOf(y) || x.name.localeCompare(y.name, "ja"));
  // 今日：8時からは朝の分（体調・体重・睡眠・朝食）、21時からは1日分（＋昼食・夕食）
  const hm = (t, d) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? d); return m ? +m[1] * 60 + +m[2] : null; };
  const tDay = hm(settings?.remindDay, "21:00") ?? 21 * 60, tMorn = hm(settings?.remindMorning, "08:00") ?? 8 * 60;
  const mode = hour >= tDay ? "day" : hour >= tMorn ? "morning" : null;
  // 足りないもの：その日の記録が無い／体重・睡眠・食事（朝だけ or 朝昼夕）が空
  const missOf = (rows, full) => rows ? targets.map(a => {
    const r = rows.find(x => x.id === a.id);
    if (!r) return { a, miss: ["未記録"] };
    const miss = [];
    if (!r.w) miss.push("体重");
    if (!r.s) miss.push("睡眠");
    (full ? ["morning", "lunch", "dinner"] : ["morning"]).forEach(k => { if (!r.m.includes(k)) miss.push(MEAL_JA[k]); });
    return miss.length ? { a, miss } : null;
  }).filter(Boolean) : null;
  const todayMiss = mode ? missOf(todayRows, mode === "day") : null;
  const ydayMiss = missOf(ydayRows, true); // 昨日は1日分（体重・睡眠・朝昼夕）がそろっているか
  const open = d => a => { setMe(a.id); go(`/p/${a.id}/rec${d === today ? "" : "/" + d}`); };
  return (
    <div className="top">
      <div style={{ maxWidth: 520, margin: "0 auto", width: "100%" }}>
        <img src="/logo.png" alt="KANTO" style={{ width: 170, height: "auto", display: "block", margin: "0 0 10px", filter: "drop-shadow(0 6px 16px rgba(0,0,0,.6))" }} />
        <div className="brand">KANTO GAKUEN BASEBALL</div>
        <h1 className="slogan" aria-label="速姿砕心">{[..."「速姿砕心」"].map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}</h1>
        <Countdown dark />
        {mode !== "day" && ydayMiss && ydayMiss.length > 0 && (
          <MissPanel total={targets.length} people={ydayMiss} onPick={open(yday)}
            title={`${mdw(yday)}（昨日）の記録がそろっていない人`} okText="" foot="名前を押すと昨日の記録が開きます。足りない体重・睡眠・食事をあとから入れられます" />
        )}
        {todayMiss && (
          <MissPanel total={targets.length} people={todayMiss} onPick={open(today)}
            title={mode === "day" ? "今日の記録がそろっていない人" : "今朝の記録がまだの人"}
            okText={mode === "day" ? "今日は全員そろいました" : "今朝は全員記録できました"}
            foot={mode === "day" ? "名前を押すと今日の記録が開きます。足りない食事・体重・睡眠を入れよう" : "朝のうちに 体調・体重・睡眠・朝食 を入れよう。名前を押すと今日の記録が開きます"} />
        )}
        {mode === "day" && ydayMiss && ydayMiss.length > 0 && (
          <MissPanel total={targets.length} people={ydayMiss} onPick={open(yday)}
            title={`${mdw(yday)}（昨日）の記録がそろっていない人`} okText="" foot="名前を押すと昨日の記録が開きます。足りない体重・睡眠・食事をあとから入れられます" />
        )}
        <button className="choice" onClick={() => go("/p")}>
          <b>⚾ 選手</b><span>自分の名前を選んで、今日の記録をつける</span>
        </button>
        <button className="choice" onClick={() => go("/m")}>
          <b>📋 マネージャー・学生コーチ</b><span>連絡・ミーティングを見る</span>
        </button>
        <button className="choice" onClick={() => go("/c")}>
          <b>👔 指導者</b><span>提出状況・要注意の選手・学年比較・フィジカル</span>
        </button>
        <a href="https://hato-ux.github.io/mental/" target="_blank" rel="noopener noreferrer" className="choice" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 12 }}>
          <b>🔮 メンタルトレーニング</b><span>MIND FIELD — 自分のメンタルタイプを診断する</span>
        </a>
        <a href="https://baseball-coarch.vercel.app/" target="_blank" rel="noopener noreferrer" className="choice" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 12 }}>
          <b>📖 コーチプロ</b><span>BASEBALL COACH PRO — 指導マニュアル・解剖学・筋肉図鑑</span>
        </a>
        <a href="https://hato-ux.github.io/kgf-physical/" target="_blank" rel="noopener noreferrer" className="choice" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 12 }}>
          <b>💪 フィジカル診断</b><span>体力測定・VALD・体組成の記録と課題診断</span>
        </a>
        <a href="https://hato-ux.github.io/kgf-stretch/" target="_blank" rel="noopener noreferrer" className="choice" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 12 }}>
          <b>🧘 4Dストレッチ</b><span>マシン利用スケジュール・月額精算</span>
        </a>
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
      <Header sub="選手" title="自分の名前を選ぶ" onBack={() => up("/")}>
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
