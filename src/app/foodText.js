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
// 「鮭おにぎり」「おにぎり鮭」のような言い方
const ONIGIRI = { "シャケ": ["鮭", "しゃけ", "さけ", "シャケ"], "梅": ["梅", "うめ"], "ツナマヨ": ["ツナマヨ", "ツナ", "つな"], "昆布": ["昆布", "こんぶ"], "明太子": ["明太子", "めんたいこ", "明太"], "唐揚げ": ["唐揚げ", "からあげ"] };
for (const [k, ws] of Object.entries(ONIGIRI)) for (const w of ws) { ALIAS[w + "おにぎり"] = `おにぎり（${k}）`; ALIAS["おにぎり" + w] = `おにぎり（${k}）`; }
// サプリメントの言い方
Object.assign(ALIAS, {
  "ホエイ": "ホエイプロテイン（水）", "ホエイプロテイン": "ホエイプロテイン（水）", "プロテイン水": "ホエイプロテイン（水）", "プロテイン（水）": "ホエイプロテイン（水）",
  "プロテイン牛乳": "ホエイプロテイン（牛乳）", "プロテイン（牛乳）": "ホエイプロテイン（牛乳）", "牛乳プロテイン": "ホエイプロテイン（牛乳）", "プロテイン2杯": "ホエイプロテイン（2杯分）",
  "ソイ": "ソイプロテイン", "ザバス": "ザバス ホエイプロテイン", "サバス": "ザバス ホエイプロテイン", "SAVAS": "ザバス ホエイプロテイン", "マイプロ": "マイプロテイン Impact", "マイプロテイン": "マイプロテイン Impact",
  "ビーレジェンド": "ビーレジェンド プロテイン", "ゴールドスタンダード": "ホエイプロテイン（水）", "エクスプロージョン": "ホエイプロテイン（水）",
  "ミルクプロテイン": "ザバス ミルクプロテイン", "ザバスミルクプロテイン": "ザバス ミルクプロテイン", "プロテインドリンク": "ザバス ミルクプロテイン",
  "ゲイナー": "ウエイトゲイナー（水）", "ウエイトゲイナー": "ウエイトゲイナー（水）", "ウェイトゲイナー": "ウエイトゲイナー（水）", "ウエイトアップ": "ウエイトゲイナー（水）", "ウェイトアップ": "ウエイトゲイナー（水）",
  "ザバスウェイトアップ": "ウエイトゲイナー（水）", "ザバスウエイトアップ": "ウエイトゲイナー（水）", "マックスロード": "ウエイトゲイナー（水）", "DNSウエイト": "ウエイトゲイナー（水）",
  "鉄": "鉄分サプリ", "鉄分": "鉄分サプリ", "鉄剤": "鉄分サプリ", "ヘム鉄": "鉄分サプリ", "ビタミン": "マルチビタミン", "ビタミンC": "ビタミンCサプリ", "ビタミンD": "ビタミンDサプリ", "ビタミンB": "ビタミンB群サプリ",
  "カルシウム": "カルシウムサプリ", "亜鉛": "亜鉛サプリ", "マグネシウム": "マグネシウムサプリ", "ミネラル": "マルチミネラル",
  "フィッシュオイル": "オメガ3（フィッシュオイル）", "オメガ3": "オメガ3（フィッシュオイル）", "DHA": "オメガ3（フィッシュオイル）", "EPA": "オメガ3（フィッシュオイル）", "コラーゲン": "コラーゲンサプリ",
  "アミノ": "アミノバイタル", "アミノバイタルプロ": "アミノバイタル プロ", "アミノプロ": "アミノバイタル プロ", "アミノバイタルゴールド": "アミノバイタル ゴールド",
  "インゼリープロテイン": "inゼリー プロテイン", "プロテインゼリー": "inゼリー プロテイン", "1本満足バー": "1本満足バー プロテイン", "一本満足バー": "1本満足バー プロテイン", "シックスパック": "SIXPACK プロテインバー",
  "塩タブ": "塩タブレット", "塩分タブレット": "塩タブレット", "OS-1": "経口補水液", "OS": "経口補水液", "inゼリー": "inゼリー エネルギー（ウイダー）", "OS1": "経口補水液", "オーエスワン": "経口補水液", "マルトデキストリン": "マルトデキストリン", "クレアチン": "クレアチン",
});
// 2026/12 追加：言い方の違い
Object.assign(ALIAS, {
  "たくわん": "たくあん", "沢庵": "たくあん", "柴漬け": "しば漬け", "しばづけ": "しば漬け", "らっきょう": "らっきょう（甘酢漬け）", "らっきょ": "らっきょう（甘酢漬け）",
  "漬物": "漬物（盛り合わせ）", "つけもの": "漬物（盛り合わせ）", "お新香": "漬物（盛り合わせ）", "おしんこ": "漬物（盛り合わせ）", "白菜キムチ": "キムチ",
  "もずく": "もずく酢", "海苔": "焼き海苔", "のり": "焼き海苔", "味のり": "味付け海苔", "味付けのり": "味付け海苔", "あおのり": "青のり",
  "味玉": "味付け玉子（味玉）", "煮卵": "味付け玉子（味玉）", "煮たまご": "味付け玉子（味玉）", "味付け卵": "味付け玉子（味玉）",
  "マヨ": "マヨネーズ", "ドレッシング": "ドレッシング（ごま）", "ごまドレ": "ドレッシング（ごま）", "和風ドレッシング": "ドレッシング（和風）", "ジャム": "ジャム（いちご）", "いちごジャム": "ジャム（いちご）",
  "カルビ丼": "牛カルビ丼", "焼売": "シュウマイ", "しゅうまい": "シュウマイ", "青椒肉絲": "チンジャオロース", "チンジャオ": "チンジャオロース",
  "照り焼き": "鶏の照り焼き", "照り焼きチキン": "鶏の照り焼き", "チキン照り焼き": "鶏の照り焼き", "てりやきチキン": "鶏の照り焼き",
  "ホルモン": "ホルモン焼き", "肉団子": "肉団子（甘酢あん）", "肉だんご": "肉団子（甘酢あん）", "ミートボール": "ミートボール",
  "白身魚のフライ": "白身魚フライ", "魚のフライ": "白身魚フライ", "白身フライ": "白身魚フライ", "フィッシュフライ": "白身魚フライ",
  "焼き鮭": "鮭の塩焼き", "焼鮭": "鮭の塩焼き", "鮭塩焼き": "鮭の塩焼き", "塩鮭": "鮭の塩焼き", "さば塩焼き": "サバの塩焼き", "鯖の塩焼き": "サバの塩焼き", "鯖塩": "サバの塩焼き",
  "餅": "餅（切り餅）", "お餅": "餅（切り餅）", "もち": "餅（切り餅）", "おもち": "餅（切り餅）", "切り餅": "餅（切り餅）", "雑煮": "お雑煮", "きな粉餅": "きなこ餅", "安倍川餅": "きなこ餅",
  "カニクリームスープ": "クリームスープ", "二郎系": "二郎系ラーメン", "二郎": "二郎系ラーメン", "ラーメン二郎": "二郎系ラーメン", "蒙古タンメン": "蒙古タンメン（カップ）", "中本": "蒙古タンメン（カップ）",
  "冷麦": "そうめん（冷やし・茹で）", "ひやむぎ": "そうめん（冷やし・茹で）", "焼きうどん": "焼うどん", "塩焼きそば": "焼きそば（塩）", "明太子パスタ": "パスタ（たらこ）", "明太パスタ": "パスタ（たらこ）", "たらこパスタ": "パスタ（たらこ）",
  "カップヌードル": "カップラーメン", "カップ麺": "カップラーメン", "どん兵衛": "カップうどん（きつね）", "赤いきつね": "カップうどん（きつね）", "カップうどん": "カップうどん（きつね）", "緑のたぬき": "カップそば（天ぷら）", "カップそば": "カップそば（天ぷら）",
  "ペヤング": "カップ焼きそば", "UFO": "カップ焼きそば", "日清焼そばUFO": "カップ焼きそば", "一平ちゃん": "カップ焼きそば",
  "太巻き": "巻き寿司", "たまごサンド": "サンドイッチ（たまご）", "卵サンド": "サンドイッチ（たまご）", "ハムサンド": "サンドイッチ（ハム）", "ツナサンド": "サンドイッチ（ツナ）",
  "からあげ定食": "唐揚げ定食", "唐揚定食": "唐揚げ定食", "低脂肪乳": "低脂肪牛乳",
  "ゼリー飲料": "inゼリー エネルギー（ウイダー）", "ウイダーインゼリー": "inゼリー エネルギー（ウイダー）", "ウィダーインゼリー": "inゼリー エネルギー（ウイダー）", "インゼリー": "inゼリー エネルギー（ウイダー）",
  "もも": "桃", "なし": "梨", "オレンジ": "オレンジ（果物）", "カロリーメイト": "カロリーメイト（ブロック）", "ほしいも": "干し芋", "焼きいも": "焼き芋", "やきいも": "焼き芋", "さつまいも": "焼き芋", "ふかし芋": "焼き芋",
  "天ぷらうどん": "うどん（天ぷら）", "ざるそば": "そば（もり・ざる）", "もりそば": "そば（もり・ざる）", "しらす丼": "しらす丼", "とうもろこし": "とうもろこし（ゆで）", "トウモロコシ": "とうもろこし（ゆで）", "にんじん": "にんじん（ゆで）", "ピーマン": "ピーマンと牛肉の炒め物", "じゃが": "じゃがいもの煮物", "タン": "焼き肉（タン）", "チー牛": "チーズ牛丼", "うなぎ": "うなぎの蒲焼", "鰻": "うなぎの蒲焼", "うなぎ蒲焼": "うなぎの蒲焼", "寿司": "寿司（1貫）", "お寿司": "寿司（1貫）", "すし": "寿司（1貫）", "回転寿司": "寿司（1貫）", "コンソメスープ": "スープ（コンソメ）", "コンソメ": "スープ（コンソメ）", "ウィンナー": "ウインナー", "ウインナ": "ウインナー", "豚トロ": "豚トロ（焼き）", "アメドック": "アメリカンドッグ", "アメリカンドック": "アメリカンドッグ", "豚汁定食": "豚汁", "ソースカツ": "とんかつ", "カツ": "とんかつ", "かつ": "とんかつ", "ロースカツ": "とんかつ", "トンカツ": "とんかつ", "牛タン": "焼き肉（タン）", "人参": "にんじん（ゆで）",
});
Object.assign(ALIAS, { "揚げ豆腐": "厚揚げ", "あげどうふ": "厚揚げ", "焼肉丼": "焼き肉丼", "焼き肉丼": "焼き肉丼", "焼肉炒め": "肉野菜炒め", "焼き肉炒め": "肉野菜炒め", "からあげ": "唐揚げ（3個）" });
const ALIAS_N = Object.fromEntries(Object.entries(ALIAS).filter(([, v]) => BY_NAME[v]).map(([k, v]) => [norm(k), v]));

