// 打ち込んだ文章（例：「ご飯大盛、唐揚げ、味噌汁」）を食品リストと照らしてカロリーを出す
import { FOOD_DB } from "./foods.js";

const kata2hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const norm = s => kata2hira(String(s || "").normalize("NFKC").toLowerCase()).replace(/[()（）\s・「」、。,.\-ー〜~／/]/g, "");

const DB = FOOD_DB.map(f => ({ ...f, key: norm(f.n), core: norm(f.n.replace(/（.*?）|\(.*?\)/g, "")) }));
const BY_NAME = Object.fromEntries(FOOD_DB.map(f => [f.n, f]));

// よく使う言い方 → リストの名前
const ALIAS = {
  "ご飯": "ご飯（白米）", "ごはん": "ご飯（白米）", "白米": "ご飯（白米）", "米": "ご飯（白米）", "ライス": "ご飯（白米）", "めし": "ご飯（白米）",
  "唐揚げ": "唐揚げ（3個）", "からあげ": "唐揚げ（3個）", "から揚げ": "唐揚げ（3個）",
  "おにぎり": "おにぎり（シャケ）", "おむすび": "おにぎり（シャケ）",
  "パン": "食パン（6枚切）", "食パン": "食パン（6枚切）", "トースト": "トースト（バター）",
  "卵": "ゆで卵", "たまご": "ゆで卵", "玉子": "ゆで卵", "ゆでたまご": "ゆで卵",
  "みそしる": "味噌汁", "みそ汁": "味噌汁", "味噌汁": "味噌汁",
  "バナナ": "バナナ（1本）", "ヨーグルト": "ヨーグルト（加糖）", "サラダ": "野菜サラダ", "やさい": "野菜サラダ", "野菜": "野菜サラダ",
  "プロテイン": "ホエイプロテイン（水）", "ぷろていん": "ホエイプロテイン（水）",
  "焼き魚": "鮭の塩焼き", "鮭": "鮭の塩焼き", "さけ": "鮭の塩焼き", "しゃけ": "鮭の塩焼き",
  "生姜焼き": "豚の生姜焼き", "しょうが焼き": "豚の生姜焼き",
  "カレー": "カレーライス（普通盛）", "カレーライス": "カレーライス（普通盛）",
  "うどん": "うどん（かけ）", "そば": "かけそば", "パスタ": "パスタ（ゆで）", "スパゲッティ": "パスタ（ゆで）",
  "餃子": "焼き餃子", "ぎょうざ": "焼き餃子", "ハンバーグ": "ハンバーグ（デミグラス）", "ステーキ": "ステーキ（サーロイン）",
  "焼肉": "焼き肉（カルビ）", "焼き肉": "焼き肉（カルビ）", "牛丼": "牛丼（並）", "豆腐": "冷奴", "チーズ": "チーズ（スライス）",
  "ゼリー": "inゼリー エネルギー（ウイダー）", "ウイダー": "inゼリー エネルギー（ウイダー）", "サラダチキン": "サラダチキン（プレーン）",
  "肉": "肉野菜炒め", "鶏肉": "鶏もも肉（皮あり）", "チキン": "鶏の照り焼き", "お菓子": "ポテトチップス", "ポテト": "フライドポテト", "フライドポテト": "フライドポテト", "弁当": "コンビニ 幕の内弁当", "コンビニ弁当": "コンビニ 幕の内弁当", "定食": "焼き魚定食", "ジュース": "オレンジジュース",
};
const ALIAS_N = Object.fromEntries(Object.entries(ALIAS).filter(([, v]) => BY_NAME[v]).map(([k, v]) => [norm(k), v]));

// ご飯の量の言い方
const RICE = [[/(特盛|とくもり)/, "ご飯（特盛）"], [/(大盛|おおもり|大もり)/, "ご飯（大盛）"], [/(小盛|少なめ|すくなめ|こもり)/, "ご飯（小盛）"]];
const RICE_WORD = /(ご飯|ごはん|白米|ライス|米|めし)/;

