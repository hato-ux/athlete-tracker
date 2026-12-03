// 食事の点数とバランス（主食・主菜・副菜・乳製品・果物の5グループ）
// 食品リストにはカロリーしかないため、栄養は「どのグループをどれだけ食べたか」で見る
import { FOOD_DB } from "./foods.js";

const BY = Object.fromEntries(FOOD_DB.map(f => [f.n, f]));
export const GROUPS = [
  { k: "staple", label: "主食", sub: "ご飯・パン・麺" },
  { k: "main", label: "主菜", sub: "肉・魚・卵・大豆" },
  { k: "side", label: "副菜", sub: "野菜・汁物" },
  { k: "dairy", label: "乳製品", sub: "牛乳・ヨーグルト" },
  { k: "fruit", label: "果物", sub: "" },
];
const has = (n, words) => words.some(w => n.includes(w));
const COMBO_MAIN = ["丼", "定食", "カレー", "弁当", "バーガー", "サンド", "カツ", "牛めし", "ちゃんぽん", "チャーシュー", "肉うどん", "天ぷら", "ハヤシ", "ロコモコ", "ガパオ", "ビビンバ", "オムライス", "ドリア", "グラタン", "ピザ", "親子", "牛丼", "豚丼", "焼き肉", "チキン", "ツナ", "鮭", "明太", "ハム", "ベーコン", "たまご", "エッグ"];
const COMBO_SIDE = ["定食", "ちゃんぽん", "幕の内", "ビビンバ", "八宝", "中華丼", "野菜", "ちゃんこ", "鍋"];
const SWEET = ["菓子"];

// 1品 → グループごとの量（1＝1皿・1杯ぶん）
export function itemGroups(it) {
  const raw = String(it.name || "");
  const m = raw.match(/×([\d.]+)$/); const q = m ? parseFloat(m[1]) : 1;
  const n = raw.replace(/×[\d.]+$/, "");
  const f = BY[n];
  const g = { staple: 0, main: 0, side: 0, dairy: 0, fruit: 0, sweet: 0 };
  const cat = f?.cat || "";
  if (cat === "主食" || /おにぎり|ご飯|パン|うどん|そば|ラーメン|パスタ/.test(n) && !cat) {
    g.staple = 1; if (has(n, COMBO_MAIN)) g.main = 1; if (has(n, COMBO_SIDE)) g.side = 0.5;
  } else if (cat === "肉" || cat === "魚") {
    g.main = (f?.k ?? 150) >= 120 ? 1 : 0.5;
    if (/定食/.test(n)) { g.staple = 1; g.side = 1; }
    if (/鍋|野菜|炒め|煮|チャンプル/.test(n)) g.side = 0.5;
  } else if (cat === "副菜") {
    g.side = 1; if (/肉じゃが|筑前|豚汁|かに玉|ニラ玉|回鍋肉|ピーマンと牛肉|親子|卵とじ|ベーコンエッグ|豆腐|厚揚げ|がんも/.test(n)) g.main = 0.5;
    if (/唐揚げ/.test(n)) { g.side = 0; g.main = 1; }
  } else if (cat === "乳製品") {
    g.dairy = 1;
  } else if (cat === "果物") {
    g.fruit = 1;
  } else if (cat === "コンビニ" || cat === "ファスト") {
    if (/弁当/.test(n)) { g.staple = 1; g.main = 1; g.side = 0.5; }
    else if (/おにぎり|まん|うどん|そば|ラーメン|中華そば|炒飯|カレー|パン/.test(n)) { g.staple = 1; if (has(n, COMBO_MAIN) || /肉まん|ツナ/.test(n)) g.main = 0.5; }
    else if (/バーガー|マック|サブウェイ|サンド|牛丼|牛めし|カツカレー/.test(n)) { g.staple = 1; g.main = 1; }
    else if (/ロールケーキ|あんまん|ポテト/.test(n)) g.sweet = 1;
    else g.main = 1; // チキン・サラダチキン・唐揚げ・寿司など
  } else if (cat === "補食") {
    if (/プロテイン|ミルクプロテイン/.test(n)) g.main = 1;
    else if (/ゼリー|ようかん|餅|パン|ういろう|カーボ|饅頭|マルトデキストリン/.test(n)) g.staple = 0.5;
    else if (/バナナ/.test(n)) g.fruit = 1;
  } else if (cat === "菓子") {
    g.sweet = 1;
  } else if (cat === "飲物") {
    if (/コーラ（ゼロ）|茶|ブラック|炭酸水/.test(n)) {} else if (/ジュース|スムージー（フルーツ）/.test(n) && !/野菜|トマト/.test(n)) g.sweet = 0.5;
    else if (/野菜ジュース|トマト|スムージー（野菜）/.test(n)) g.side = 0.5;
    else if (/ラテ|カフェオレ|ココア|ヤクルト|プロテインドリンク/.test(n)) g.dairy = /プロテイン/.test(n) ? 0 : 0.5, g.main = /プロテイン/.test(n) ? 1 : 0;
    else g.sweet = 0.5;
  } else if (!f) {
    // リストにないもの：名前から推測
    if (/ご飯|ごはん|おにぎり|パン|麺|うどん|そば/.test(n)) g.staple = 1;
    else if (/肉|鶏|豚|牛|魚|卵|豆腐|納豆/.test(n)) g.main = 1;
    else if (/野菜|サラダ|汁|もずく|海藻|きのこ|おひたし|漬/.test(n)) g.side = 1;
    else if (/牛乳|ヨーグルト|チーズ/.test(n)) g.dairy = 1;
  }
  Object.keys(g).forEach(k => (g[k] *= q));
  return g;
}
export function mealGroups(items) {
  const t = { staple: 0, main: 0, side: 0, dairy: 0, fruit: 0, sweet: 0 };
  (items || []).forEach(i => { const g = itemGroups(i); Object.keys(t).forEach(k => (t[k] += g[k])); });
  return t;
}
const kcalOf = items => (items || []).reduce((s, i) => s + (parseFloat(i.kcal) || 0), 0);
const cap = x => Math.max(0, Math.min(1, x));

