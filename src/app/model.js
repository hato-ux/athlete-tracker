// 計算・判定のロジック（画面から切り離してまとめる）
import { rebuildMeal, learnedVersion } from "./foodText.js";

// ---------- 日付 ----------
export const pad2 = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const todayKey = () => ymd(new Date());
const AD = new Map(); // 日付の足し算は何度も同じ計算をするので覚えておく
export const addDays = (key, n) => {
  const k = key + "|" + n; let v = AD.get(k);
  if (v === undefined) { const [y, m, d] = key.split("-").map(Number); v = ymd(new Date(y, m - 1, d + n)); if (AD.size > 20000) AD.clear(); AD.set(k, v); }
  return v;
};
export const daysBetween = (a, b) => { const p = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 86400000); };
export const WD = ["日", "月", "火", "水", "木", "金", "土"];
export const md = key => { const [, m, d] = key.split("-").map(Number); return `${m}/${d}`; };
export const mdw = key => { const [y, m, d] = key.split("-").map(Number); return `${m}/${d}(${WD[new Date(y, m - 1, d).getDay()]})`; };
export const slash = key => key.replace(/-/g, "/");

// ---------- 学年（4月1日に繰り上がり、上限3年） ----------
export function schoolYear(d = new Date()) { return d.getFullYear() + (d.getMonth() >= 3 ? 0 : -1); }
export function gradeOf(a) {
  if (!a?.grade) return null;
  if (!a.grade_base_year) return a.grade;
  return Math.min(3, a.grade + (schoolYear() - a.grade_base_year));
}
export const GOALS = { bulk: { label: "増量", icon: "💪" }, maintain: { label: "維持", icon: "⚖️" }, cut: { label: "減量", icon: "🔥" } };
export const POSITIONS = ["投手", "捕手", "内野手", "外野手", "その他"];

// ---------- 記録（旧アプリと同じ形） ----------
export const MEALS = [
  { key: "morning", label: "朝ごはん", short: "朝" },
  { key: "lunch", label: "昼ごはん", short: "昼" },
  { key: "dinner", label: "夜ごはん", short: "夜" },
];
// 補食は snacks 配列に入れる（slotで区別。旧アプリの補食はslotなし）
export const SNACK_SLOTS = [
  { slot: "s1", label: "補食①（午前）", short: "補①" },
  { slot: "s2", label: "補食②（練習前）", short: "補②" },
  { slot: "s3", label: "補食③（練習後）", short: "補③" },
];
export const FATIGUE = [
  { v: 0, label: "絶好調", emoji: "💪", color: "#1e9e5a" },
  { v: 1, label: "良好", emoji: "😊", color: "#6aa84f" },
  { v: 2, label: "普通", emoji: "😐", color: "#d4a20f" },
  { v: 3, label: "疲れ気味", emoji: "😓", color: "#e07b1f" },
  { v: 4, label: "限界", emoji: "🆘", color: "#d63a2f" },
  { v: 5, label: "発熱・咳", emoji: "🤒", color: "#8e44ad" },
];
export const THROW = [
  { v: "game_ok", label: "制限なし", short: "制限なし", color: "#1e9e5a" },
  { v: "game_limit", label: "試合まで（球数制限）", short: "球数制限", color: "#6aa84f" },
  { v: "no_knock", label: "ノックまで", short: "ノックまで", color: "#d4a20f" },
  { v: "catch_only", label: "キャッチボールまで", short: "キャッチのみ", color: "#e07b1f" },
  { v: "no_throw", label: "ノースロー", short: "ノースロー", color: "#d63a2f" },
];
export const THROW_MAP = Object.fromEntries(THROW.map(t => [t.v, t]));
export const BODY_PARTS = [
  ["head", "頭"], ["neck", "首"], ["r_shoulder", "右肩"], ["l_shoulder", "左肩"], ["r_elbow", "右肘"], ["l_elbow", "左肘"],
  ["r_wrist", "右手首"], ["l_wrist", "左手首"], ["chest", "胸"], ["abdomen", "腹"], ["upper_back", "上背部"], ["lower_back", "腰"],
  ["r_hip", "右股関節"], ["l_hip", "左股関節"], ["r_hamstring", "右ハムスト"], ["l_hamstring", "左ハムスト"],
  ["r_knee", "右膝"], ["l_knee", "左膝"], ["r_calf", "右ふくらはぎ"], ["l_calf", "左ふくらはぎ"], ["r_ankle", "右足首"], ["l_ankle", "左足首"],
].map(([id, label]) => ({ id, label }));
export const PAIN_LEVELS = [
  { v: 0, label: "軽い", color: "#d4a20f" },
  { v: 1, label: "中程度", color: "#e07b1f" },
  { v: 2, label: "強い", color: "#d63a2f" },
  { v: 3, label: "激しい", color: "#8e0000" },
];

