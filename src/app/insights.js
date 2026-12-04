// 記録から先を読む：②体重の予測 ③体調が崩れる前の予兆 ④週の振り返り
import { toRecord, pos, num, avg, addDays, todayKey, daysBetween, recKcal, MEALS, mealKcal, kcalTarget, md } from "./model.js";

const KCAL_PER_KG = 7700; // 体重1kg ≒ 7,700kcal
const saved = rows => rows.filter(r => r.saved).map(r => ({ d: r.record_date, r: toRecord(r) })).sort((a, b) => (a.d < b.d ? -1 : 1));
// 朝・昼・夕の3食がそろった日だけ（入れ忘れの日を平均に混ぜない）
const fullDay = rec => MEALS.every(m => mealKcal(rec.meals?.[m.key]) > 0);

// 最小二乗の傾き（x=日、y=値）
function slope(pts) {
  if (pts.length < 2) return null;
  const mx = avg(pts.map(p => p.x)), my = avg(pts.map(p => p.y));
  let a = 0, b = 0;
  for (const p of pts) { a += (p.x - mx) * (p.y - my); b += (p.x - mx) ** 2; }
  return b ? { k: a / b, c: my - (a / b) * mx } : null;
}

// ② 体重の予測と「月＋1kgに必要なkcal」
//   直近28日の体重の傾き（kg/日）と、3食そろった日の平均kcalから、その選手の「体重が増えも減りもしない量」を逆算する
export function weightForecast(rows, day = todayKey(), opt = {}) {
  const gain = opt.gainPerMonth ?? 1;
  const from = addDays(day, -27);
  const S = saved(rows).filter(x => x.d >= from && x.d <= day);
  const W = S.filter(x => pos(x.r.weight)).map(x => ({ x: -daysBetween(x.d, day), y: pos(x.r.weight), d: x.d }));
  const K = S.filter(x => fullDay(x.r)).map(x => recKcal(x.r));
  const span = W.length ? daysBetween(W[0].d, W[W.length - 1].d) : 0;
  const need = { w: Math.max(0, 8 - W.length), span: Math.max(0, 10 - span), k: Math.max(0, 5 - K.length) };
  if (need.w || need.span || need.k) return { ok: false, need, wN: W.length, kN: K.length };
  const L = slope(W);
  const perDay = L.k, perMonth = perDay * 30;
  const now = L.c; // 今日時点の推定体重（ぶれをならした値）
  const kAvg = avg(K);
  const maint = kAvg - perDay * KCAL_PER_KG; // 体重が変わらない量（推定）
  const tgt = maint + (gain * KCAL_PER_KG) / 30; // 月＋gain kg
  const at = (d2) => now + perDay * daysBetween(day, d2);
  return {
    ok: true, now, perMonth, kAvg: Math.round(kAvg), kN: K.length, wN: W.length,
    maint: Math.round(maint / 10) * 10, tgt: Math.round(tgt / 10) * 10, diff: Math.round((tgt - kAvg) / 10) * 10,
    at, gain,
  };
}

// ③ 体調が崩れる前の予兆（ひとつひとつは小さくても、重なったら知らせる）
export function riskFor(athlete, rows, day = todayKey(), settings) {
  const S = saved(rows);
  const win = (a, b) => S.filter(x => x.d >= addDays(day, -a) && x.d <= addDays(day, -b)).map(x => x.r);
  const last3 = win(2, 0), last7 = win(6, 0), prev21 = win(27, 7);
  const out = [];
  if (last3.length < 2) return { score: 0, level: null, reasons: [], enough: false };
  // 睡眠
  const sl = last3.map(r => pos(r.sleep)).filter(v => v != null);
  const short = sl.filter(v => v < 6).length;
  if (short >= 2) out.push({ p: 2, t: `睡眠6時間未満が3日で${short}回` });
  else if (sl.length >= 2 && avg(sl) < 6.5) out.push({ p: 1, t: `睡眠が平均${avg(sl).toFixed(1)}時間` });
  // 疲労（3=疲れ気味、4=限界、5=発熱・咳）
  const fat = last3.map(r => r.fatigue);
  if (fat.some(f => f >= 5)) out.push({ p: 3, t: "発熱・咳" });
  else if (fat.filter(f => f >= 4).length >= 1) out.push({ p: 2, t: "疲労が限界の日あり" });
  else if (fat.filter(f => f >= 3).length >= 2) out.push({ p: 1, t: "疲れ気味が続く" });
  // 体力の残り（50が普通）
  const st = last3.map(r => num(r.stamina)).filter(v => v != null);
  if (st.length >= 2 && avg(st) <= 30) out.push({ p: 1, t: `体力の残りが平均${Math.round(avg(st))}%` });
  // 痛み
  const painDays = last3.filter(r => (r.pain || []).length).length;
  if (painDays >= 2) out.push({ p: 2, t: "痛みが続いている" });
  // 体重の減少（直近7日の平均と、その前7日の平均）
  const wNow = avg(last7.map(r => pos(r.weight))), wPrev = avg(win(13, 7).map(r => pos(r.weight)));
  if (wNow && wPrev) {
    const d = wNow - wPrev;
    if (d <= -1.0) out.push({ p: 2, t: `体重が1週間で${d.toFixed(1)}kg` });
    else if (d <= -0.5) out.push({ p: 1, t: `体重が1週間で${d.toFixed(1)}kg` });
  }
  // 食事量（3食そろった日だけで判定）
  const kt = kcalTarget(athlete, settings);
  const k3 = last3.filter(fullDay).map(recKcal);
  if (k3.length >= 2 && avg(k3) < kt * 0.7) out.push({ p: 1, t: `食事が目標の${Math.round(avg(k3) / kt * 100)}%` });
  // 練習量が急に増えたのに、食事が増えていない（直近7日と、その前3週の平均）
  const pr = r => num(r.practice);
  const p7 = last7.map(pr).filter(v => v != null), p21 = prev21.map(pr).filter(v => v != null);
  if (p7.length >= 4 && p21.length >= 8) {
    const a = avg(p7), b = avg(p21);
    if (b > 0 && a / b >= 1.4) {
      const ka = avg(last7.filter(fullDay).map(recKcal)), kb = avg(prev21.filter(fullDay).map(recKcal));
      if (!(ka && kb && ka >= kb * 1.05)) out.push({ p: 1, t: `練習が増えた（1日${b.toFixed(1)}→${a.toFixed(1)}時間）のに食事が増えていない` });
    }
  }
  const score = out.reduce((t, x) => t + x.p, 0);
  const level = score >= 4 || out.some(x => x.p >= 3) ? "red" : score >= 2 && out.length >= 2 ? "yellow" : null;
  return { score, level, reasons: out.sort((a, b) => b.p - a.p), enough: true };
}