// ご飯の量の言い方
const RICE = [[/(特盛|とくもり)/, "ご飯（特盛）"], [/(大盛|おおもり|大もり)/, "ご飯（大盛）"], [/(小盛|少なめ|すくなめ|こもり)/, "ご飯（小盛）"]];
const RICE_WORD = /(ご飯|ごはん|白米|ライス|米|めし)/;

const NUM = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "半": 0.5 };
// 量を取り出す：「2個」「×2」「2杯」「おかわり」「半分」
function takeQty(t) {
  let q = 1, s = t, cnt = false;
  const m = s.match(/(?:[x×*]\s*(\d+(?:\.\d+)?))\s*$/) || s.match(/(\d+(?:\.\d+)?)\s*(?:個|杯|枚|本|皿|切れ|切|パック|袋|缶|貫|人前|膳|つ|玉|ぱい|はい)?\s*$/);
  if (m) { q = parseFloat(m[1]); cnt = /[個つ]\s*$/.test(m[0]); s = s.slice(0, m.index); }
  else {
    const k = s.match(/([一二三四五六七八九十])\s*(?:個|杯|枚|本|皿|切れ|パック|袋|缶|貫|人前|膳|つ|玉)\s*$/);
    if (k) { q = NUM[k[1]]; cnt = /[個つ]\s*$/.test(k[0]); s = s.slice(0, k.index); }
  }
  if (/半分|はんぶん/.test(s)) { q *= 0.5; s = s.replace(/半分|はんぶん/, ""); }
  if (/おかわり|お代わり/.test(s)) { q = Math.max(q, 2); s = s.replace(/おかわり|お代わり/, ""); }
  return { q: q > 0 && q < 20 ? q : 1, s: s.trim(), cnt };
}

