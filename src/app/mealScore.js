// 食事の評価：カロリーと栄養素（たんぱく質・炭水化物・脂質・カルシウム・鉄・食物繊維・ビタミンC）
// 栄養素は食品リストの値（日本食品標準成分表2020年版（八訂）から引用・料理は推定）を使う
import { FOOD_DB } from "./foods.js";

const BY = Object.fromEntries(FOOD_DB.map(f => [f.n, f]));
export const NUTS = [
  { k: "kcal", label: "エネルギー", unit: "kcal", d: 0 },
  { k: "p", label: "たんぱく質", unit: "g", d: 0 },
  { k: "c", label: "炭水化物", unit: "g", d: 0 },
  { k: "fatpct", label: "脂質", unit: "%", d: 0 },
  { k: "ca", label: "カルシウム", unit: "mg", d: 0 },
  { k: "fe", label: "鉄", unit: "mg", d: 1 },
  { k: "fib", label: "食物繊維", unit: "g", d: 0 },
  { k: "vc", label: "ビタミンC", unit: "mg", d: 0 },
];

// 1品の栄養。量は記録されたkcalに比例させる（「×2」や手入力のkcalもそのまま反映）
export function itemNut(it) {
  const raw = String(it.name || "");
  const f = BY[it.base] || BY[raw.replace(/×[\d.]+$/, "")];
  const kcal = parseFloat(it.kcal) || 0;
  if (!f || f.p == null) return { kcal, p: 0, f: 0, c: 0, fib: 0, ca: 0, fe: 0, vc: 0, unknown: kcal > 0 };
  const r = f.k ? kcal / f.k : 1;
  return { kcal, p: f.p * r, f: f.f * r, c: f.c * r, fib: f.fib * r, ca: f.ca * r, fe: f.fe * r, vc: f.vc * r };
}
export function sumNut(items) {
  const t = { kcal: 0, p: 0, f: 0, c: 0, fib: 0, ca: 0, fe: 0, vc: 0, unknownKcal: 0 };
  (items || []).forEach(i => { const n = itemNut(i); ["kcal", "p", "f", "c", "fib", "ca", "fe", "vc"].forEach(k => (t[k] += n[k])); if (n.unknown) t.unknownKcal += n.kcal; });
  t.fatpct = t.kcal ? (t.f * 9) / t.kcal * 100 : 0;
  return t;
}

// 1日の目標
// たんぱく質：体重×2.0g（増量）／1.6g（維持・減量）… ISSN（1.4〜2.0g/kg/日）の範囲内
// 炭水化物：体重×6g（練習量の多い時期の目安）／脂質：エネルギーの20〜30%
// カルシウム800mg・鉄9.0mg・食物繊維19g以上・ビタミンC100mg … 日本人の食事摂取基準（15〜17歳男性）
export function dayTargets(bw, kcalTarget, goal = "bulk") {
  return { kcal: kcalTarget, p: Math.round(bw * (goal === "bulk" ? 2.0 : 1.6)), c: Math.round(bw * 6), fatpct: [20, 30], ca: 800, fe: 9.0, fib: 19, vc: 100 };
}
// 1食（朝・昼・夜）の目標：1日の約4分の1。たんぱく質は1回20g以上（ISSN：1回20〜40g）
export function mealTargets(T) {
  return { kcal: Math.round(T.kcal * 0.25 / 50) * 50, p: Math.max(20, Math.round(T.p / 4)), c: Math.round(T.c / 4), fatpct: T.fatpct, ca: Math.round(T.ca / 4), fe: Math.round(T.fe / 4 * 10) / 10, fib: Math.round(T.fib / 4), vc: Math.round(T.vc / 4) };
}
// 目標に対する割合（脂質は20〜30%に入っていれば1、外れるほど下がる）
export function ratio(k, v, T) {
  if (k === "fatpct") { const [a, b] = T.fatpct; if (!v) return 0; return v < a ? v / a : v > b ? Math.max(0, 1 - (v - b) / b) : 1; }
  return T[k] ? v / T[k] : 0;
}
// 配点：エネルギー25・たんぱく質25・炭水化物15・脂質10・カルシウム7・鉄7・食物繊維6・ビタミンC5（計100）
const W = { kcal: 25, p: 25, c: 15, fatpct: 10, ca: 7, fe: 7, fib: 6, vc: 5 };
const cap = x => Math.max(0, Math.min(1, x));
export function scoreNut(t, T) {
  let s = 0; Object.entries(W).forEach(([k, w]) => (s += cap(ratio(k, t[k], T)) * w));
  return Math.round(s);
}
export function notesFor(t, T, meal) {
  const n = [];
  if (t.p < T.p * 0.8) n.push(`たんぱく質${Math.round(t.p)}g（目標${T.p}g${meal ? "以上" : ""}）`);
  if (t.kcal < T.kcal * 0.8) n.push(`カロリー${Math.round(t.kcal)}kcal（目標${T.kcal}）`);
  if (t.c < T.c * 0.7) n.push(`炭水化物${Math.round(t.c)}g（目標${T.c}g）`);
  if (t.fatpct > 35) n.push(`脂質が多い（${Math.round(t.fatpct)}%）`);
  if (t.ca < T.ca * 0.6) n.push(`カルシウム不足（${Math.round(t.ca)}mg）`);
  if (t.fe < T.fe * 0.6) n.push(`鉄不足（${t.fe.toFixed(1)}mg）`);
  if (t.fib < T.fib * 0.6) n.push(`野菜不足（食物繊維${Math.round(t.fib)}g）`);
  if (t.vc < T.vc * 0.5) n.push(`ビタミンC不足（${Math.round(t.vc)}mg）`);
  return n;
}
// 増量の選手：カロリーが足りないと大きく減点（目標比）
export function kcalPenalty(kcal, target) {
  if (!(target > 0)) return 0;
  const r = kcal / target;
  return r >= 0.95 ? 0 : r >= 0.85 ? 10 : r >= 0.7 ? 20 : r >= 0.55 ? 30 : 40;
}
export const grade = s => (s == null ? "-" : s >= 85 ? "S" : s >= 70 ? "A" : s >= 55 ? "B" : s >= 40 ? "C" : "D");
export const GRADE_COLOR = { S: "#1e9e5a", A: "#6aa84f", B: "#d4a20f", C: "#e07b1f", D: "#d63a2f", "-": "#b8b4a8" };
