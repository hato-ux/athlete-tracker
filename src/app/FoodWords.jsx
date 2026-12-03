// 指導者用：食事の言葉（読めなかった言葉・選手が直した言葉・覚えている言葉）
import { useEffect, useMemo, useState } from "react";
import { fetchFoodAlias, fetchFoodVotes, saveFoodAlias, deleteFoodAlias } from "./api.js";
import { FOOD_DB } from "./foods.js";
import { norm, matchFood, setLearned } from "./foodText.js";
import { Spinner, toast } from "./ui.jsx";

const searchFood = q => { const t = norm(q); if (!t) return []; return FOOD_DB.filter(f => norm(f.n).includes(t)).sort((a, b) => a.n.length - b.n.length).slice(0, 8); };

function Assign({ word, raw, suggest = [], onDone }) {
  const [q, setQ] = useState("");
  const [kcal, setKcal] = useState("");
  const [busy, setBusy] = useState(false);
  const cands = useMemo(() => {
    const m = matchFood(raw || word);
    return [...new Set([...suggest, ...(q ? searchFood(q).map(f => f.n) : [m?.food?.n, ...(m?.cands || [])])].filter(Boolean))].slice(0, 8);
  }, [q, raw, word, suggest]);
  const save = async a => {
    setBusy(true);
    try { await saveFoodAlias({ word, label: raw || word, ...a }); toast(`「${raw || word}」を覚えました`); onDone(); }
    catch { toast("保存できませんでした"); }
    setBusy(false);
  };
  return (
    <div className="fw-assign">
      <div className="fw-cands">{cands.map(n => <button key={n} className="chip" disabled={busy} onClick={() => save({ food: n, kcal: null })}>{n}</button>)}</div>
      <div className="fw-row">
        <input className="input" placeholder="食品をさがす（例：漬物）" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <div className="fw-row">
        <input className="input" inputMode="numeric" placeholder="kcalで決める" value={kcal} onChange={e => setKcal(e.target.value.replace(/[^\d]/g, ""))} style={{ maxWidth: 170 }} />
        <button className="btn sm" disabled={busy || !(parseInt(kcal) >= 0 && kcal !== "")} onClick={() => save({ food: null, kcal: parseInt(kcal) })}>このkcalで覚える</button>
      </div>
    </div>
  );
}

export default function FoodWords({ roster }) {
  const [alias, setAlias] = useState(null);
  const [votes, setVotes] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => Promise.all([fetchFoodAlias(), fetchFoodVotes()]).then(([a, v]) => { setAlias(a); setVotes(v); setLearned(a); });
  useEffect(() => { load(); }, []);
  const nameOf = id => roster.find(a => a.id === id)?.name || "";
  if (!alias || !votes) return <Spinner />;
  const known = new Set(alias.map(a => a.word));
  const group = kind => {
    const m = new Map();
    for (const v of votes.filter(v => kinds(kind).includes(v.kind))) {
      const g = m.get(v.word) || { word: v.word, raw: v.raw || v.word, who: new Set(), choices: new Map(), last: v.created_at };
      g.who.add(v.athlete_id);
      if (v.raw && g.raw === g.word) g.raw = v.raw;
      if (v.choice !== "unknown") { const c = g.choices.get(v.choice) || new Set(); c.add(v.athlete_id); g.choices.set(v.choice, c); }
      if (v.created_at > g.last) g.last = v.created_at;
      m.set(v.word, g);
    }
    return [...m.values()].sort((a, b) => b.who.size - a.who.size || (a.last < b.last ? 1 : -1));
  };
  const kinds = k => k === "unknown" ? ["unknown"] : ["pick", "manual"];
  const unknown = group("unknown").filter(g => !known.has(g.word));
  const fixed = group("fix").filter(g => !known.has(g.word));
  const choiceLabel = c => c.startsWith("kcal:") ? `${c.slice(5)}kcal（自分で入力）` : c;
  const del = async w => { try { await deleteFoodAlias(w); toast("忘れさせました"); load(); } catch { toast("できませんでした"); } };
  return (
    <>
      <div className="card">
        <h2>🍙 食事の言葉<span className="aside">選手が打ち込んだ言葉から覚えていきます</span></h2>
        <div className="small muted" style={{ lineHeight: 1.7 }}>
          ・読めなかった言葉を、食品かkcalに決めると全員に反映されます（前に入れた記録も計算し直されます）。<br />
          ・2人以上の選手が同じ食品に直した言葉は、自動で覚えます。
        </div>
      </div>

      <div className="card">
        <h2>❓ まだ読めない言葉<span className="aside">{unknown.length}語</span></h2>
        {!unknown.length && <div className="small muted">ありません 👍</div>}
        {unknown.map(g => (
          <div key={g.word} className="fw-item">
            <div className="fw-h" onClick={() => setOpen(open === g.word ? null : g.word)}>
              <b>{g.raw}</b><span className="tag">{g.who.size}人</span>
              <span className="tiny muted">{[...g.who].map(nameOf).filter(Boolean).slice(0, 3).join("・")}</span>
              <span className="fw-go">{open === g.word ? "閉じる" : "決める"}</span>
            </div>
            {open === g.word && <Assign word={g.word} raw={g.raw} onDone={() => { setOpen(null); load(); }} />}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>✏️ 選手が直した言葉<span className="aside">1人だけのもの</span></h2>
        {!fixed.length && <div className="small muted">ありません</div>}
        {fixed.map(g => (
          <div key={g.word} className="fw-item">
            <div className="fw-h" onClick={() => setOpen(open === "f" + g.word ? null : "f" + g.word)}>
              <b>{g.raw}</b>
              <span className="tiny muted">→ {[...g.choices.entries()].map(([c, s]) => `${choiceLabel(c)}（${s.size}人）`).join("／")}</span>
              <span className="fw-go">{open === "f" + g.word ? "閉じる" : "決める"}</span>
            </div>
            {open === "f" + g.word && <Assign word={g.word} raw={g.raw} suggest={[...g.choices.keys()].filter(c => !c.startsWith("kcal:"))} onDone={() => { setOpen(null); load(); }} />}
          </div>
        ))}
      </div>

      <div className="card">
        <h2>📘 覚えている言葉<span className="aside">{alias.length}語</span></h2>
        {!alias.length && <div className="small muted">まだありません</div>}
        {[...alias].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1)).map(a => (
          <div key={a.word} className="fw-h fw-known">
            <b>{a.label || a.word}</b>
            <span>→ {a.food || `${a.kcal}kcal`}</span>
            <span className="tag" style={{ background: a.source === "auto" ? "#e7f0fb" : "#e2f2e2" }}>{a.source === "auto" ? `自動（${a.votes}人）` : "指導者"}</span>
            <button className="link small" onClick={() => del(a.word)}>忘れる</button>
          </div>
        ))}
      </div>
    </>
  );
}