function bigrams(s) { const o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); if (s.length === 1) o.add(s); return o; }
function similar(t, n) { if (!t) return []; const A = bigrams(t); return DB.map(f => { const B = bigrams(f.key); let c = 0; A.forEach(x => B.has(x) && c++); return [c / Math.max(A.size, 1), f]; }).filter(([c]) => c > 0).sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length).slice(0, n).map(([, f]) => f); }

// 1語を食品に
export function matchFood(raw) {
  let { q, s, cnt } = takeQty(raw);
  const t = norm(s);
  if (!t) return null;
  let f = null;
  if (LEARN[t]) { const L = LEARN[t].food; return { raw: raw.trim(), q, pieces: 0, food: BY_NAME[L.n] || L, cands: [], exact: true }; }
  // ご飯だけ＋量の言葉（「ご飯大盛り」「とくもりごはん」）のときだけご飯の量にする
  const riceOnly = norm(s.replace(/(特盛|とくもり|大盛|おおもり|大もり|小盛|少なめ|すくなめ|こもり|並盛|り)/g, ""));
  if (RICE_WORD.test(s) && ["ご飯", "ごはん", "白米", "ライス", "米", "めし"].map(norm).includes(riceOnly)) { const r = RICE.find(([re]) => re.test(s)); if (r) f = BY_NAME[r[1]]; }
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
  const exact = !!f;
  // 「唐揚げ2個」「餃子3個」：1人前がN個の料理は個数で割る
  const perN = f => { const m = (f.n + " " + (f.unit || "")).match(/(\d+)個/); return m ? parseInt(m[1]) : 1; };
  if (!f) { const c = DB.filter(x => x.key.startsWith(t)); if (c.length) f = c.sort((a, b) => a.n.length - b.n.length)[0]; }
  if (!f) { const c = DB.filter(x => x.key.includes(t)); if (c.length) f = c.sort((a, b) => a.n.length - b.n.length)[0]; }
  if (!f && t.length >= 2) { const c = DB.filter(x => x.core.length >= 3 && t.includes(x.core)); if (c.length) f = c.sort((a, b) => b.core.length - a.core.length)[0]; }
  // 候補（違うときに選び直す用）
  const pool = [...DB.filter(x => x.key.includes(t) || (x.core.length >= 3 && t.includes(x.core))), ...similar(t, 6)];
  const seen = new Set(f ? [f.n] : []); const cands = [];
  for (const x of pool) { if (!seen.has(x.n)) { seen.add(x.n); cands.push(x.n); } if (cands.length >= 5) break; }
  let pieces = 0;
  if (f && cnt) { const n = perN(BY_NAME[f.n] || f); if (n > 1) { pieces = q; q = Math.round(q / n * 100) / 100; } }
  return { raw: raw.trim(), q, pieces, food: f ? (BY_NAME[f.n] || f) : null, cands, exact };
}