const emptyMeal = () => ({ menuText: "", kcal: "", note: "", items: [], img: null, busy: false });
export const emptyRecord = () => ({
  weight: "", sleep: "", fatigue: 2,
  meals: { morning: emptyMeal(), lunch: emptyMeal(), dinner: emptyMeal() },
  snacks: [], practice: "", memo: "", pain: [], throwingStatus: "", stamina: 50, saved: false,
});

// Supabaseの行 → 記録（個別の列を優先し、dataで補う）
// 同じ行は何度も読み直すので結果を覚えておく（覚えた言葉が変わったら作り直す）。
// 返す記録は共有なので書き換えないこと。書き換えるときは toRecordCopy を使う
const TR = new WeakMap();
export function toRecord(row) {
  if (!row) return null;
  const c = TR.get(row);
  if (c && c.v === learnedVersion) return c.rec;
  const rec = buildRecord(row);
  TR.set(row, { v: learnedVersion, rec });
  return rec;
}
export const toRecordCopy = row => (row ? JSON.parse(JSON.stringify(toRecord(row))) : null);
function buildRecord(row) {
  const base = row.data || {};
  const bm = row.meals || base.meals || {};
  return {
    ...emptyRecord(),
    ...base,
    weight: row.weight != null ? String(row.weight) : (base.weight || ""),
    sleep: row.sleep != null ? String(row.sleep) : (base.sleep || ""),
    fatigue: row.fatigue != null ? row.fatigue : (base.fatigue ?? 2),
    stamina: row.stamina != null ? row.stamina : (base.stamina ?? 50),
    meals: { morning: rebuildMeal(bm.morning) || emptyMeal(), lunch: rebuildMeal(bm.lunch) || emptyMeal(), dinner: rebuildMeal(bm.dinner) || emptyMeal() },
    snacks: (row.snacks || base.snacks || []).map(rebuildMeal),
    pain: row.pain || base.pain || [],
    throwingStatus: row.throwing_status || base.throwingStatus || "",
    memo: row.memo || base.memo || "",
    practice: row.practice ?? base.practice ?? "",
    saved: row.saved ?? base.saved ?? false,
    _kcal: row.kcal_total ?? null,
  };
}
export const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
export const pos = v => { const n = num(v); return n != null && n > 0 ? n : null; };
export function mealKcal(m) {
  if (!m) return 0;
  const k = parseFloat(m.kcal);
  if (isFinite(k) && k > 0) return k;
  return (m.items || []).reduce((t, i) => t + (parseFloat(i.kcal) || 0), 0);
}
export function recKcal(rec) {
  if (!rec) return 0;
  let t = 0;
  MEALS.forEach(m => (t += mealKcal(rec.meals?.[m.key])));
  (rec.snacks || []).forEach(s => (t += mealKcal(s)));
  if (!t && rec._kcal) t = rec._kcal;
  return Math.round(t);
}
// 食べた回数（朝昼夜＋補食。何か入っていれば1回）
export function eatCount(rec) {
  if (!rec) return 0;
  const has = m => !!m && (mealKcal(m) > 0 || (m.items || []).length > 0 || (m.menuText || "").trim() !== "");
  return MEALS.filter(m => has(rec.meals?.[m.key])).length + (rec.snacks || []).filter(has).length;
}
export const isSaved = rec => !!rec?.saved;