// ④ 週の振り返り（end を含む直近7日）
export function weeklyReview(athlete, rows, end = todayKey(), settings) {
  const from = addDays(end, -6);
  const S = saved(rows);
  const wk = S.filter(x => x.d >= from && x.d <= end);
  const pv = S.filter(x => x.d >= addDays(from, -7) && x.d < from);
  const days = wk.length;
  const sl = avg(wk.map(x => pos(x.r.sleep))), slP = avg(pv.map(x => pos(x.r.sleep)));
  const full = wk.filter(x => fullDay(x.r)), fullP = pv.filter(x => fullDay(x.r));
  const k = avg(full.map(x => recKcal(x.r))), kP = avg(fullP.map(x => recKcal(x.r)));
  const w1 = avg(wk.map(x => pos(x.r.weight))), w0 = avg(pv.map(x => pos(x.r.weight)));
  const kt = kcalTarget(athlete, settings), sT = settings?.sleepTarget || 8;
  const bwL = [...wk].reverse().map(x => pos(x.r.weight)).find(Boolean) || 65;
  const good = [], fix = [];
  if (days >= 6) good.push(`7日中${days}日記録できた`); else if (days <= 3) fix.push(`記録は7日中${days}日。毎日つけよう`);
  if (sl != null) {
    if (sl >= sT - 0.25) good.push(`睡眠は平均${sl.toFixed(1)}時間で目標クリア`);
    else if (slP != null && sl - slP >= 0.3) good.push(`睡眠が先週より${(sl - slP).toFixed(1)}時間増えた`);
    else fix.push(`睡眠は平均${sl.toFixed(1)}時間（目標${sT}時間）`);
  }
  if (k != null) {
    if (k >= kt * 0.95) good.push(`食事は平均${Math.round(k).toLocaleString()}kcalで目標に届いた`);
    else if (kP != null && k - kP >= 150) good.push(`食事が先週より1日${Math.round(k - kP)}kcal増えた`);
    else fix.push(`食事は平均${Math.round(k).toLocaleString()}kcal（目標${kt.toLocaleString()}kcal、あと${Math.round(kt - k).toLocaleString()}kcal）`);
  } else if (days) fix.push("朝・昼・夕の3食をそろえて記録した日がない");
  let wTxt = null;
  if (w1 != null && w0 != null) {
    const d = w1 - w0; wTxt = `${d >= 0 ? "+" : ""}${d.toFixed(1)}kg`;
    if (d >= 0.15) good.push(`体重が先週の平均より${wTxt}`);
    else if (d <= -0.3) fix.push(`体重が先週の平均より${wTxt}`);
  }
  // 来週の目標は1つだけ（いちばん効くもの）。体重の予測が出せる選手は、その選手に必要な量で考える
  const f = weightForecast(rows, end);
  const onTrack = f.ok && f.perMonth >= f.gain * 0.8;
  const short = f.ok ? (onTrack ? 0 : Math.max(f.diff, 200)) : (k != null && k < kt * 0.8 ? kt - k : 0);
  let goal;
  if (days <= 3) goal = "毎日、朝のうちに体重・睡眠・朝食を入れる";
  else if (short > 0) goal = `1日の食事をあと${Math.round(Math.min(short, 800) / 100) * 100}kcal増やす（毎食ご飯をもう1杯＋補食1回）`;
  else if (!full.length) goal = "朝・昼・夕の3食を全部記録する";
  else if (sl != null && sl < sT - 0.75) goal = `寝る時間を30分早くして、睡眠${Math.min(sT, Math.round((sl + 0.5) * 4) / 4)}時間を目指す`;
  else if (w1 != null && w0 != null && w1 - w0 < 0.15) goal = `補食を1日1回増やす（おにぎり2個か牛乳＋パン）。たんぱく質は1日${Math.round(bwL * 2)}g`;
  else if (sl != null && sl < sT - 0.25) goal = `寝る時間を15分早くして、睡眠${sT}時間に近づける`;
  else if (k != null && k < kt * 0.95) goal = `補食を1日1回増やして、チームの目安${kt.toLocaleString()}kcalに近づける`;
  else goal = "今の食べ方と睡眠を続ける";
  return { onTrack, from, end, days, sl, k: k != null ? Math.round(k) : null, kDays: full.length, wTxt, good, fix, goal, label: `${md(from)}〜${md(end)}` };
}