export const splitText = text => String(text || "").split(/[、,，\n\/／+＋]|\s{1,}|　/).map(s => s.trim()).filter(Boolean);

// ---- 覚えた言葉（指導者が決めたもの・2人以上の選手が同じに直したもの） ----
let LEARN = {};
export let learnedVersion = 0; // 覚えた言葉が変わったら増える（記録の読み直しの目印）
export function setLearned(rows) {
  learnedVersion++;
  const L = {};
  for (const r of rows || []) {
    const w = norm(r.word); if (!w) continue;
    if (r.food && BY_NAME[r.food]) L[w] = { food: BY_NAME[r.food] };
    else if (r.kcal > 0) L[w] = { food: { n: r.label || r.word, unit: "1人前", k: r.kcal, learned: true } };
  }
  LEARN = L;
  Object.keys(L).forEach(w => TERMS.add(w));
}
export const learnedFood = w => LEARN[norm(w)]?.food || null;

// スペースなしで続けて書いたもの（例「唐揚げ2個ハンバーグご飯大盛り」）を品目ごとに分ける
const TERMS = new Set([...Object.keys(ALIAS_N), ...DB.map(x => x.key), ...DB.filter(x => x.core.length >= 2).map(x => x.core)]);
const QTY_AFTER = /^\s*(?:[x×*]\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:個|杯|枚|本|皿|切れ|切|パック|袋|缶|貫|人前|膳|つ|玉)?|[一二三四五六七八九十]\s*(?:個|杯|枚|本|皿|切れ|パック|袋|缶|貫|人前|膳|つ|玉)|半分|はんぶん)/;
const SIZE_AFTER = /^\s*(?:特盛り?|とくもり|大盛り?|おおもり|大もり|小盛り?|こもり|少なめ|すくなめ|並盛り?|おかわり|お代わり)/;
export function segment(w) {
  const s = String(w).normalize("NFKC"), out = [];
  let i = 0, junk = "";
  const flush = () => { if (norm(junk).length >= 2) out.push({ w: junk.trim(), unknown: true }); junk = ""; };
  while (i < s.length) {
    let L = 0;
    for (let l = Math.min(14, s.length - i); l >= 1; l--) { const t = norm(s.slice(i, i + l)); if (t && TERMS.has(t) && (t.length >= 2 || l === s.length - i)) { L = l; break; } }
    if (!L) { junk += s[i]; i++; continue; }
    flush();
    let piece = s.slice(i, i + L); i += L;
    if (/盛$/.test(piece) && s[i] === "り") { piece += "り"; i++; }
    for (let k = 0; k < 2; k++) { const m = s.slice(i).match(SIZE_AFTER) || s.slice(i).match(QTY_AFTER); if (m && m[0].trim()) { piece += m[0]; i += m[0].length; } }
    out.push({ w: piece.trim() });
  }
  flush();
  return out;
}
function words(text, keep = {}) {
  const out = [];
  for (const w of splitText(text)) {
    if (IGNORE.has(norm(w))) continue;
    if (keep[norm(w)] != null) { out.push(w); continue; } // 選手が選び直した・kcalを入れた語はそのまま
    const m = matchFood(w);
    if (m && m.food && m.exact) { out.push(w); continue; }
    // 見つからない語、または長い語（6文字以上）で2品以上がはっきり読めるときだけ分ける
    const found = !!(m && m.food);
    if (norm(w).length >= (found ? 6 : 3)) {
      const seg = segment(w).filter(x => !IGNORE.has(norm(x.w)));
      const hit = seg.filter(x => !x.unknown && matchFood(x.w)?.exact);
      if (hit.length >= 2 || (!found && hit.length >= 1 && hit.length === seg.length)) { seg.forEach(x => out.push(x.unknown ? { w: x.w, unknown: true } : x.w)); continue; }
    }
    out.push(w);
  }
  return out;
}

