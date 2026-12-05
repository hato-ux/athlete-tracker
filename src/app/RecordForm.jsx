import { useEffect, useMemo, useState } from "react";
import { FOOD_DB } from "./foods.js";
import { saveRecordRow, rowFromRecord } from "./api.js";
import { todayKey, addDays, mdw, emptyRecord, toRecord, toRecordCopy, byDate, FATIGUE, THROW, BODY_PARTS, PAIN_LEVELS, pos, recKcal, eatCount, kcalTarget } from "./model.js";
import { Seg, Bar, toast, Sheet } from "./ui.jsx";
import MealText, { buildMeal } from "./MealText.jsx";
import MealScore from "./MealScore.jsx";
import AdviceCard from "./AdviceCard.jsx";
import { bodyPlan } from "./advice.js";
import { go, back } from "./App.jsx";

const FOOD_BY_NAME = Object.fromEntries(FOOD_DB.map(f => [f.n, f]));
const PROTEIN_CATS = new Set(["肉", "魚", "乳製品"]);
const PROTEIN_WORDS = ["卵", "たまご", "玉子", "納豆", "豆腐", "プロテイン", "牛乳", "ヨーグルト", "チーズ", "サラダチキン", "ささみ", "ツナ", "鮭", "厚揚げ", "豆乳", "唐揚げ", "から揚げ", "からあげ", "チキン", "肉", "鶏", "豚", "牛", "魚", "サバ", "鯖", "ハム", "ベーコン", "ウインナー", "ソーセージ", "カツ", "ハンバーグ", "餃子", "焼き鳥", "えび", "エビ", "いか", "イカ", "まぐろ", "マグロ", "サーモン", "しらす", "ちくわ", "かまぼこ"];
export const isProtein = name => { const f = FOOD_BY_NAME[name]; return (f && PROTEIN_CATS.has(f.cat)) || PROTEIN_WORDS.some(w => String(name).includes(w)); };

const DRAFT = (id, d) => `kgf2_draft_${id}_${d}`;
// 補食は入力では1つにまとめる（旧データの補食①〜③は、書き直したときに1つになる）
function snackView(snacks) {
  const list = snacks || [];
  if (list.length === 1 && list[0].menuText != null && list[0].menuText !== "") return { ...list[0] };
  const items = list.flatMap(s => s.items?.length ? s.items : (parseFloat(s.kcal) > 0 ? [{ name: s.label || s.note || "補食", unit: "", kcal: parseFloat(s.kcal) }] : []));
  return items.length ? { items, kcal: String(items.reduce((t, i) => t + (parseFloat(i.kcal) || 0), 0)) } : null;
}
function resolve(rec) {
  const { _snack, _snackEdited, ...r } = rec;
  if (_snackEdited) r.snacks = _snack && (_snack.items || []).length ? [{ slot: "s3", label: "補食", img: null, busy: false, ..._snack }] : [];
  return r;
}

const hm = h => { const t = Math.round(h * 60); return `${Math.floor(t / 60)}時間${t % 60 ? (t % 60) + "分" : ""}`; };