// ---------- チーム設定 ----------
export const DEFAULT_SETTINGS = {
  kcal: { bulk: 4500, maintain: 4500, cut: 4500 }, // チームの1日の目標カロリー（全員4500で統一）
  sleepTarget: 8,
  eatTarget: 6,
  gainPerWeek: { min: 0.25, max: 0.5 },
  reminders: ["20:30", "22:00"], // 未提出の選手に通知する時刻（日本時間）
  remindYesterday: "07:00", // 前の日の記録がまだの選手に朝通知する時刻（空なら送らない）
  remindMorning: "08:00", // 今朝の分（体重・睡眠・朝食）が足りない選手に通知
  remindDay: "21:00", // 今日の分（体重・睡眠・朝昼夕食）が足りない選手に通知
  weeklyReview: "20:00", // 日曜のこの時刻に「今週の振り返り」を通知
  cutFat: 14, // 体脂肪率がこれ以上の選手は「脂肪を落とす」基準
  cutSpare: 97, // 身長−体重がこれ以上の選手は、体脂肪率が高くても通常
};
export const mergeSettings = s => ({
  ...DEFAULT_SETTINGS, ...(s || {}),
  kcal: { ...DEFAULT_SETTINGS.kcal, ...(s?.kcal || {}) },
  gainPerWeek: { ...DEFAULT_SETTINGS.gainPerWeek, ...(s?.gainPerWeek || {}) },
});
export const kcalTarget = (a, set) => set.kcal[a?.goal || "bulk"] || set.kcal.bulk;