// 文章 → 品目（pick：選び直した食品、manual：自分で入れたkcal）
const IGNORE = new Set(["水", "お水", "みず", "お茶", "おちゃ", "麦茶", "むぎちゃ", "マック", "マクド", "マクドナルド", "コンビニ", "セブン", "ファミマ", "ローソン", "吉野家", "すき家", "松屋", "と", "あと", "など"].map(norm));
export function parseMeal(text, pick = {}, manual = {}) {
  return words(text, { ...manual, ...pick }).map(w0 => {
    const w = typeof w0 === "string" ? w0 : w0.w;
    const m = matchFood(w); if (!m) return null;
    if (typeof w0 !== "string" && w0.unknown) { m.food = null; }
    const key = norm(w);
    const chosen = pick[key] && BY_NAME[pick[key]] ? BY_NAME[pick[key]] : m.food;
    const mk0 = parseInt(manual[key]);
    // 読めなかった・あいまいだった語を選手が直したもの（学習に使う）。はっきり読めた語の選び直し（ご飯→大盛など）は使わない
    const unsure = !(m.food && m.exact);
    if (!pick[key] && mk0 > 0 && !(m.food && !m.food.learned && m.exact)) return { name: m.raw, unit: "", kcal: mk0, key, raw: m.raw, cands: m.cands, ...(unsure ? { fix: "kcal:" + mk0 } : {}) };
    if (chosen) {
      const k = Math.round(chosen.k * m.q);
      const fix = pick[key] && BY_NAME[pick[key]] && unsure ? pick[key] : null;
      return { ...(fix ? { fix } : {}), name: m.pieces ? `${chosen.n.replace(/（\d+個）/, "")}（${m.pieces}個）` : m.q !== 1 ? `${chosen.n}×${m.q}` : chosen.n, unit: chosen.unit, kcal: k, key, raw: m.raw, cands: m.cands.filter(c => c !== chosen.n), base: chosen.n };
    }
    const mk = parseInt(manual[key]);
    return { name: m.raw, unit: "", kcal: mk > 0 ? mk : 0, key, raw: m.raw, cands: m.cands, unknown: !(mk > 0), ...(mk > 0 ? { fix: "kcal:" + mk } : {}) };
  }).filter(Boolean);
}

// 打ち込んだ文章から品目を作り直す（読み取りが良くなったら、前に入れた記録にも反映される）
export function rebuildMeal(m) {
  if (!m || typeof m.menuText !== "string" || !m.menuText.trim() || !("manual" in m || "pick" in m)) return m;
  const parsed = parseMeal(m.menuText, m.pick || {}, m.manual || {});
  const items = parsed.map(p => ({ name: p.name, unit: p.unit, kcal: p.kcal, ...(p.base && p.base !== p.name ? { base: p.base } : {}), ...(p.unknown ? { unknown: true } : {}), ...(p.fix ? { fix: p.fix } : {}), key: p.key, w: p.raw }));
  const k = items.reduce((t, i) => t + (i.kcal || 0), 0);
  return { ...m, items, kcal: items.length ? String(k) : "", note: items.map(i => `${i.name} ${i.kcal}kcal`).join(" / ") };
}
