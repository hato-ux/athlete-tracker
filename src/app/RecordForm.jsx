import { useEffect, useMemo, useState } from "react";
import { FOOD_DB } from "./foods.js";
import { saveRecordRow, rowFromRecord } from "./api.js";
import { todayKey, addDays, mdw, emptyRecord, toRecord, byDate, MEALS, SNACK_SLOTS, FATIGUE, THROW, BODY_PARTS, PAIN_LEVELS, pos, recKcal, eatCount, kcalTarget, favoriteFoods, mealKcal } from "./model.js";
import { Seg, Sheet, Bar, toast } from "./ui.jsx";
import { go } from "./App.jsx";

const FOOD_BY_NAME = Object.fromEntries(FOOD_DB.map(f => [f.n, f]));
const PROTEIN_CATS = new Set(["肉", "魚", "乳製品"]);
const PROTEIN_WORDS = ["卵", "たまご", "納豆", "豆腐", "プロテイン", "牛乳", "ヨーグルト", "チーズ", "サラダチキン", "ささみ", "ツナ", "鮭", "厚揚げ", "豆乳"];
export const isProtein = name => { const f = FOOD_BY_NAME[name]; return (f && PROTEIN_CATS.has(f.cat)) || PROTEIN_WORDS.some(w => String(name).includes(w)); };

// 食事の並び（朝→補食①→昼→補食②→補食③→夜）
const SLOTS = [
  { id: "morning", label: "朝ごはん", meal: true },
  { id: "s1", label: "補食①（午前）" },
  { id: "lunch", label: "昼ごはん", meal: true },
  { id: "s2", label: "補食②（練習前）" },
  { id: "s3", label: "補食③（練習後）" },
  { id: "dinner", label: "夜ごはん", meal: true },
];
const DRAFT = (id, d) => `kgf2_draft_${id}_${d}`;

function getSlot(rec, id) {
  if (MEALS.some(m => m.key === id)) return rec.meals[id];
  return (rec.snacks || []).find(s => s.slot === id) || null;
}
function withSlot(rec, id, fn) {
  const r = { ...rec, meals: { ...rec.meals }, snacks: [...(rec.snacks || [])] };
  if (MEALS.some(m => m.key === id)) { r.meals[id] = finish(fn(r.meals[id])); return r; }
  const i = r.snacks.findIndex(s => s.slot === id);
  const cur = i >= 0 ? r.snacks[i] : { slot: id, label: SNACK_SLOTS.find(s => s.slot === id)?.label || "補食", menuText: "", kcal: "", note: "", items: [], img: null, busy: false };
  const next = finish(fn(cur));
  if (!next.items.length) { if (i >= 0) r.snacks.splice(i, 1); }
  else if (i >= 0) r.snacks[i] = next; else r.snacks.push(next);
  return r;
}
// 品目から kcal と note を作る（旧アプリでも読める形）
function finish(m) {
  const items = m.items || [];
  const k = items.reduce((t, i) => t + (parseFloat(i.kcal) || 0), 0);
  return { ...m, items, kcal: items.length ? String(Math.round(k)) : (m.items ? "" : m.kcal), note: items.map(i => `${i.name} ${i.kcal}kcal`).join(" / "), label: m.label ?? (items[0]?.name || "") };
}