// ---------- 系列の計算 ----------
// rows: その選手の記録（日付昇順、dedupe済み）
export function byDate(rows) { const m = {}; rows.forEach(r => (m[r.record_date] = r)); return m; }
export function streak(rows, today = todayKey()) {
  const saved = new Set(rows.filter(r => r.saved).map(r => r.record_date));
  let d = saved.has(today) ? today : addDays(today, -1), n = 0;
  while (saved.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function avg(a) { const v = a.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; }
// 期間 [from, to] の値の平均
export function windowAvg(rows, from, to, get) { return avg(rows.filter(r => r.record_date >= from && r.record_date <= to).map(get)); }
// 体重の週あたり変化（直近7日平均 − その前の7日平均）
export function weeklyWeightChange(rows, today = todayKey()) {
  const a = windowAvg(rows, addDays(today, -6), today, r => pos(r.weight));
  const b = windowAvg(rows, addDays(today, -13), addDays(today, -7), r => pos(r.weight));
  return a != null && b != null ? { now: a, prev: b, diff: a - b } : { now: a, prev: b, diff: null };
}

// ---------- 要注意の判定 ----------
// 返り値: [{lv:"red"|"yellow"|"info", code, text}]
export function alertsFor(athlete, rows, day = todayKey(), set = DEFAULT_SETTINGS) {
  const m = byDate(rows);
  const rec = r => (r && r.saved ? toRecord(r) : null);
  const t = rec(m[day]);
  const out = [];
  if (t) {
    if (t.fatigue === 5) out.push({ lv: "red", code: "sick", text: "発熱・咳" });
    else if (t.fatigue === 4) out.push({ lv: "red", code: "limit", text: "疲労が限界" });
    (t.pain || []).forEach(p => {
      if ((p.level ?? 0) >= 2) out.push({ lv: "red", code: "pain", text: `${p.label}の痛み（${PAIN_LEVELS[p.level]?.label}）` });
    });
    const s = pos(t.sleep);
    if (s != null && s < 6) out.push({ lv: "yellow", code: "sleep", text: `睡眠 ${s}時間` });
    if (t.throwingStatus === "no_throw" || t.throwingStatus === "catch_only")
      out.push({ lv: "info", code: "throw", text: THROW_MAP[t.throwingStatus].label });
  }
  // 3日連続で疲れ気味以上
  const last3 = [0, 1, 2].map(i => rec(m[addDays(day, -i)]));
  if (!out.some(o => o.code === "limit" || o.code === "sick") && last3.every(r => r && r.fatigue >= 3 && r.fatigue <= 4))
    out.push({ lv: "yellow", code: "fatigue3", text: "3日続けて疲れ気味以上" });
  // 同じ部位の痛みが3日以上続く（強い痛みは上で出している）
  if (t && last3.every(Boolean)) {
    (t.pain || []).forEach(p => {
      if ((p.level ?? 0) >= 2) return;
      if (last3.every(r => (r.pain || []).some(q => q.id === p.id))) out.push({ lv: "yellow", code: "painlong", text: `${p.label}の痛みが3日以上続く` });
    });
  }
  // 睡眠：直近3日の平均が6.5時間未満
  const s3 = avg(last3.map(r => (r ? pos(r.sleep) : null)));
  if (s3 != null && s3 < 6.5 && !out.some(o => o.code === "sleep") && last3.filter(Boolean).length >= 2)
    out.push({ lv: "yellow", code: "sleep3", text: `直近の睡眠平均 ${s3.toFixed(1)}時間` });
  // 体重：直近7日平均が前の7日より1.5%以上減った
  const w = weeklyWeightChange(rows, day);
  if (w.diff != null && w.prev && w.diff / w.prev <= -0.015)
    out.push({ lv: "yellow", code: "wdrop", text: `体重が1週間で ${w.diff.toFixed(1)}kg` });
  // 未提出が続く
  if (!t) {
    let n = 0, d = day;
    while (n < 60 && !rec(m[d])) { n++; d = addDays(d, -1); }
    if (n >= 3) out.push({ lv: "info", code: "nosubmit", text: n >= 60 ? "2か月以上記録なし" : `${n}日記録なし` });
  }
  return out;
}
export const LV_ORDER = { red: 0, yellow: 1, info: 2 };
export const LV_COLOR = { red: "#d63a2f", yellow: "#e09a14", info: "#5b6b7b" };

// ---------- フィジカル ----------
export const PHY_ITEMS = [
  { k: "sp", n: "20m走", u: "秒", d: 3, low: true, th: [2.80, 2.83, 2.86, 2.90, 2.95, 3.00, 3.10, 3.20, 3.30] },
  { k: "mb", n: "MBバックスロー", u: "m", d: 2, th: [20, 19, 18, 17, 16, 15.5, 15, 14.5, 14] },
  { k: "tj", n: "立ち三段跳び", u: "m", d: 2, th: [9, 8.8, 8.6, 8.5, 8.3, 8, 7.8, 7.5, 7.3] },
  { k: "pd", n: "プルダウン", u: "km/h", d: 0, th: [150, 146, 140, 137, 135, 132, 129, 125, 120] },
  { k: "bs", n: "打球速度", u: "km/h", d: 0, th: [161, 160, 155, 150, 145, 140, 135, 130, 125] },
  { k: "fx", n: "開脚前屈", u: "", d: 0, fx: true },
  { k: "bp", n: "ベンチプレス", u: "kg", d: 1, th: [111, 110, 105, 100, 95, 90, 85, 80, 75] },
  { k: "sq", n: "スクワット", u: "kg", d: 1, th: [220, 210, 200, 190, 180, 170, 160, 150, 140] },
  { k: "dl", n: "デッドリフト", u: "kg", d: 1, th: [221, 220, 210, 200, 190, 180, 170, 160, 150] },
];
export const FX_LABEL = { 5: "胸", 4: "おでこ", 3: "前腕", 2: "肘", 1: "その他" };
const FX_PT = { 5: 10, 4: 8, 3: 5, 2: 3, 1: 1 };
export function phyScore(it, v) {
  if (v == null) return null;
  if (it.fx) return FX_PT[v] ?? null;
  for (let i = 0; i < 9; i++) if (it.low ? v < it.th[i] : v >= it.th[i]) return 10 - i;
  return 1;
}
export const VALD_ITEMS = [
  { k: "cmj", n: "CMJ", u: "cm", d: 1, th: "cmj" },
  { k: "sljr", n: "SLJ 右", u: "cm", d: 1, th: "slj" },
  { k: "sljl", n: "SLJ 左", u: "cm", d: 1, th: "slj" },
  { k: "ip", n: "ASH I", u: "N", d: 0, th: "ip" },
  { k: "yp", n: "ASH Y", u: "N", d: 0, th: "yp" },
  { k: "tp", n: "ASH T", u: "N", d: 0, th: "tp" },
];
export const VALD_TH_DEFAULT = {
  cmj: [49.5, 47.5, 45.5, 42.5, 39.5, 36.5, 33.5, 30.5, 27.5], slj: [30, 28, 26, 24, 22, 20, 18, 16, 14],
  ip: [200, 185, 170, 155, 140, 125, 109, 94, 79], yp: [180, 168, 157, 145, 133, 122, 110, 98, 87], tp: [150, 142, 133, 125, 116, 107, 98, 90, 82],
};
export function valdScore(th, v) { if (v == null || !th) return null; for (let i = 0; i < 9; i++) if (v >= th[i]) return 10 - i; return 1; }

// InBodyの配列: 身長cm,体重,除脂肪,筋肉量,右脚,左脚,体脂肪量,体脂肪率,右腕,左腕,体幹,体水分,タンパク質,ミネラル
export const IB_KEYS = ["h", "w", "ffm", "mm", "rl", "ll", "fm", "pbf", "ra", "la", "tr", "tbw", "pro", "min"];
export function ibObj(arr) {
  const o = {}; IB_KEYS.forEach((k, i) => (o[k] = arr?.[i] ?? null));
  if (o.h && o.ffm) o.ffmi = o.ffm / (o.h / 100) ** 2;
  if (o.h && o.w) o.bmi = o.w / (o.h / 100) ** 2;
  return o;
}

// 名簿の選手 → フィジカルアプリのpid
export function buildPidResolver(roster, phys) {
  const fullmap = phys.meta.find(m => m.app === "inbody" && m.key === "fullmap")?.data || {};
  const players = phys.players || [];
  const norm = s => String(s || "").replace(/[\s　]/g, "").replace(/對/g, "対").replace(/舩/g, "船").replace(/[邉邊]/g, "辺").replace(/髙/g, "高").replace(/﨑/g, "崎");
  const nf = {}; Object.entries(fullmap).forEach(([n, p]) => (nf[norm(n)] = p));
  const cache = {};
  return a => {
    if (!a) return null;
    if (a.id in cache) return cache[a.id];
    let pid = nf[norm(a.name)] || null;
    if (!pid) {
      const g = gradeOf(a);
      const c = players.filter(p => norm(a.name).startsWith(norm(p.name)) && (!g || p.grade === g));
      if (c.length === 1) pid = c[0].pid;
    }
    return (cache[a.id] = pid);
  };
}
// 選手1人分のフィジカルをまとめる
export function physicalFor(pid, phys) {
  if (!pid) return { inbody: [], phy: [], vald: [] };
  const inbody = phys.inbody.filter(r => r.pid === pid).map(r => ({ date: r.date, ...ibObj(r.data) })).sort((a, b) => (a.date < b.date ? -1 : 1));
  const phy = phys.recs.filter(r => r.app === "phy" && r.pid === pid).map(r => ({ date: r.sess, v: Object.fromEntries(PHY_ITEMS.map(it => [it.k, num(r.data?.v?.[it.k])])), w: num(r.data?.w) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const vald = phys.recs.filter(r => r.app === "vald" && r.pid === pid).map(r => ({ date: r.sess, v: Object.fromEntries(VALD_ITEMS.map(it => [it.k, num(r.data?.[it.k])])), w: num(r.data?.w) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return { inbody, phy, vald };
}
export const valdTh = phys => ({ ...VALD_TH_DEFAULT, ...(phys.meta.find(m => m.app === "vald" && m.key === "th")?.data || {}) });
export const phySet = phys => ({ bp: 1.2, sq: 2.2, dl: 2.5, fat: 17, ffmi: 22, ...(phys.meta.find(m => m.app === "phy" && m.key === "set")?.data || {}) });

// ---------- 食事 ----------
// 選手がよく食べるもの（直近の記録から多い順）
export function favoriteFoods(rows, limit = 12) {
  const c = {};
  rows.slice(-60).forEach(r => {
    const rec = toRecord(r);
    [...MEALS.map(m => rec.meals?.[m.key]), ...(rec.snacks || [])].forEach(m => (m?.items || []).forEach(i => {
      if (!i?.name) return;
      const k = i.name;
      c[k] = c[k] || { name: i.name, unit: i.unit || "", kcal: i.kcal || 0, n: 0 };
      c[k].n++;
    }));
  });
  return Object.values(c).sort((a, b) => b.n - a.n).slice(0, limit);
}
export function genId() { return "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
