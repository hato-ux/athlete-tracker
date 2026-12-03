// InBodyの数値から「今の段階」と1日の目安を決め、その日の睡眠・食事を評価してアドバイスを作る
import { buildPidResolver, physicalFor, phySet, pos, kcalTarget, daysBetween } from "./model.js";
import { cachedRoster } from "./api.js";
import { sumNut } from "./mealScore.js";

const r1 = v => Math.round(v * 10) / 10;
const md = d => d.slice(5).replace("-", "/").replace(/^0/, "");

// 体の状態（最新のInBody）と1日の目安
// 消費カロリー＝基礎代謝（Katch-McArdle式：370＋21.6×除脂肪量）×活動係数1.9（毎日練習する時期の推定）
export function bodyPlan(athlete, phys, settings, bwToday) {
  let ib = null;
  if (phys) {
    const pid = buildPidResolver(cachedRoster(), phys)(athlete);
    const L = physicalFor(pid, phys).inbody.filter(x => x.w && x.ffm);
    if (L.length) {
      const a = L[L.length - 1];
      const pbf = a.pbf ?? (a.w - a.ffm) / a.w * 100;
      const old = [...L].reverse().find(x => daysBetween(x.date, a.date) >= 80) || null;
      ib = { date: a.date, w: a.w, ffm: a.ffm, pbf, ffmi: a.ffmi, h: a.h, dw: old ? a.w - old.w : null, dffm: old ? a.ffm - old.ffm : null, months: old ? Math.round(daysBetween(old.date, a.date) / 30) : null };
    }
  }
  const set = phys ? phySet(phys) : { ffmi: 22, fat: 17 };
  const bw = bwToday || ib?.w || 65;
  if (!ib) {
    return { ib: null, phase: "bulk", label: "増量", kcal: kcalTarget(athlete, settings), p: Math.round(bw * 2), c: Math.round(bw * 6), fatMax: 30, bw, why: "InBodyの記録がないため、チームの目標値で評価しています。" };
  }
  const tdee = Math.round((370 + 21.6 * ib.ffm) * 1.9 / 50) * 50;
  let phase, label, kcal, why;
  if (ib.ffmi != null && ib.ffmi >= set.ffmi && ib.pbf <= set.fat) {
    phase = "keep"; label = "維持"; kcal = tdee;
    why = `FFMI ${r1(ib.ffmi)}でチーム基準以上。今の体を保ちながら力を伸ばす段階です。`;
  } else if (ib.pbf > set.fat) {
    phase = "recomp"; label = "体脂肪を増やさず筋肉を増やす"; kcal = tdee;
    why = `体脂肪率${r1(ib.pbf)}%で基準（${set.fat}%）を超えています。量は増やさず、中身（たんぱく質・脂質の質）で筋肉を増やす段階です。`;
  } else {
    phase = "bulk"; label = "増量"; kcal = tdee + 400;
    const need = ib.h && ib.ffmi != null ? r1((set.ffmi - ib.ffmi) * (ib.h / 100) ** 2) : null;
    why = `FFMI ${ib.ffmi != null ? r1(ib.ffmi) : "--"}・体脂肪率${r1(ib.pbf)}%。脂肪は増えすぎていないので、しっかり食べて除脂肪を増やす段階です${need ? `（FFMI${set.ffmi}まで除脂肪あと${need}kg）` : ""}。`;
  }
  return { ib, phase, label, kcal, p: Math.round(bw * (phase === "keep" ? 1.8 : 2.0)), c: Math.round(bw * (phase === "recomp" ? 5 : 6)), fatMax: phase === "recomp" ? 25 : 30, bw, tdee, why };
}

// 足りないたんぱく質を埋める食べ物の例（たんぱく質が多くカロリーが少ない順）
const P_FOODS = [["サラダチキン1個", 23, 126], ["鶏むね肉（皮なし）1枚", 48, 222], ["ホエイプロテイン1杯", 22, 111], ["納豆1パック", 7.5, 86], ["ゆで卵1個", 7, 76], ["牛乳200ml", 7, 134], ["ツナ缶（水煮）1缶", 12, 56]];
function proteinIdea(gap, phase) {
  const list = phase === "bulk" ? P_FOODS : P_FOODS.filter(f => f[2] / f[1] < 12);
  const out = []; let g = gap, sum = 0;
  for (const f of list) { if (g <= 0 || out.length >= 3) break; if (f[1] <= g + 8) { out.push(f[0]); g -= f[1]; sum += f[1]; } }
  if (!out.length) { out.push(list[0][0]); sum = list[0][1]; }
  return `${out.join("＋")}で約${Math.round(sum)}g${sum >= gap - 3 ? "、これで届きます" : ""}`;
}
function kcalIdea(gap) {
  if (gap > 1000) return "朝・昼・夜のご飯をそれぞれ1杯増やす（約+750kcal）＋補食におにぎり2個と牛乳（約+530kcal）";
  if (gap > 500) return "2食でご飯を1杯ずつ増やす（約+500kcal）＋補食におにぎり1個（約+200kcal）";
  return "補食におにぎり2個（約+400kcal）";
}