// 朝・昼・夜の1食（100点）：主食25・主菜30・副菜15・乳製品か果物10・量20
export function scoreMeal(items, kcalTarget) {
  const g = mealGroups(items), k = kcalOf(items);
  if (!(items || []).length) return { score: null, g, k, notes: [] };
  const parts = {
    staple: Math.round(cap(g.staple) * 25), main: Math.round(cap(g.main) * 30), side: Math.round(cap(g.side) * 15),
    extra: Math.round(cap(g.dairy + g.fruit) * 10), kcal: Math.round(cap(k / kcalTarget) * 20),
  };
  let score = Object.values(parts).reduce((a, b) => a + b, 0);
  if (g.sweet >= 1) score -= 5;
  const notes = [];
  if (g.staple < 1) notes.push("主食（ご飯など）が足りない");
  if (g.main < 0.5) notes.push("肉・魚・卵・大豆のおかずがない");
  else if (g.main < 1) notes.push("おかず（肉・魚・卵・大豆）が少なめ");
  if (g.side < 0.5) notes.push("野菜・汁物がない");
  if (k < kcalTarget * 0.7) notes.push(`量が少なめ（目安${kcalTarget}kcal）`);
  if (g.sweet >= 1) notes.push("お菓子・甘い飲み物が多い");
  return { score: Math.max(0, score), g, k, notes };
}

// 1日の目標（グループの量）
export const DAY_TARGET = { staple: 5, main: 4, side: 3, dairy: 2, fruit: 1 };
// 1日（100点）：5グループの量50・カロリー30・食べた回数20、お菓子が多いと減点
export function scoreDay(meals, snackItems, kcalTarget, eatTarget = 6) {
  const all = [...["morning", "lunch", "dinner"].flatMap(k => meals?.[k]?.items || []), ...(snackItems || [])];
  const g = mealGroups(all), k = kcalOf(all);
  const eats = ["morning", "lunch", "dinner"].filter(x => (meals?.[x]?.items || []).length).length + (snackItems?.length ? Math.min(3, Math.ceil(snackItems.length / 2)) : 0);
  if (!all.length) return { score: null, g, k, eats, notes: [] };
  const w = { staple: 12, main: 14, side: 10, dairy: 8, fruit: 6 };
  let gs = 0; Object.entries(w).forEach(([key, pts]) => (gs += cap(g[key] / DAY_TARGET[key]) * pts));
  let score = Math.round(gs + cap(k / kcalTarget) * 30 + cap(eats / eatTarget) * 20);
  if (g.sweet > 2) score -= Math.min(10, Math.round((g.sweet - 2) * 4));
  const notes = [];
  GROUPS.forEach(x => { if (g[x.k] < DAY_TARGET[x.k] * 0.6) notes.push(`${x.label}が足りない（${round1(g[x.k])}／目標${DAY_TARGET[x.k]}）`); });
  if (k < kcalTarget * 0.8) notes.push(`カロリーが目標の${Math.round(k / kcalTarget * 100)}%`);
  if (g.sweet > 2) notes.push("お菓子・甘い飲み物が多い");
  return { score: Math.max(0, score), g, k, eats, notes };
}
export const round1 = v => Math.round(v * 10) / 10;
export const grade = s => (s == null ? "-" : s >= 85 ? "S" : s >= 70 ? "A" : s >= 55 ? "B" : s >= 40 ? "C" : "D");
export const GRADE_COLOR = { S: "#1e9e5a", A: "#6aa84f", B: "#d4a20f", C: "#e07b1f", D: "#d63a2f", "-": "#b8b4a8" };