export default function RecordForm({ athlete, date, rows, settings, onSaved, onDate }) {
  const today = todayKey();
  const m = byDate(rows);
  const existing = m[date] ? toRecord(m[date]) : null;
  const last = useMemo(() => [...rows].reverse().find(r => r.record_date < date && r.saved), [rows, date]);
  const lastRec = last ? toRecord(last) : null;
  const [rec, setRec] = useState(() => {
    try { const d = JSON.parse(localStorage.getItem(DRAFT(athlete.id, date)) || "null"); if (d) return d; } catch {}
    if (existing) return existing;
    const e = emptyRecord();
    if (lastRec) e.throwingStatus = lastRec.throwingStatus || "";
    return e;
  });
  const [painOn, setPainOn] = useState(() => (rec.pain || []).length > 0);
  const [foodFor, setFoodFor] = useState(null);
  const [busy, setBusy] = useState(false);
  const favs = useMemo(() => favoriteFoods(rows), [rows]);
  useEffect(() => { try { localStorage.setItem(DRAFT(athlete.id, date), JSON.stringify(rec)); } catch {} }, [rec, athlete.id, date]);
  const set = (k, v) => setRec(r => ({ ...r, [k]: v }));
  const target = kcalTarget(athlete, settings);
  const kcal = recKcal(rec);
  const eats = eatCount(rec);
  const isPitcher = athlete.position === "投手" || athlete.position === "捕手";

  const save = async () => {
    if (!pos(rec.weight) && !pos(rec.sleep)) { toast("体重か睡眠のどちらかは入れてください"); return; }
    setBusy(true);
    const r = { ...rec, pain: painOn ? rec.pain : [], saved: true };
    const row = rowFromRecord(athlete, date, r, recKcal(r));
    const ok = await saveRecordRow(row);
    try { localStorage.removeItem(DRAFT(athlete.id, date)); } catch {}
    toast(ok ? "保存しました 👍" : "通信できないため端末に保存しました。つながったら自動で送ります");
    setBusy(false);
    onSaved({ ...row, created_at: row.updated_at });
  };

  const dates = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(today, -i));
  const step = (k, d, base) => { const cur = pos(rec[k]) ?? base; if (cur == null) return; set(k, String(Math.round((cur + d) * 10) / 10)); };

  return (
    <div className="page" style={{ paddingBottom: 100 }}>
      <div className="scroll-x" style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", gap: 6 }}>
          {dates.map(d => (
            <button key={d} className="chip" aria-pressed={d === date} onClick={() => onDate(d)} style={{ flexShrink: 0 }}>
              {d === today ? "今日" : d === addDays(today, -1) ? "昨日" : mdw(d)}{m[d]?.saved ? " ✓" : ""}
            </button>
          ))}
        </div>
      </div>
      {existing?.saved && <div className="small muted" style={{ marginBottom: 8, fontWeight: 700 }}>{mdw(date)} は記録済みです。直して保存すると上書きされます。</div>}

      <div className="sec">
        <div className="sec-h"><span className="t">① 今日の体調</span></div>
        <div className="fat-grid">
          {FATIGUE.map(f => (
            <button key={f.v} aria-pressed={rec.fatigue === f.v} onClick={() => set("fatigue", f.v)}
              style={rec.fatigue === f.v ? { background: f.color, borderColor: f.color } : {}}>
              <span className="e">{f.emoji}</span>{f.label}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="lab">体力の残り <span className="num" style={{ fontSize: 16, color: "var(--ink)" }}>{rec.stamina ?? 50}%</span></div>
          <input type="range" min="0" max="100" step="10" value={rec.stamina ?? 50} onChange={e => set("stamina", +e.target.value)} style={{ width: "100%", accentColor: "#1c3a1c" }} />
        </div>
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">② 体重</span><span className="s">朝・トイレの後に測る</span></div>
        <div className="stepper">
          <button onClick={() => step("weight", -0.1, pos(lastRec?.weight))} aria-label="0.1kg減らす">−</button>
          <input className="input" inputMode="decimal" value={rec.weight} placeholder={lastRec?.weight || "--"} onChange={e => set("weight", e.target.value.replace(/[^\d.]/g, ""))} />
          <span className="u">kg</span>
          <button onClick={() => step("weight", 0.1, pos(lastRec?.weight))} aria-label="0.1kg増やす">＋</button>
        </div>
        {lastRec?.weight && !rec.weight && <button className="chip" style={{ marginTop: 8 }} onClick={() => set("weight", String(lastRec.weight))}>前回と同じ {lastRec.weight}kg</button>}
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">③ 睡眠時間</span><span className="s">目標 {settings.sleepTarget}時間</span></div>
        <div className="chips">
          {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(h => (
            <button key={h} className="chip" aria-pressed={pos(rec.sleep) === h} onClick={() => set("sleep", String(h))}>{h}</button>
          ))}
          <input className="input" inputMode="decimal" style={{ width: 80, minHeight: 34 }} value={rec.sleep} placeholder="他" onChange={e => set("sleep", e.target.value.replace(/[^\d.]/g, ""))} aria-label="睡眠時間" />
        </div>
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">④ 痛み</span></div>
        <Seg value={painOn} onChange={v => { setPainOn(v); if (!v) set("pain", []); }} items={[[false, "なし"], [true, "ある"]]} />
        {painOn && <PainPicker pain={rec.pain || []} onChange={v => set("pain", v)} />}
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">⑤ 投げられる状態</span>{lastRec?.throwingStatus && <span className="s">前回のまま</span>}</div>
        <div className="chips">
          {THROW.map(t => (
            <button key={t.v} className="chip" aria-pressed={rec.throwingStatus === t.v} onClick={() => set("throwingStatus", t.v)}
              style={rec.throwingStatus === t.v ? { background: t.color, borderColor: t.color } : {}}>{t.label}</button>
          ))}
        </div>
        {!isPitcher && <div className="tiny muted" style={{ marginTop: 6 }}>投げるのに問題がなければ「制限なし」</div>}
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">⑥ 食事</span><span className="s">{eats}回・<span className="num" style={{ fontSize: 15, color: "var(--ink)" }}>{kcal.toLocaleString()}</span> / {target.toLocaleString()}kcal</span></div>
        <Bar ratio={kcal / target} gold />
        <div className="tiny muted" style={{ margin: "6px 0 10px" }}>1日{settings.eatTarget}回に分けて食べるのが増量の近道。肉・魚・卵・大豆・乳製品を毎食入れる。</div>
        {SLOTS.map(s => {
          const sl = getSlot(rec, s.id);
          const items = sl?.items || [];
          const legacyText = !items.length && sl && mealKcal(sl) > 0;
          const prot = items.some(i => isProtein(i.name));
          return (
            <div key={s.id} className={"slot" + (items.length || legacyText ? " on" : "")}>
              <div className="slot-h">
                <span className="t">{s.label}</span>
                {s.meal && items.length > 0 && <span className="tag" style={{ background: prot ? "#e2f2e2" : "#fbeee0", color: prot ? "#1e7a45" : "#b5651d" }}>{prot ? "たんぱく質○" : "たんぱく質なし"}</span>}
                <span className="k">{mealKcal(sl) ? Math.round(mealKcal(sl)) + "kcal" : ""}</span>
              </div>
              {items.map((it, i) => (
                <div key={i} className="food">
                  <span>{it.name}</span><span className="tiny muted">{it.unit}</span>
                  <span className="num" style={{ marginLeft: "auto" }}>{it.kcal}</span>
                  <button className="x" aria-label="消す" onClick={() => setRec(r => withSlot(r, s.id, m => ({ ...m, items: m.items.filter((_, j) => j !== i) })))}>✕</button>
                </div>
              ))}
              {legacyText && <div className="tiny muted">{sl.note || sl.menuText}</div>}
              <button className="chip add" style={{ marginTop: 6 }} onClick={() => setFoodFor(s)}>＋ 食べたものを追加</button>
            </div>
          );
        })}
        {(rec.snacks || []).filter(s => !s.slot).map((s, i) => (
          <div key={"o" + i} className="slot on"><div className="slot-h"><span className="t">補食</span><span className="k">{Math.round(mealKcal(s))}kcal</span></div>
            <div className="tiny muted">{s.note || s.label}</div></div>
        ))}
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">⑦ 練習時間・メモ</span></div>
        <div className="chips" style={{ marginBottom: 10 }}>
          {[0, 1, 2, 3, 4, 5, 6, 8].map(h => <button key={h} className="chip" aria-pressed={String(rec.practice) === String(h)} onClick={() => set("practice", String(h))}>{h === 0 ? "休み" : h + "時間"}</button>)}
        </div>
        <textarea className="input" placeholder="気になること・指導者に伝えたいこと（任意）" value={rec.memo || ""} onChange={e => set("memo", e.target.value)} />
      </div>

      <div className="sticky-save"><div className="in">
        <button className="btn block gold" disabled={busy} onClick={save} style={{ boxShadow: "0 6px 18px rgba(0,0,0,.18)" }}>
          {busy ? "保存中…" : existing?.saved ? "上書きして保存" : `${date === today ? "今日" : mdw(date)}の記録を保存`}
        </button>
        <button className="link small" style={{ display: "block", margin: "8px auto 0" }} onClick={() => go(`/p/${athlete.id}`)}>保存しないで戻る（入力は端末に残ります）</button>
      </div></div>

      {foodFor && (
        <FoodSheet slot={foodFor} favs={favs} rec={rec}
          onAdd={item => setRec(r => withSlot(r, foodFor.id, m => ({ ...m, items: [...(m.items || []), item] })))}
          onCopy={items => setRec(r => withSlot(r, foodFor.id, m => ({ ...m, items: [...(m.items || []), ...items] })))}
          lastSlot={lastRec ? getSlot(lastRec, foodFor.id) : null}
          onClose={() => setFoodFor(null)} />
      )}
    </div>
  );
}

function PainPicker({ pain, onChange }) {
  const has = id => pain.find(p => p.id === id);
  const toggle = part => onChange(has(part.id) ? pain.filter(p => p.id !== part.id) : [...pain, { id: part.id, label: part.label, level: 0, note: "" }]);
  const upd = (id, k, v) => onChange(pain.map(p => (p.id === id ? { ...p, [k]: v } : p)));
  return (
    <div style={{ marginTop: 10 }}>
      <div className="chips">
        {BODY_PARTS.map(p => <button key={p.id} className="chip" aria-pressed={!!has(p.id)} onClick={() => toggle(p)}>{p.label}</button>)}
      </div>
      {pain.map(p => (
        <div key={p.id} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "#fbf3f2" }}>
          <div style={{ fontWeight: 900, marginBottom: 6 }}>{p.label}</div>
          <div className="seg">
            {PAIN_LEVELS.map(l => (
              <button key={l.v} aria-pressed={p.level === l.v} onClick={() => upd(p.id, "level", l.v)}
                style={p.level === l.v ? { background: l.color, borderColor: l.color, color: "#fff" } : {}}>{l.label}</button>
            ))}
          </div>
          <input className="input" style={{ marginTop: 6, minHeight: 38 }} placeholder="どんなときに痛む？（任意）" value={p.note || ""} onChange={e => upd(p.id, "note", e.target.value)} />
        </div>
      ))}
      {pain.some(p => p.level >= 2) && <div className="small" style={{ color: "var(--red)", fontWeight: 800, marginTop: 8 }}>強い痛みは無理をせず、必ず指導者に直接伝えてください。</div>}
    </div>
  );
}

