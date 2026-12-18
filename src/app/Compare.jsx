import { useMemo, useState } from "react";
import { todayKey, addDays, gradeOf, toRecord, recKcal, eatCount, pos, avg, slash, md, PHY_ITEMS, phyScore, VALD_ITEMS, valdScore, valdTh, ibObj, buildPidResolver, FX_LABEL } from "./model.js";
import { Seg, Chart, Legend } from "./ui.jsx";

const GC = { 1: "#2e6fd8", 2: "#e07b1f", 3: "#8e44ad", all: "#18211b" };
const G = [1, 2, 3];

function Table({ title, note, rows, groups }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      {note && <div className="tiny muted" style={{ margin: "-4px 0 8px" }}>{note}</div>}
      <div className="scroll-x">
        <table className="t">
          <thead><tr><th>項目</th>{groups.map(g => <th key={g.key} style={{ color: GC[g.key] }}>{g.label}<div className="tiny muted">{g.n}人</div></th>)}</tr></thead>
          <tbody>
            {rows.map(r => {
              const vals = groups.filter(g => g.key !== "all").map(g => r.get(g)).filter(v => v != null);
              const best = vals.length > 1 ? (r.better === "low" ? Math.min(...vals) : Math.max(...vals)) : null;
              return (
                <tr key={r.label}>
                  <td><b>{r.label}</b>{r.unit && <span className="tiny muted"> {r.unit}</span>}</td>
                  {groups.map(g => { const v = r.get(g); return <td key={g.key} className={"v" + (r.better && g.key !== "all" && v != null && v === best && new Set(vals).size > 1 ? " best" : "")} style={g.key === "all" ? { color: "var(--mute)" } : {}}>{v == null ? "--" : r.fmt ? r.fmt(v) : v.toFixed(r.d ?? 1)}</td>; })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 前回の測定回との比較（学年・全体の平均）
function ChangeTable({ title, note, items, groups, prevLabel, curLabel }) {
  const gs = groups.filter(g => g.n > 0 || g.pn > 0);
  return (
    <div className="card">
      <h2>{title}</h2>
      <div className="tiny muted" style={{ margin: "-4px 0 8px" }}>{prevLabel} → {curLabel}　{note}</div>
      <div className="scroll-x">
        <table className="t">
          <thead><tr><th>項目</th>{gs.map(g => <th key={g.key} style={{ color: GC[g.key] }}>{g.label}<div className="tiny muted">{g.pn}→{g.n}人</div></th>)}</tr></thead>
          <tbody>
            {items.map(r => (
              <tr key={r.label}>
                <td><b>{r.label}</b>{r.unit && <span className="tiny muted"> {r.unit}</span>}</td>
                {gs.map(g => {
                  const a = r.get(g, "prev"), b = r.get(g, "cur");
                  const dd = r.d ?? 1, fx = v => v.toFixed(dd);
                  const d0 = a != null && b != null ? b - a : null, d = d0 == null ? null : Number(d0.toFixed(dd));
                  const ok = d == null || d === 0 ? "" : (r.low ? d < 0 : d > 0) ? "up" : "dn";
                  return (
                    <td key={g.key} className="v" style={{ whiteSpace: "nowrap" }}>
                      {b == null ? "--" : fx(b)}
                      <div className={"tiny " + ok} style={{ fontWeight: 800 }}>{d == null ? (a == null ? "" : "前回 " + fx(a)) : (d === 0 ? "±0" : (ok === "up" ? "▲" : "▼") + (d > 0 ? "+" + fx(d) : "−" + fx(-d)))}</div>
                      {d != null && <div className="tiny muted">前回 {fx(a)}</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Compare({ roster, rows, phys }) {
  const [period, setPeriod] = useState(30);
  const [sec, setSec] = useState("cond");
  const today = todayKey();
  const resolve = useMemo(() => buildPidResolver(roster, phys), [roster, phys]);
  const members = k => (k === "all" ? roster.filter(a => G.includes(gradeOf(a))) : roster.filter(a => gradeOf(a) === k));
  const groups = [...G.map(g => ({ key: g, label: g + "年" })), { key: "all", label: "全体" }].map(g => ({ ...g, list: members(g.key) }));

  // コンディション：各選手の期間平均 → 学年の平均
  const from = addDays(today, -(period - 1));
  const per = useMemo(() => {
    const m = {};
    rows.forEach(r => {
      if (!r.saved || r.record_date < from || r.record_date > today) return;
      const rec = toRecord(r);
      const p = (m[r.athlete_id] = m[r.athlete_id] || { days: 0, w: [], s: [], f: [], k: [], e: [], sick: 0, pain: 0 });
      p.days++; p.w.push(pos(rec.weight)); p.s.push(pos(rec.sleep));
      if (rec.fatigue === 5) p.sick++; else p.f.push(rec.fatigue);
      p.k.push(recKcal(rec) || null); p.e.push(eatCount(rec) || null);
      if ((rec.pain || []).length) p.pain++;
    });
    return m;
  }, [rows, from, today]);
  // 身長：選手の登録（名簿）の身長。なければ最新のInBodyの身長
  const heightOf = a => { const h = Number(a.height); if (h > 100 && h < 230) return h; const ib = (phys.inbody || []).filter(r => r.pid === resolve(a)).sort((x, y) => (x.date < y.date ? 1 : -1))[0]; const v = ib && Number(ib.data?.[0]); return v > 100 && v < 230 ? v : null; };
  const ga = (g, fn) => avg(g.list.map(a => per[a.id]).filter(Boolean).map(fn));
  const condGroups = groups.map(g => ({ ...g, n: g.list.length }));
  const condRows = [
    { label: "記録率", unit: "%", d: 0, better: "high", get: g => (g.list.length ? (100 * g.list.reduce((t, a) => t + (per[a.id]?.days || 0), 0)) / (g.list.length * period) : null) },
    { label: "身長", unit: "cm", get: g => avg(g.list.map(heightOf).filter(Boolean)) },
    { label: "体重", unit: "kg", get: g => ga(g, p => avg(p.w)) },
    { label: "睡眠", unit: "時間", better: "high", get: g => ga(g, p => avg(p.s)) },
    { label: "体調", unit: "0〜4", better: "low", get: g => ga(g, p => avg(p.f)) },
    { label: "摂取カロリー", unit: "kcal", d: 0, better: "high", get: g => ga(g, p => avg(p.k)) },
    { label: "食事の回数", unit: "回", better: "high", get: g => ga(g, p => avg(p.e)) },
    { label: "痛みのある日", unit: "%", better: "low", get: g => ga(g, p => (100 * p.pain) / p.days) },
    { label: "発熱・咳の日", unit: "%", better: "low", get: g => ga(g, p => (100 * p.sick) / p.days) },
  ];
  const lastRec = rows.reduce((mx, r) => (r.saved && r.record_date > mx ? r.record_date : mx), "");
  const anyCond = Object.keys(per).length > 0;

  // InBody
  const ibByPid = useMemo(() => { const m = {}; phys.inbody.forEach(r => (m[r.pid] = m[r.pid] || []).push({ date: r.date, ...ibObj(r.data) })); Object.values(m).forEach(l => l.sort((a, b) => (a.date < b.date ? -1 : 1))); return m; }, [phys]);
  const ibLatest = a => { const l = ibByPid[resolve(a)]; return l ? l[l.length - 1] : null; };
  const ibGroups = groups.map(g => ({ ...g, n: g.list.filter(ibLatest).length }));
  const iga = (g, k) => avg(g.list.map(ibLatest).filter(Boolean).map(x => x[k]));
  const ibRows = [
    { label: "身長", unit: "cm", get: g => iga(g, "h") },
    { label: "体重", unit: "kg", get: g => iga(g, "w") },
    { label: "除脂肪量", unit: "kg", better: "high", get: g => iga(g, "ffm") },
    { label: "筋肉量", unit: "kg", better: "high", get: g => iga(g, "mm") },
    { label: "体脂肪率", unit: "%", better: "low", get: g => iga(g, "pbf") },
    { label: "FFMI", better: "high", d: 2, get: g => iga(g, "ffmi") },
  ];
  const ibDates = [...new Set(phys.inbody.map(r => r.date))].sort();
  const ibTrend = k => G.map(g => {
    const vals = ibDates.map(d => members(g).map(a => (ibByPid[resolve(a)] || []).find(x => x.date === d)?.[k]).filter(v => v != null));
    return { key: g, label: g + "年", color: GC[g], values: vals.map(avg), counts: vals.map(v => v.length) };
  });

  // 体力測定・VALD（最新の測定回）
  const latestSess = app => phys.recs.filter(r => r.app === app).reduce((m, r) => (r.sess > m ? r.sess : m), "");
  const sessP = latestSess("phy"), sessV = latestSess("vald");
  const recOf = (app, sess, a) => phys.recs.find(r => r.app === app && r.sess === sess && r.pid === resolve(a))?.data;
  const pGroups = groups.map(g => ({ ...g, n: g.list.filter(a => recOf("phy", sessP, a)).length }));
  const vGroups = groups.map(g => ({ ...g, n: g.list.filter(a => recOf("vald", sessV, a)).length }));
  const nv = x => { const v = parseFloat(x); return isFinite(v) ? v : null; };
  const phyRows = PHY_ITEMS.map(it => ({
    label: it.n, unit: it.u, d: it.d, better: it.low ? "low" : "high",
    fmt: it.fx ? v => v.toFixed(1) : null,
    get: g => avg(g.list.map(a => nv(recOf("phy", sessP, a)?.v?.[it.k]))),
  }));
  const phyScoreRows = PHY_ITEMS.map(it => ({ label: it.n, unit: "点", better: "high", get: g => avg(g.list.map(a => phyScore(it, nv(recOf("phy", sessP, a)?.v?.[it.k])))) }));
  const th = valdTh(phys);
  const vRows = VALD_ITEMS.map(it => ({ label: it.n, unit: it.u, d: it.d, better: "high", get: g => avg(g.list.map(a => nv(recOf("vald", sessV, a)?.[it.k]))) }));
  const vScoreRows = VALD_ITEMS.map(it => ({ label: it.n, unit: "点", better: "high", get: g => avg(g.list.map(a => valdScore(th[it.th], nv(recOf("vald", sessV, a)?.[it.k])))) }));

  // 前回の測定回との比較
  const sessesOf = app => [...new Set(phys.recs.filter(r => r.app === app).map(r => r.sess))].sort();
  const prevOf = (app, cur) => { const l = sessesOf(app).filter(s => s < cur); return l[l.length - 1] || ""; };
  const prevP = prevOf("phy", sessP), prevV = prevOf("vald", sessV);
  const cgroups = (app, cur, prev) => groups.map(g => ({ ...g, n: g.list.filter(a => recOf(app, cur, a)).length, pn: g.list.filter(a => recOf(app, prev, a)).length }));
  const pick = (app, cur, prev, k, val) => (g, w) => avg(g.list.map(a => val(recOf(app, w === "cur" ? cur : prev, a), k)));
  const phyChg = PHY_ITEMS.filter(it => !it.fx).map(it => ({ label: it.n, unit: it.u, d: it.d, low: it.low, get: pick("phy", sessP, prevP, it.k, (d, k) => nv(d?.v?.[k])) }));
  const phyChgS = [{ label: "合計点（打球速度を除く8種目）", unit: "点", d: 1, get: (g, w) => avg(g.list.map(a => { const d = recOf("phy", w === "cur" ? sessP : prevP, a); if (!d) return null; const s = PHY_ITEMS.filter(it => it.k !== "bs").map(it => phyScore(it, nv(d.v?.[it.k]))).filter(x => x != null); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; })) },
    ...PHY_ITEMS.map(it => ({ label: it.n, unit: "点", d: 1, get: pick("phy", sessP, prevP, it.k, (d, k) => phyScore(it, nv(d?.v?.[k]))) }))];
  const vChg = VALD_ITEMS.map(it => ({ label: it.n, unit: it.u, d: it.d, get: pick("vald", sessV, prevV, it.k, (d, k) => nv(d?.[k])) }));

  return (
    <div className="page">
      <div style={{ marginBottom: 10 }}><Seg value={sec} onChange={setSec} items={[["cond", "コンディション"], ["ib", "InBody"], ["phy", "体力測定"], ["vald", "VALD"]]} /></div>
      {sec === "cond" && <>
        <div style={{ marginBottom: 10 }}><Seg value={period} onChange={setPeriod} items={[[7, "7日"], [30, "30日"], [90, "90日"]]} /></div>
        {anyCond ? <Table title="🩺 コンディション（学年別）" note="各選手の期間平均を出してから学年で平均。記録率＝記録した日数÷（人数×日数）。緑＝3学年で一番良い値" rows={condRows} groups={condGroups} />
          : <div className="card"><div className="empty">この期間の記録はありません{lastRec ? `（最後の記録：${slash(lastRec)}）` : ""}</div></div>}
      </>}
      {sec === "ib" && <>
        <Table title="💪 InBody（各選手の最新値）" note="3年生は引退前の値の場合があります。緑＝3学年で一番良い値" rows={ibRows} groups={ibGroups} />
        {[["w", "平均体重", "kg"], ["ffm", "平均除脂肪量", "kg"], ["pbf", "平均体脂肪率", "%"], ["ffmi", "平均FFMI", ""]].map(([k, t, u]) => (
          <div className="card" key={k}><h2>📈 {t}の推移</h2>
            <Chart labels={ibDates.map(slash)} axis={ibDates.map(md)} unit={u} step={52} digits={k === "ffmi" ? 2 : 1} series={ibTrend(k)} />
            <Legend items={G.map(g => [GC[g], g + "年"])} />
          </div>
        ))}
      </>}
      {sec === "phy" && (sessP ? <>
        <Table title={`🏃 体力測定（${slash(sessP)}）・平均値`} note="20m走は小さいほど良い。開脚前屈は5段階（5＝胸）" rows={phyRows} groups={pGroups} />
        <Table title="🏃 体力測定・平均点（10点満点）" rows={phyScoreRows} groups={pGroups} />
        {prevP ? <>
          <ChangeTable title="📊 前回との比較・平均値" note="▲＝良くなった、▼＝悪くなった（20m走はタイムが縮むと▲）。その回に測った選手の平均。" prevLabel={slash(prevP)} curLabel={slash(sessP)} items={phyChg} groups={cgroups("phy", sessP, prevP)} />
          <ChangeTable title="📊 前回との比較・平均点" note="その回に測った種目の得点の平均（10点満点）。" prevLabel={slash(prevP)} curLabel={slash(sessP)} items={phyChgS} groups={cgroups("phy", sessP, prevP)} />
        </> : <div className="card"><div className="empty">前回の体力測定がないため、比較は2回目の測定から表示されます</div></div>}
      </> : <div className="card"><div className="empty">体力測定の記録がありません</div></div>)}
      {sec === "vald" && (sessV ? <>
        <Table title={`🦵 VALD（${slash(sessV)}）・平均値`} rows={vRows} groups={vGroups} />
        <Table title="🦵 VALD・平均点（10点満点）" rows={vScoreRows} groups={vGroups} />
        {prevV ? <ChangeTable title="📊 前回との比較・平均値" note="▲＝増えた、▼＝減った。" prevLabel={slash(prevV)} curLabel={slash(sessV)} items={vChg} groups={cgroups("vald", sessV, prevV)} />
          : <div className="card"><div className="empty">前回のVALD測定がないため、比較は2回目の測定から表示されます</div></div>}
      </> : <div className="card"><div className="empty">VALDの記録がありません</div></div>)}
    </div>
  );
}
