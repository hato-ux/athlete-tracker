// 食事：朝・昼・夜・補食の4つに、食べたものを打ち込むだけ。リストと照らしてカロリーを自動計算。
import { useState } from "react";
import { parseMeal } from "./foodText.js";

export const ROWS = [
  { id: "morning", label: "朝", ph: "例：ご飯大盛、目玉焼き、味噌汁、牛乳" },
  { id: "lunch", label: "昼", ph: "例：おにぎり2個、唐揚げ、お茶" },
  { id: "dinner", label: "夜", ph: "例：ご飯おかわり、生姜焼き、サラダ" },
  { id: "snack", label: "補食", ph: "例：おにぎり、プロテイン、バナナ" },
];

// 1つの食事（打ち込んだ文章・選び直し・手入力kcal）→ 保存する形
export function buildMeal(m, text, pick, manual) {
  const parsed = parseMeal(text, pick, manual);
  const items = parsed.map(p => ({ name: p.name, unit: p.unit, kcal: p.kcal, ...(p.unknown ? { unknown: true } : {}) }));
  const k = items.reduce((t, i) => t + (i.kcal || 0), 0);
  return { ...(m || {}), menuText: text, pick, manual, items, kcal: items.length ? String(k) : "", note: items.map(i => `${i.name} ${i.kcal}kcal`).join(" / ") };
}

function Row({ row, meal, text, onText, onPick, onManual, isProtein }) {
  const [open, setOpen] = useState(null);
  const parsed = meal?.menuText != null ? parseMeal(meal.menuText, meal.pick, meal.manual) : (meal?.items || []).map(i => ({ ...i, key: i.name, cands: [] }));
  const k = parsed.reduce((t, p) => t + (p.kcal || 0), 0);
  const prot = parsed.some(p => !p.unknown && isProtein(p.name.replace(/×[\d.]+$/, "")));
  return (
    <div className={"mt" + (parsed.length ? " on" : "")}>
      <div className="mt-h">
        <b>{row.label}</b>
        {row.id !== "snack" && parsed.length > 0 && <span className="tag" style={{ background: prot ? "#e2f2e2" : "#fbeee0", color: prot ? "#1e7a45" : "#b5651d" }}>{prot ? "たんぱく質○" : "たんぱく質なし"}</span>}
        <span className="k">{k ? `${k.toLocaleString()}kcal` : ""}</span>
      </div>
      <input className="input" value={text} placeholder={row.ph} onChange={e => onText(e.target.value)} enterKeyHint="done" />
      {parsed.length > 0 && (
        <div className="mt-items">
          {parsed.map((p, i) => (
            <span key={i} style={{ display: "contents" }}>
              <button className={"mt-it" + (p.unknown ? " unk" : "")} onClick={() => setOpen(open === i ? null : i)}>
                {p.unknown ? `？${p.name}` : p.name}<span>{p.unknown ? "kcal不明" : p.kcal}</span>
              </button>
              {open === i && (
                <div className="mt-alt">
                  {p.unknown && <div className="tiny" style={{ fontWeight: 800, color: "#b5651d" }}>「{p.raw}」がリストにありません。近いものを選ぶか、kcalを入れてください。</div>}
                  {!p.unknown && p.cands?.length > 0 && <div className="tiny muted">違うときは選び直し：</div>}
                  <div className="chips" style={{ marginTop: 4 }}>
                    {(p.cands || []).map(c => <button key={c} className="chip" onClick={() => { onPick(p.key, c); setOpen(null); }}>{c}</button>)}
                  </div>
                  {p.unknown && (
                    <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
                      <input className="input" inputMode="numeric" placeholder="kcal" style={{ width: 100, minHeight: 36 }} defaultValue={meal?.manual?.[p.key] || ""}
                        onBlur={e => onManual(p.key, e.target.value.replace(/\D/g, ""))} />
                      <span className="tiny muted">kcal（分からなければ空のまま）</span>
                    </div>
                  )}
                </div>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MealText({ rec, setMeal, lastRec, onCopy, isProtein, total, target }) {
  return (
    <div>
      {lastRec && <button className="link small" style={{ marginBottom: 8 }} onClick={onCopy}>前回と同じ食事を入れる</button>}
      {ROWS.map(r => {
        const meal = r.id === "snack" ? rec._snack : rec.meals[r.id];
        const text = meal?.menuText ?? (meal?.items || []).map(i => i.name).join("、");
        return (
          <Row key={r.id} row={r} meal={meal} text={text} isProtein={isProtein}
            onText={t => setMeal(r.id, m => buildMeal(m, t, m?.pick || {}, m?.manual || {}))}
            onPick={(key, name) => setMeal(r.id, m => buildMeal(m, m?.menuText ?? text, { ...(m?.pick || {}), [key]: name }, m?.manual || {}))}
            onManual={(key, v) => setMeal(r.id, m => buildMeal(m, m?.menuText ?? text, m?.pick || {}, { ...(m?.manual || {}), [key]: v }))} />
        );
      })}
      <div className="tiny muted" style={{ marginTop: 4 }}>「、」かスペースで区切る。量は「2個」「×2」「大盛」「おかわり」でOK。品目をタップすると選び直せます。</div>
    </div>
  );
}