const CATS = ["主食", "肉", "魚", "副菜", "乳製品", "果物", "補食", "コンビニ", "ファスト", "菓子", "飲物"];
function FoodSheet({ slot, favs, onAdd, onCopy, lastSlot, onClose }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(slot.meal ? "主食" : "補食");
  const [custom, setCustom] = useState({ name: "", kcal: "" });
  const [added, setAdded] = useState([]);
  const res = useMemo(() => {
    const s = q.trim();
    if (s) return FOOD_DB.filter(f => f.n.includes(s) || f.cat.includes(s)).slice(0, 60);
    return FOOD_DB.filter(f => f.cat === cat);
  }, [q, cat]);
  const add = (name, unit, kcal) => { onAdd({ name, unit, kcal }); setAdded(a => [...a, name]); };
  return (
    <Sheet title={`${slot.label}に追加`} onClose={onClose}>
      {added.length > 0 && <div className="small" style={{ fontWeight: 800, color: "var(--green2)", marginBottom: 8 }}>追加：{added.join("、")}</div>}
      {lastSlot?.items?.length > 0 && (
        <button className="btn ghost sm block" style={{ marginBottom: 10 }} onClick={() => { onCopy(lastSlot.items); onClose(); toast("前回と同じものを入れました"); }}>
          前回と同じ（{lastSlot.items.map(i => i.name).slice(0, 3).join("・")}{lastSlot.items.length > 3 ? "…" : ""}）
        </button>
      )}
      <input className="input" placeholder="食品名で探す（例：唐揚げ、おにぎり）" value={q} onChange={e => setQ(e.target.value)} autoFocus />
      {!q && favs.length > 0 && (
        <>
          <div className="lab" style={{ marginTop: 12 }}>よく食べるもの</div>
          <div className="chips">
            {favs.map(f => <button key={f.name} className="chip" onClick={() => add(f.name, f.unit, f.kcal)}>{f.name}<span className="tiny muted">{f.kcal}</span></button>)}
          </div>
        </>
      )}
      {!q && (
        <div className="scroll-x" style={{ margin: "12px 0 6px" }}>
          <div style={{ display: "flex", gap: 6 }}>
            {CATS.map(c => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)} style={{ flexShrink: 0 }}>{c}</button>)}
          </div>
        </div>
      )}
      <div style={{ marginTop: 6 }}>
        {res.map(f => (
          <button key={f.n} className="food" onClick={() => add(f.n, f.unit, f.k)} style={{ width: "100%", background: "none", border: 0, borderBottom: "1px dashed var(--line)", textAlign: "left", padding: "9px 2px" }}>
            <span style={{ fontWeight: 700 }}>{f.n}</span><span className="tiny muted">{f.unit}</span>
            <span className="num" style={{ marginLeft: "auto", fontSize: 16 }}>{f.k}</span><span className="tiny muted">kcal ＋</span>
          </button>
        ))}
        {!res.length && <div className="empty">見つかりません。下で自分で入れてください。</div>}
      </div>
      <div className="lab" style={{ marginTop: 14 }}>リストにないもの</div>
      <div style={{ display: "flex", gap: 6 }}>
        <input className="input" placeholder="名前" value={custom.name} onChange={e => setCustom(c => ({ ...c, name: e.target.value }))} />
        <input className="input" placeholder="kcal" inputMode="numeric" style={{ width: 90 }} value={custom.kcal} onChange={e => setCustom(c => ({ ...c, kcal: e.target.value.replace(/\D/g, "") }))} />
        <button className="btn sm" disabled={!custom.name.trim()} onClick={() => { add(custom.name.trim(), "", parseInt(custom.kcal) || 0); setCustom({ name: "", kcal: "" }); }}>追加</button>
      </div>
      <button className="btn block" style={{ marginTop: 16 }} onClick={onClose}>完了</button>
    </Sheet>
  );
}
