import { useMemo, useState } from "react";
import { buildPidResolver, physicalFor, PHY_ITEMS, phyScore, VALD_ITEMS, valdScore, valdTh, phySet, FX_LABEL, slash, md, avg, gradeOf } from "./model.js";
import { Chart, Legend, Seg, Stat } from "./ui.jsx";
import { cachedRoster } from "./api.js";

const f = (v, d = 1) => (v == null ? "--" : v.toFixed(d));
const diffTxt = (a, b, d = 1, lowGood) => {
  if (a == null || b == null) return null;
  const x = a - b; if (Math.abs(x) < 1e-9) return ["±0", ""];
  const good = lowGood ? x < 0 : x > 0;
  return [(x > 0 ? "+" : "") + x.toFixed(d), good ? "up" : "dn"];
};

export default function PhysicalView({ athlete, phys }) {
  const [tab, setTab] = useState("inbody");
  const resolve = useMemo(() => buildPidResolver(cachedRoster(), phys), [phys]);
  const pid = resolve(athlete);
  const P = useMemo(() => physicalFor(pid, phys), [pid, phys]);
  if (!pid) return <div className="card"><div className="empty">フィジカルアプリの名簿と結びつけられませんでした。<br />フィジカルアプリでの名前の登録を確認してください。</div></div>;
  return (
    <>
      <div style={{ marginBottom: 10 }}>
        <Seg value={tab} onChange={setTab} items={[["inbody", "InBody", P.inbody.length], ["phy", "体力測定", P.phy.length], ["vald", "VALD", P.vald.length]]} />
      </div>
      {tab === "inbody" && <InBodyPanel P={P} set={phySet(phys)} />}
      {tab === "phy" && <PhyPanel P={P} pid={pid} phys={phys} athlete={athlete} />}
      {tab === "vald" && <ValdPanel P={P} pid={pid} phys={phys} athlete={athlete} />}
    </>
  );
}

function InBodyPanel({ P, set }) {
  const L = P.inbody;
  if (!L.length) return <div className="card"><div className="empty">InBodyの記録がありません</div></div>;
  const a = L[L.length - 1], b = L[L.length - 2];
  const lab = L.map(x => slash(x.date)), ax = L.map(x => md(x.date));
  const seg = [["右腕", a.ra, 4], ["左腕", a.la, 4], ["体幹", a.tr, null], ["右脚", a.rl, null], ["左脚", a.ll, null]];
  return (
    <>
      <div className="card">
        <h2>💪 最新のInBody<span className="aside">{slash(a.date)}{b ? `（前回 ${md(b.date)}）` : ""}</span></h2>
        <div className="stats">
          <Stat label="体重" value={a.w} unit="kg" sub={diffTxt(a.w, b?.w)?.[0]} subClass={diffTxt(a.w, b?.w)?.[1]} />
          <Stat label="除脂肪量" value={a.ffm} unit="kg" sub={diffTxt(a.ffm, b?.ffm)?.[0]} subClass={diffTxt(a.ffm, b?.ffm)?.[1]} />
          <Stat label="体脂肪率" value={a.pbf} unit="%" sub={diffTxt(a.pbf, b?.pbf, 1, true)?.[0]} subClass={diffTxt(a.pbf, b?.pbf, 1, true)?.[1]} />
          <Stat label="筋肉量" value={a.mm} unit="kg" sub={diffTxt(a.mm, b?.mm)?.[0]} subClass={diffTxt(a.mm, b?.mm)?.[1]} />
          <Stat label="FFMI" value={a.ffmi} digits={1} sub={a.ffmi == null ? "" : a.ffmi >= set.ffmi ? `基準${set.ffmi}以上 ✓` : `基準${set.ffmi}まで ${(set.ffmi - a.ffmi).toFixed(1)}`} subClass={a.ffmi >= set.ffmi ? "up" : "dn"} />
          <Stat label="身長" value={a.h} unit="cm" />
        </div>
        {a.ffmi != null && a.ffmi < set.ffmi && a.h && (
          <div className="small" style={{ marginTop: 10, fontWeight: 700 }}>FFMI {set.ffmi}にするには、除脂肪量を約 <b className="num" style={{ fontSize: 17 }}>{((set.ffmi - a.ffmi) * (a.h / 100) ** 2).toFixed(1)}kg</b> 増やす必要があります。</div>
        )}
        {a.pbf != null && a.pbf > set.fat && <div className="small" style={{ marginTop: 6, fontWeight: 700, color: "var(--red)" }}>体脂肪率がチーム基準（{set.fat}%以下）を超えています。</div>}
      </div>
      <div className="card">
        <h2>🦾 部位別の筋肉量</h2>
        <table className="t"><thead><tr><th>部位</th><th>今回</th><th>前回比</th></tr></thead><tbody>
          {seg.map(([n, v, std], i) => {
            const pv = b ? [b.ra, b.la, b.tr, b.rl, b.ll][i] : null; const d = diffTxt(v, pv, 2);
            return <tr key={n}><td>{n}{std ? <span className="tiny muted">（基準{std}kg）</span> : ""}</td><td className="v" style={std && v < std ? { color: "var(--red)" } : {}}>{f(v, 2)}</td><td className={d?.[1]}>{d?.[0] ?? "--"}</td></tr>;
          })}
        </tbody></table>
        {a.rl && a.ll && Math.abs(a.rl - a.ll) / Math.max(a.rl, a.ll) >= 0.05 && <div className="small" style={{ marginTop: 8, color: "var(--red)", fontWeight: 700 }}>脚の左右差が5%以上あります。</div>}
      </div>
      <div className="card"><h2>📈 体重と除脂肪量</h2>
        <Chart labels={lab} axis={ax} unit="kg" step={48} series={[{ key: "w", label: "体重", color: "#c0392b", values: L.map(x => x.w) }, { key: "f", label: "除脂肪", color: "#1e6b3a", values: L.map(x => x.ffm) }]} />
        <Legend items={[["#c0392b", "体重"], ["#1e6b3a", "除脂肪量"]]} />
      </div>
      <div className="card"><h2>📈 体脂肪率</h2>
        <Chart labels={lab} axis={ax} unit="%" step={48} refLine={set.fat} refLabel={`基準${set.fat}%`} series={[{ key: "p", label: "", color: "#e07b1f", values: L.map(x => x.pbf) }]} />
      </div>
      <div className="card"><h2>📈 FFMI</h2>
        <Chart labels={lab} axis={ax} unit="" step={48} digits={2} refLine={set.ffmi} refLabel={`基準${set.ffmi}`} series={[{ key: "x", label: "", color: "#2e6fd8", values: L.map(x => x.ffmi) }]} />
      </div>
    </>
  );
}