const NUM = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "半": 0.5 };
// 量を取り出す：「2個」「×2」「2杯」「おかわり」「半分」
function takeQty(t) {
  let q = 1, s = t;
  const m = s.match(/(?:[x×*]\s*(\d+(?:\.\d+)?))\s*$/) || s.match(/(\d+(?:\.\d+)?)\s*(?:個|杯|枚|本|皿|切れ|切|パック|袋|缶|貫|人前|膳|つ|玉|ぱい|はい)?\s*$/);
  if (m) { q = parseFloat(m[1]); s = s.slice(0, m.index); }
  else {
    const k = s.match(/([一二三四五])\s*(?:個|杯|枚|本|皿|切れ|パック|袋|缶|貫|人前|膳|つ|玉)\s*$/);
    if (k) { q = NUM[k[1]]; s = s.slice(0, k.index); }
  }
  if (/半分|はんぶん/.test(s)) { q *= 0.5; s = s.replace(/半分|はんぶん/, ""); }
  if (/おかわり|お代わり/.test(s)) { q = Math.max(q, 2); s = s.replace(/おかわり|お代わり/, ""); }
  return { q: q > 0 && q < 20 ? q : 1, s: s.trim() };
}

function bigrams(s) { const o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); if (s.length === 1) o.add(s); return o; }
function similar(t, n) { if (!t) return []; const A = bigrams(t); return DB.map(f => { const B = bigrams(f.key); let c = 0; A.forEach(x => B.has(x) && c++); return [c / Math.max(A.size, 1), f]; }).filter(([c]) => c > 0).sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length).slice(0, n).map(([, f]) => f); }

// 1語を食品に
export function matchFood(raw) {
  const { q, s } = takeQty(raw);
  const t = norm(s);
  if (!t) return null;
  let f = null;
  if (RICE_WORD.test(s)) { const r = RICE.find(([re]) => re.test(s)); if (r) f = BY_NAME[r[1]]; }
  if (!f && ALIAS_N[t]) f = BY_NAME[ALIAS_N[t]];
  // 「カレー大盛」「牛丼特盛」など：量の言葉つきの名前を探す
  const sz = s.match(/(特盛|大盛|並盛|並|小盛)/);
  if (!f && sz) {
    const base = norm(s.replace(/(特盛|大盛|並盛|並|小盛)り?/, "")), w = norm(sz[1]);
    const ab = ALIAS_N[base] ? norm(BY_NAME[ALIAS_N[base]].n.replace(/（.*?）/g, "")) : base;
    const c = DB.filter(x => (x.key.includes(base) || x.key.includes(ab)) && x.key.includes(w));
    if (c.length) f = c.sort((a, b) => a.n.length - b.n.length)[0];
  }
  if (!f) f = DB.find(x => x.key === t) || DB.find(x => x.core === t);
  if (!f) { const c = DB.filter(x => x.key.startsWith(t)); if (c.length) f = c.sort((a, b) => a.n.length - b.n.length)[0]; }
  if (!f) { const c = DB.filter(x => x.key.includes(t)); if (c.length) f = c.sort((a, b) => a.n.length - b.n.length)[0]; }
  if (!f && t.length >= 2) { const c = DB.filter(x => x.core.length >= 3 && t.includes(x.core)); if (c.length) f = c.sort((a, b) => b.core.length - a.core.length)[0]; }
  // 候補（違うときに選び直す用）
  const pool = [...DB.filter(x => x.key.includes(t) || (x.core.length >= 3 && t.includes(x.core))), ...similar(t, 6)];
  const seen = new Set(f ? [f.n] : []); const cands = [];
  for (const x of pool) { if (!seen.has(x.n)) { seen.add(x.n); cands.push(x.n); } if (cands.length >= 5) break; }
  return { raw: raw.trim(), q, food: f ? (BY_NAME[f.n] || f) : null, cands };
}

export const splitText = text => String(text || "").split(/[、,，\n\/／+＋]|\s{1,}|　/).map(s => s.trim()).filter(Boolean);

// 文章 → 品目（pick：選び直した食品、manual：自分で入れたkcal）
const IGNORE = new Set(["マック", "マクド", "マクドナルド", "コンビニ", "セブン", "ファミマ", "ローソン", "吉野家", "すき家", "松屋", "と", "あと", "など"].map(norm));
export function parseMeal(text, pick = {}, manual = {}) {
  return splitText(text).filter(w => !IGNORE.has(norm(w))).map(w => {
    const m = matchFood(w); if (!m) return null;
    const key = norm(w);
    const chosen = pick[key] && BY_NAME[pick[key]] ? BY_NAME[pick[key]] : m.food;
    if (chosen) {
      const k = Math.round(chosen.k * m.q);
      return { name: m.q !== 1 ? `${chosen.n}×${m.q}` : chosen.n, unit: chosen.unit, kcal: k, key, raw: m.raw, cands: m.cands.filter(c => c !== chosen.n), base: chosen.n };
    }
    const mk = parseInt(manual[key]);
    return { name: m.raw, unit: "", kcal: mk > 0 ? mk : 0, key, raw: m.raw, cands: m.cands, unknown: !(mk > 0) };
  }).filter(Boolean);
}
