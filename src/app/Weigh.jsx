// ウェイトの日の体重：指導者・マネージャーが全員分をまとめて入力し、毎回の変化を見る
import { useEffect, useMemo, useRef, useState } from "react";
import { chatCall } from "./api.js";
import { Spinner, toast, Seg } from "./ui.jsx";
import { todayKey, mdw, md, gradeOf } from "./model.js";

const sgn = d => (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(d).toFixed(1);
const dcol = d => (d == null ? undefined : d > 0.05 ? "#1d7a3e" : d < -0.05 ? "#b3261e" : "var(--muted)");

function Spark({ pts }) {
  if (pts.length < 2) return null;
  const W = 84, H = 26, ys = pts.map(p => p.w), lo = Math.min(...ys), hi = Math.max(...ys), r = hi - lo || 1;
  const xy = pts.map((p, i) => [2 + (i * (W - 4)) / (pts.length - 1), H - 3 - ((p.w - lo) / r) * (H - 6)]);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: "block" }}>
      <polyline points={xy.map(p => p.join(",")).join(" ")} fill="none" stroke="var(--green, #1f5c3a)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xy.at(-1)[0]} cy={xy.at(-1)[1]} r="3" fill="var(--green, #1f5c3a)" />
    </svg>
  );
}

// tokens：使える順に並べたログインの鍵（だめなら次を試す）
export default function Weigh({ roster, tokens }) {
  const [view, setView] = useState("in");
  const [day, setDay] = useState(todayKey());
  const [g, setG] = useState("12");
  const [hist, setHist] = useState(null), [err, setErr] = useState("");
  const [inp, setInp] = useState({}), [busy, setBusy] = useState(false);
  const refs = useRef({});

  const call = async (action, p = {}) => {
    let last;
    for (const t of tokens.filter(Boolean)) {
      try { return await chatCall(action, { token: t, ...p }); } catch (e) { last = e; if (!e.relogin && e.status !== 403) throw e; }
    }
    throw last || new Error("もう一度ログインしてください");
  };
  const load = () => call("whist").then(r => { setHist(r.rows || []); setErr(""); }).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line

  // 選手ごとの記録（日付順）
  const byId = useMemo(() => {
    const m = {}; (hist || []).forEach(r => (m[r.athlete_id] = m[r.athlete_id] || []).push({ day: r.day, w: Number(r.weight) })); return m;
  }, [hist]);
  const days = useMemo(() => [...new Set((hist || []).map(r => r.day))].sort(), [hist]);

  // 日付を変えたら、その日の保存済みの値を入れ直す
  useEffect(() => {
    if (!hist) return;
    const o = {}; Object.entries(byId).forEach(([id, l]) => { const x = l.find(p => p.day === day); if (x) o[id] = String(x.w); });
    setInp(o);
  }, [day, hist]); // eslint-disable-line

  const list = useMemo(() => roster
    .filter(a => gradeOf(a) && (g === "all" || (g === "12" ? [1, 2].includes(gradeOf(a)) : gradeOf(a) === Number(g))))
    .sort((x, y) => gradeOf(x) - gradeOf(y) || x.name.localeCompare(y.name, "ja")), [roster, g]);

  const saved = id => byId[id]?.find(p => p.day === day)?.w;
  const prevOf = id => [...(byId[id] || [])].reverse().find(p => p.day < day);
  const changed = list.filter(a => { const v = (inp[a.id] ?? "").trim(), s = saved(a.id); return s == null ? v !== "" : v === "" || Number(v) !== s; });
  const bad = changed.filter(a => { const v = (inp[a.id] ?? "").trim(); return v !== "" && !(Number(v) >= 30 && Number(v) <= 200); });

  const save = async () => {
    if (bad.length) return toast(`${bad[0].name}の体重がおかしいです（30〜200kg）`);
    const dels = changed.filter(a => !(inp[a.id] ?? "").trim());
    if (dels.length && !confirm(`${dels.map(a => a.name).join("・")} の記録を消しますか？`)) return;
    setBusy(true);
    try {
      const r = await call("wsave", { day, entries: changed.map(a => ({ id: a.id, w: (inp[a.id] ?? "").trim() })) });
      toast(`${r.saved}人分を保存しました${r.removed ? `（${r.removed}人分を消去）` : ""}`);
      await load();
    } catch (e) { toast(e.message); }
    setBusy(false);
  };
  const next = id => { const i = list.findIndex(a => a.id === id); const n = list[i + 1]; n && refs.current[n.id]?.focus(); };

  if (err && !hist) return <div className="page"><div className="card small">{err}</div></div>;
  if (!hist) return <Spinner />;
  const doneN = list.filter(a => saved(a.id) != null).length;

  return (
    <div className="page">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        <Seg value={view} onChange={setView} items={[["in", "✏️ 入力"], ["tr", "📈 推移"]]} />
        <Seg value={g} onChange={setG} items={[["12", "1・2年"], ["1", "1年"], ["2", "2年"], ["3", "3年"], ["all", "全員"]]} />
      </div>

      {view === "in" ? <>
        <div className="card" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b style={{ fontSize: 17 }}>🏋️ {mdw(day)}{day === todayKey() ? "（今日）" : ""}</b>
          <input type="date" value={day} max={todayKey()} onChange={e => e.target.value && setDay(e.target.value > todayKey() ? todayKey() : e.target.value)} />
          {day !== todayKey() && <button className="chip" onClick={() => setDay(todayKey())}>今日へ</button>}
          <span className="small muted" style={{ marginLeft: "auto" }}>入力済み {doneN}/{list.length}人</span>
        </div>
        <div className="card" style={{ padding: "6px 10px" }}>
          <div className="wg-row wg-head tiny muted"><span>選手</span><span>前回</span><span>今回（kg）</span><span>変化</span></div>
          {list.map(a => {
            const v = (inp[a.id] ?? "").trim(), p = prevOf(a.id), n = Number(v);
            const d = v && p && n >= 30 ? n - p.w : null;
            const isCh = changed.includes(a);
            return (
              <div key={a.id} className="wg-row">
                <span className="wg-name"><span className="tiny muted">{gradeOf(a)}年</span> {a.name}</span>
                <span className="small muted num">{p ? <>{p.w.toFixed(1)}<span className="tiny"> {md(p.day)}</span></> : "—"}</span>
                <input ref={el => (refs.current[a.id] = el)} className="input num" inputMode="decimal" enterKeyHint="next" placeholder="--.-" value={inp[a.id] ?? ""}
                  onChange={e => setInp(o => ({ ...o, [a.id]: e.target.value.replace(/[^\d.]/g, "").slice(0, 5) }))}
                  onKeyDown={e => e.key === "Enter" && next(a.id)}
                  style={{ textAlign: "center", fontSize: 18, padding: "6px 4px", borderColor: isCh ? "var(--gold, #c9a227)" : undefined, background: isCh ? "#fffbea" : undefined }} />
                <span className="num" style={{ fontWeight: 800, color: d != null && Math.abs(d) >= 3 ? "#fff" : dcol(d), background: d != null && Math.abs(d) >= 3 ? "#b3261e" : undefined, borderRadius: 6, padding: "1px 4px", textAlign: "center" }}
                  title={d != null && Math.abs(d) >= 3 ? "前回から3kg以上。打ち間違いがないか確認" : undefined}>{d != null ? sgn(d) : ""}</span>
              </div>
            );
          })}
          <div className="tiny muted" style={{ margin: "8px 0 4px", lineHeight: 1.6 }}>Enterで次の人へ。消したいときは空にして保存。赤＝前回から3kg以上の差（打ち間違いに注意）</div>
        </div>
        <div style={{ position: "sticky", bottom: 86, zIndex: 5 }}>
          <button className="btn block" disabled={!changed.length || busy} onClick={save} style={{ boxShadow: "0 4px 14px rgba(0,0,0,.18)" }}>
            {busy ? "保存中…" : changed.length ? `💾 保存する（${changed.length}人）` : "変更はありません"}
          </button>
        </div>
      </> : <Trend list={list} byId={byId} days={days} />}
    </div>
  );
}