// 同じ測定回のチーム（全体・同学年）の平均
function teamAvgFor(phys, app, sess, key, grade, getV) {
  const recs = phys.recs.filter(r => r.app === app && r.sess === sess);
  const pg = Object.fromEntries((phys.players || []).map(p => [p.pid, p.grade]));
  const all = avg(recs.map(r => getV(r.data, key)));
  const g = avg(recs.filter(r => pg[r.pid] === grade).map(r => getV(r.data, key)));
  return { all, g };
}

function PhyPanel({ P, phys, athlete }) {
  const [item, setItem] = useState("sp");
  const L = P.phy;
  if (!L.length) return <div className="card"><div className="empty">体力測定の記録がありません</div></div>;
  const a = L[L.length - 1], b = L[L.length - 2];
  const set = phySet(phys);
  const w = a.w || P.inbody[P.inbody.length - 1]?.w;
  const g = gradeOf(athlete);
  const getV = (d, k) => { const v = parseFloat(d?.v?.[k]); return isFinite(v) ? v : null; };
  const total = PHY_ITEMS.filter(it => it.k !== "bs").map(it => phyScore(it, a.v[it.k])).filter(v => v != null);
  const it = PHY_ITEMS.find(x => x.k === item);
  return (
    <>
      <div className="card">
        <h2>🏃 体力測定<span className="aside">{slash(a.date)}</span></h2>
        <div className="tiny muted" style={{ marginBottom: 6 }}>棒＝10点満点の得点。黒い線＝同学年の平均点。</div>
        {PHY_ITEMS.map(it => {
          const v = a.v[it.k], s = phyScore(it, v), pv = b?.v[it.k];
          const ta = teamAvgFor(phys, "phy", a.date, it.k, g, getV);
          const as = ta.g != null ? phyScore(it, it.fx ? Math.round(ta.g) : ta.g) : null;
          const d = diffTxt(v, pv, it.d, it.low);
          return (
            <div key={it.k} className="sbar">
              <span className="n">{it.n}</span>
              <span className="tr">{s != null && <i className={s <= 3 ? "lo" : ""} style={{ width: s * 10 + "%" }} />}{as != null && <span className="avg" style={{ left: as * 10 + "%" }} />}</span>
              <span className="val">{it.fx ? (FX_LABEL[v] || "--") : f(v, it.d)}<span className="tiny muted"> {it.u}</span>{d && <div className={"tiny " + d[1]}>{d[0]}</div>}</span>
            </div>
          );
        })}
        <div className="small" style={{ marginTop: 8, fontWeight: 800 }}>平均点 <span className="num" style={{ fontSize: 18 }}>{total.length ? (total.reduce((x, y) => x + y, 0) / total.length).toFixed(1) : "--"}</span>（打球速度を除く8種目）</div>
      </div>
      <div className="card">
        <h2>🏋️ 体重比（BIG3）<span className="aside">体重 {f(w)}kg</span></h2>
        <div className="stats">
          {[["bp", "ベンチ", set.bp], ["sq", "スクワット", set.sq], ["dl", "デッド", set.dl]].map(([k, n, std]) => {
            const r = a.v[k] && w ? a.v[k] / w : null;
            return <Stat key={k} label={n} value={r} unit="倍" digits={2} sub={r == null ? "" : r >= std ? `基準${std}倍 ✓` : `基準まで +${Math.ceil((std * w - a.v[k]) / 2.5) * 2.5}kg`} subClass={r >= std ? "up" : "dn"} />;
          })}
        </div>
      </div>
      <div className="card">
        <h2>📈 種目ごとの推移</h2>
        <div className="scroll-x" style={{ marginBottom: 8 }}><div style={{ display: "flex", gap: 6 }}>
          {PHY_ITEMS.map(x => <button key={x.k} className="chip" aria-pressed={item === x.k} onClick={() => setItem(x.k)} style={{ flexShrink: 0 }}>{x.n}</button>)}
        </div></div>
        <Chart labels={L.map(x => slash(x.date))} axis={L.map(x => md(x.date))} unit={it.u} digits={it.d} step={60}
          series={[{ key: "v", label: it.n, color: "#1c3a1c", values: L.map(x => x.v[it.k]) },
            { key: "t", label: "同学年平均", color: "#999", dash: true, values: L.map(x => teamAvgFor(phys, "phy", x.date, it.k, g, getV).g) }]}
          empty="測定が2回以上になるとグラフが出ます" />
        {it.low && <div className="tiny muted center">20m走は数字が小さいほど速い</div>}
      </div>
    </>
  );
}