export default function RecordForm({ athlete, date, rows, settings, onSaved, onDate, phys }) {
  const today = todayKey();
  const m = byDate(rows);
  const existing = m[date] ? toRecordCopy(m[date]) : null;
  const last = useMemo(() => [...rows].reverse().find(r => r.record_date < date && r.saved), [rows, date]);
  const lastRec = last ? toRecord(last) : null;
  const [rec, setRec] = useState(() => {
    try { const d = JSON.parse(localStorage.getItem(DRAFT(athlete.id, date)) || "null"); if (d) return "_snack" in d ? d : { ...d, _snack: snackView(d.snacks) }; } catch {}
    if (existing) return { ...existing, _snack: snackView(existing.snacks) };
    const e = emptyRecord();
    return e;
  });
  const [painOn, setPainOn] = useState(() => (rec.pain || []).length > 0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { localStorage.setItem(DRAFT(athlete.id, date), JSON.stringify(rec)); } catch {} }, [rec, athlete.id, date]);
  const set = (k, v) => setRec(r => ({ ...r, [k]: v }));
  // 就寝・起床から睡眠時間（15分単位）。日付をまたぐ場合は翌日として計算
  const setSleep = (bed, wake) => setRec(r => {
    const n = { ...r, bed: bed || "", wake: wake || "" };
    if (bed && wake) {
      const toM = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
      let d = toM(wake) - toM(bed); if (d <= 0) d += 24 * 60;
      n.sleep = String(Math.round(d / 15) / 4);
    }
    return n;
  });
  const avg7 = (() => { const v = rows.filter(r => r.saved && r.record_date < date && r.record_date >= addDays(date, -7)).map(r => recKcal(toRecord(r))).filter(k => k > 0); return v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null; })();
  const plan = bodyPlan(athlete, phys, settings, pos(rec.weight) ?? pos(lastRec?.weight));
  const target = plan.kcal || kcalTarget(athlete, settings);
  const kcal = recKcal(resolve(rec));
  const eats = eatCount(resolve(rec));
  const setMeal = (id, fn) => setRec(r => id === "snack" ? { ...r, _snack: fn(r._snack), _snackEdited: true } : { ...r, meals: { ...r.meals, [id]: fn(r.meals[id]) } });
  const isPitcher = athlete.position === "投手" || athlete.position === "捕手";

  // 入れ忘れの確認
  const [miss, setMiss] = useState(null);
  const missing = () => {
    const l = [];
    if (!pos(rec.weight)) l.push({ id: "sec-weight", t: "体重", why: "体の変化の評価と、たんぱく質の目標が出せません" });
    if (!pos(rec.sleep)) l.push({ id: "sec-sleep", t: "睡眠（寝た時間・起きた時間）", why: "睡眠の評価と体調の判定ができません" });
    if (!eats) l.push({ id: "sec-meal", t: "食事", why: "食事の点数とアドバイスが出せません" });
    else if (eats < 3 && date !== today) l.push({ id: "sec-meal", t: `食事（${eats}回分だけ）`, why: "入れていない食事があれば足そう" });
    return l;
  };
  const goTo = id => { setMiss(null); setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const save = () => {
    if (busy) return;
    const l = missing();
    if (l.length) { setMiss(l); return; }
    doSave();
  };
  const doSave = async () => {
    setMiss(null);
    if (busy) return;
    setBusy(true);
    const r = { ...resolve(rec), pain: painOn ? rec.pain : [], saved: true };
    const row = rowFromRecord(athlete, date, r, recKcal(r));
    const ok = await saveRecordRow(row);
    try { localStorage.removeItem(DRAFT(athlete.id, date)); } catch {}
    toast(ok ? `保存しました 👍（${new Date().toTimeString().slice(0, 5)} 送信を確認）` : "電波が悪く送れませんでした。記録は端末に保存済みで、つながったら自動で送ります");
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

      <div className="sec" id="sec-weight">
        <div className="sec-h"><span className="t">② 体重</span><span className="s">朝・トイレの後に測る</span></div>
        <div className="stepper">
          <button onClick={() => step("weight", -0.1, null)} aria-label="0.1kg減らす">−</button>
          <input className="input" inputMode="decimal" value={rec.weight} placeholder="--" onChange={e => set("weight", e.target.value.replace(/[^\d.]/g, ""))} />
          <span className="u">kg</span>
          <button onClick={() => step("weight", 0.1, null)} aria-label="0.1kg増やす">＋</button>
        </div>
      </div>

      <div className="sec" id="sec-sleep">
        <div className="sec-h"><span className="t">③ 睡眠</span><span className="s">目標 {settings.sleepTarget}時間</span></div>
        <div className="sleep-row">
          <label><span>寝た時間</span><input className="input" type="time" value={rec.bed || ""} onChange={e => setSleep(e.target.value, rec.wake)} /></label>
          <span className="arrow">→</span>
          <label><span>起きた時間</span><input className="input" type="time" value={rec.wake || ""} onChange={e => setSleep(rec.bed, e.target.value)} /></label>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          {pos(rec.sleep) != null
            ? <b style={{ fontSize: 15 }}>睡眠 <span className="num" style={{ fontSize: 22, color: pos(rec.sleep) >= settings.sleepTarget ? "#1e9e5a" : pos(rec.sleep) < 7 ? "var(--red)" : "var(--ink)" }}>{hm(pos(rec.sleep))}</span></b>
            : <span className="tiny muted">寝た時間と起きた時間を入れると、睡眠時間を自動で計算します</span>}
        </div>
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">④ 痛み</span></div>
        <Seg value={painOn} onChange={v => { setPainOn(v); if (!v) set("pain", []); }} items={[[false, "なし"], [true, "ある"]]} />
        {painOn && <PainPicker pain={rec.pain || []} onChange={v => set("pain", v)} />}
      </div>

      <div className="sec">
        <div className="sec-h"><span className="t">⑤ 投げられる状態</span></div>
        <div className="chips">
          {THROW.map(t => (
            <button key={t.v} className="chip" aria-pressed={rec.throwingStatus === t.v} onClick={() => set("throwingStatus", t.v)}
              style={rec.throwingStatus === t.v ? { background: t.color, borderColor: t.color } : {}}>{t.label}</button>
          ))}
        </div>
        {!isPitcher && <div className="tiny muted" style={{ marginTop: 6 }}>投げるのに問題がなければ「制限なし」</div>}
      </div>

      <div className="sec" id="sec-meal">
        <div className="sec-h"><span className="t">⑥ 食事</span><span className="s">{eats}回・<span className="num" style={{ fontSize: 15, color: "var(--ink)" }}>{kcal.toLocaleString()}</span> / {target.toLocaleString()}kcal</span></div>
        <Bar ratio={kcal / target} gold />
        <div className="tiny muted" style={{ margin: "6px 0 8px" }}>食べたものを打ち込むだけでカロリーを自動計算します。</div>
        <MealText rec={rec} setMeal={setMeal} isProtein={isProtein} />
        <MealScore meals={resolve(rec).meals} snacks={resolve(rec).snacks} kcalTarget={target} bw={plan.bw} goal={athlete.goal || "bulk"} plan={plan} />
      </div>

      <AdviceCard rec={rec} meals={resolve(rec).meals} snacks={resolve(rec).snacks} plan={plan} settings={settings} avg7={avg7} title={`${date === today ? "今日" : mdw(date)}のアドバイス`} />

      <div className="sec">
        <div className="sec-h"><span className="t">⑦ 練習時間・メモ</span></div>
        <div className="chips" style={{ marginBottom: 10 }}>
          {[0, 1, 2, 3, 4, 5, 6, 8].map(h => <button key={h} className="chip" aria-pressed={String(rec.practice) === String(h)} onClick={() => set("practice", String(h))}>{h === 0 ? "休み" : h + "時間"}</button>)}
        </div>
        <textarea className="input" placeholder="気になること・指導者に伝えたいこと（任意）" value={rec.memo || ""} onChange={e => set("memo", e.target.value)} />
      </div>

      {miss && (
        <Sheet title="まだ入っていない項目があります" onClose={() => setMiss(null)}>
          <div className="miss-list">
            {miss.map(m => (
              <button key={m.id + m.t} className="miss" onClick={() => goTo(m.id)}>
                <b>⚠️ {m.t}</b><span>{m.why}</span><span className="go">入れる ›</span>
              </button>
            ))}
          </div>
          {!pos(rec.weight) && <div className="small muted" style={{ margin: "10px 2px" }}>体重は毎朝トイレの後に測ろう。どうしても測れない日は「このまま保存する」でOK。</div>}
          <button className="btn block" style={{ marginTop: 12 }} onClick={() => goTo(miss[0].id)}>戻って入れる</button>
          {pos(rec.weight) || pos(rec.sleep)
            ? <button className="btn block ghost" style={{ marginTop: 8 }} onClick={doSave}>このまま保存する</button>
            : <div className="small" style={{ marginTop: 10, fontWeight: 800, color: "var(--red)" }}>体重か睡眠のどちらかは入れてから保存してください。</div>}
        </Sheet>
      )}

      <div className="sticky-save"><div className="in">
        <button className="btn block gold" disabled={busy} onClick={save} style={{ boxShadow: "0 6px 18px rgba(0,0,0,.18)" }}>
          {busy ? "保存中…" : existing?.saved ? "上書きして保存" : `${date === today ? "今日" : mdw(date)}の記録を保存`}
        </button>
        <button className="link small" style={{ display: "block", margin: "8px auto 0" }} onClick={() => back(`/p/${athlete.id}`)}>保存しないで戻る（入力は端末に残ります）</button>
      </div></div>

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