function Trend({ list, byId, days }) {
  const N = typeof innerWidth === "number" && innerWidth < 600 ? 4 : 8;
  const [end, setEnd] = useState(days.length);
  const cols = days.slice(Math.max(0, end - N), end);
  if (!days.length) return <div className="card small muted">まだ記録がありません。「✏️ 入力」から入れてください。</div>;
  const rows = list.map(a => {
    const l = byId[a.id] || [];
    return { a, l, first: l[0], last: l.at(-1) };
  });
  const withData = rows.filter(r => r.l.length >= 2);
  const avgCh = withData.length ? withData.reduce((s, r) => s + (r.last.w - r.first.w), 0) / withData.length : null;
  return <>
    <div className="card" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "baseline" }}>
      <span className="small">ウェイトの日 <b className="num">{days.length}</b>回（{md(days[0])}〜{md(days.at(-1))}）</span>
      {avgCh != null && <span className="small">はじめからの平均変化 <b className="num" style={{ color: dcol(avgCh) }}>{sgn(avgCh)}kg</b>（{withData.length}人）</span>}
    </div>
    <div className="card" style={{ overflowX: "auto", padding: 8 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
        <button className="btn sm ghost" disabled={end - N <= 0} onClick={() => setEnd(Math.max(N, end - N))}>‹ 前</button>
        <button className="btn sm ghost" disabled={end >= days.length} onClick={() => setEnd(Math.min(days.length, end + N))}>次 ›</button>
        <span className="tiny muted" style={{ marginLeft: "auto" }}>小さい数字＝前回との差</span>
      </div>
      <table className="wg-tbl">
        <thead><tr><th style={{ textAlign: "left" }}>選手</th>{cols.map(d => <th key={d}>{md(d)}</th>)}<th>はじめから</th><th></th></tr></thead>
        <tbody>{rows.map(({ a, l, first, last }) => (
          <tr key={a.id}>
            <td className="wg-name"><span className="tiny muted">{gradeOf(a)}年</span> {a.name}</td>
            {cols.map(d => {
              const i = l.findIndex(p => p.day === d), x = l[i], pv = i > 0 ? l[i - 1] : null;
              return <td key={d} className="num">{x ? <>{x.w.toFixed(1)}{pv && <div className="tiny" style={{ color: dcol(x.w - pv.w), fontWeight: 700 }}>{sgn(x.w - pv.w)}</div>}</> : <span className="muted">·</span>}</td>;
            })}
            <td className="num" style={{ fontWeight: 800, color: l.length >= 2 ? dcol(last.w - first.w) : undefined }}>{l.length >= 2 ? sgn(last.w - first.w) : ""}{l.length >= 2 && <div className="tiny muted" style={{ fontWeight: 400 }}>{md(first.day)}〜</div>}</td>
            <td><Spark pts={l.slice(-12)} /></td>
          </tr>))}
        </tbody>
      </table>
    </div>
  </>;
}