function ValdPanel({ P, phys, athlete }) {
  const L = P.vald;
  if (!L.length) return <div className="card"><div className="empty">VALDの記録がありません</div></div>;
  const a = L[L.length - 1], b = L[L.length - 2];
  const th = valdTh(phys);
  const g = gradeOf(athlete);
  const getV = (d, k) => { const v = parseFloat(d?.[k]); return isFinite(v) ? v : null; };
  const asy = a.v.sljr && a.v.sljl ? Math.abs(a.v.sljr - a.v.sljl) / Math.max(a.v.sljr, a.v.sljl) * 100 : null;
  return (
    <>
      <div className="card">
        <h2>🦵 VALD<span className="aside">{slash(a.date)}</span></h2>
        <div className="tiny muted" style={{ marginBottom: 6 }}>棒＝10点満点の得点。黒い線＝同学年の平均点。</div>
        {VALD_ITEMS.map(it => {
          const v = a.v[it.k], s = valdScore(th[it.th], v), ta = teamAvgFor(phys, "vald", a.date, it.k, g, getV);
          const as = valdScore(th[it.th], ta.g); const d = diffTxt(v, b?.v[it.k], it.d);
          return (
            <div key={it.k} className="sbar">
              <span className="n">{it.n}</span>
              <span className="tr">{s != null && <i className={s <= 3 ? "lo" : ""} style={{ width: s * 10 + "%" }} />}{as != null && <span className="avg" style={{ left: as * 10 + "%" }} />}</span>
              <span className="val">{f(v, it.d)}<span className="tiny muted"> {it.u}</span>{d && <div className={"tiny " + d[1]}>{d[0]}</div>}</span>
            </div>
          );
        })}
        {asy != null && <div className="small" style={{ marginTop: 8, fontWeight: 800, color: asy >= 10 ? "var(--red)" : "var(--ink)" }}>SLJの左右差 {asy.toFixed(1)}%{asy >= 10 ? "（10%以上：左右差あり）" : ""}</div>}
      </div>
      {L.length >= 2 && (
        <div className="card"><h2>📈 CMJの推移</h2>
          <Chart labels={L.map(x => slash(x.date))} axis={L.map(x => md(x.date))} unit="cm" step={60} series={[{ key: "c", label: "", color: "#2e6fd8", values: L.map(x => x.v.cmj) }]} />
        </div>
      )}
    </>
  );
}