// その日の評価とアドバイス
export function dailyAdvice({ rec, meals, snacks, plan, settings }) {
  const tips = []; const good = [];
  const items = [...["morning", "lunch", "dinner"].flatMap(k => meals?.[k]?.items || []), ...(snacks || []).flatMap(s => s.items || [])];
  const t = sumNut(items);
  const has = k => (meals?.[k]?.items || []).length > 0;
  const sleepH = pos(rec?.sleep), target = settings.sleepTarget || 8;
  // 睡眠
  if (sleepH != null) {
    if (sleepH < 7) {
      let when = "";
      if (rec.wake) { const [h, m] = rec.wake.split(":").map(Number); let mm = h * 60 + m - target * 60; if (mm < 0) mm += 1440; when = `起きる時間が${rec.wake}なら、${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}までに寝ると${target}時間。`; }
      tips.push({ w: 90, t: `睡眠${r1(sleepH)}時間は不足。筋肉は寝ている間に作られるので、食べた分がむだになりやすいです。${when}` });
    } else if (sleepH < target) {
      tips.push({ w: 40, t: `睡眠${r1(sleepH)}時間。あと${Math.round((target - sleepH) * 60)}分早く寝られると目標の${target}時間です。` });
    } else good.push(`睡眠${r1(sleepH)}時間 ✓`);
    if (rec.bed) { const [h] = rec.bed.split(":").map(Number); if (h >= 0 && h < 5) tips.push({ w: 50, t: `寝たのが${rec.bed}と遅め。夜ふかしは成長ホルモンの出る時間を削ります。日付が変わる前に寝よう。` }); }
  } else tips.push({ w: 30, t: "睡眠が記録されていません。寝た時間と起きた時間を入れよう。" });

  if (!items.length) {
    tips.push({ w: 100, t: "食事が記録されていません。食べたものを全部入れると、栄養のアドバイスが出ます。" });
  } else {
    // 抜けている食事
    const miss = [["morning", "朝"], ["lunch", "昼"], ["dinner", "夜"]].filter(([k]) => !has(k)).map(([, l]) => l);
    if (miss.length) tips.push({ w: 70, t: `${miss.join("・")}ごはんが記録されていません。食べていないなら、そこが一番の課題です（書き忘れなら記録を）。` });
    // エネルギー
    const kr = t.kcal / plan.kcal;
    if (plan.phase === "bulk" && kr < 0.85) tips.push({ w: 80 * (1 - kr) + 40, t: `今日は${Math.round(t.kcal).toLocaleString()}kcalで、増量の目安${plan.kcal.toLocaleString()}kcalまであと${Math.round(plan.kcal - t.kcal).toLocaleString()}kcal。例：${kcalIdea(plan.kcal - t.kcal)}。` });
    else if (plan.phase === "recomp" && kr > 1.1) tips.push({ w: 60, t: `今日は${Math.round(t.kcal).toLocaleString()}kcalで目安（${plan.kcal.toLocaleString()}kcal）より多め。体脂肪率を下げたい段階なので、お菓子・ジュース・揚げ物から減らそう。` });
    else if (kr >= 0.9 && kr <= 1.15) good.push(`カロリー${Math.round(t.kcal).toLocaleString()}kcal ✓`);
    // たんぱく質
    if (t.p < plan.p * 0.85) { const gap = Math.round(plan.p - t.p); tips.push({ w: 85, t: `たんぱく質${Math.round(t.p)}g（目標${plan.p}g＝体重×${plan.phase === "keep" ? "1.8" : "2.0"}g）。あと${gap}g。${proteinIdea(gap, plan.phase)}。` }); }
    else good.push(`たんぱく質${Math.round(t.p)}g ✓`);
    // 脂質
    if (t.fatpct > plan.fatMax + 3) tips.push({ w: plan.phase === "recomp" ? 75 : 45, t: `脂質がエネルギーの${Math.round(t.fatpct)}%と多め（目安${plan.fatMax}%以下）。揚げ物・バラ肉・お菓子を、焼き魚・鶏むね・赤身肉に替えよう。` });
    // 炭水化物
    if (t.c < plan.c * 0.75 && plan.phase !== "recomp") tips.push({ w: 55, t: `炭水化物${Math.round(t.c)}g（目標${plan.c}g）。練習のエネルギーが足りなくなります。ご飯をあと${Math.max(1, Math.round((plan.c - t.c) / 55))}杯分。` });
    // ミネラル・野菜
    if (t.ca < 500) tips.push({ w: 35, t: `カルシウム${Math.round(t.ca)}mg（目標800mg）。牛乳かヨーグルトを1日2回。` });
    if (t.fe < 6) tips.push({ w: 30, t: `鉄${r1(t.fe)}mg（目標9.0mg）。赤身肉・レバー・納豆・ほうれん草を。` });
    if (t.fib < 12) tips.push({ w: 25, t: `野菜が少なめ（食物繊維${Math.round(t.fib)}g）。毎食1品、野菜か汁物を。` });
  }
  tips.sort((a, b) => b.w - a.w);
  // 点数（睡眠30・カロリー25・たんぱく質25・その他20）
  let score = 0;
  if (sleepH != null) score += Math.min(1, Math.max(0, (sleepH - 5.5) / (target - 5.5))) * 30;
  if (items.length) {
    score += Math.min(1, t.kcal / plan.kcal) * 25 * (plan.phase === "recomp" && t.kcal > plan.kcal * 1.15 ? 0.7 : 1);
    score += Math.min(1, t.p / plan.p) * 25;
    score += (t.fatpct <= plan.fatMax + 3 ? 6 : 2) + Math.min(1, t.c / plan.c) * 6 + Math.min(1, t.ca / 800) * 3 + Math.min(1, t.fe / 9) * 3 + Math.min(1, t.fib / 19) * 2;
  }
  return { score: Math.round(score), tips: tips.slice(0, 3).map(x => x.t), good, t };
}
export { md as mdShort };
