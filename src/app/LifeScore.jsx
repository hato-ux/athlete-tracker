// 生活の評価：睡眠・食事・体の変化・記録の継続を100点で出し、改善案を作る
import { useMemo, useState } from "react";
import { todayKey, addDays, toRecord, pos, avg, MEALS, eatCount, daysBetween, buildPidResolver, physicalFor, phySet, kcalTarget } from "./model.js";
import { sumNut } from "./mealScore.js";
import { bodyPlan } from "./advice.js";
import { cachedRoster } from "./api.js";
import { isProtein } from "./RecordForm.jsx";

const DAYS = 14;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// 回帰の傾き（1ヶ月あたり）
function slopePerMonth(pts) {
  if (pts.length < 2) return null;
  const xs = pts.map(p => p[0] / 30.44), ys = pts.map(p => p[1]);
  const mx = avg(xs), my = avg(ys);
  const d = xs.reduce((t, x) => t + (x - mx) ** 2, 0);
  return d ? xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0) / d : null;
}
const f1 = v => (v == null ? "--" : v.toFixed(1));
const sgn = v => (v >= 0 ? "+" : "") + v.toFixed(1);

export function lifeEval(athlete, rows, phys, settings, today = todayKey()) {
  const from = addDays(today, -(DAYS - 1));
  const saved = rows.filter(r => r.saved && r.record_date <= today);
  const inWin = saved.filter(r => r.record_date >= from);
  // 最近2週間の記録がなければ、4ヶ月以内の最後の記録14日分で睡眠・食事を見る
  const old = inWin.length ? [] : saved.filter(r => r.record_date >= addDays(today, -120)).slice(-DAYS);
  const recent = (inWin.length ? inWin : old).map(r => ({ d: r.record_date, rec: toRecord(r) }));
  const period = inWin.length ? null : old.length ? `${old[0].record_date.slice(5).replace("-", "/")}〜${old[old.length - 1].record_date.slice(5).replace("-", "/")}` : null;
  const goal = athlete.goal || "bulk";
  const sleepT = settings.sleepTarget || 8, eatT = settings.eatTarget || 6;
  const parts = [], tips = [];

  // ① 睡眠（30点）
  const sl = recent.map(x => pos(x.rec.sleep)).filter(v => v != null && v < 14);
  if (sl.length) {
    const a = avg(sl), short = sl.filter(v => v < 7).length / sl.length;
    const s = Math.round(clamp((a - 5.5) / (sleepT - 5.5), 0, 1) * 30 - (short >= 0.4 ? 4 : 0));
    const sc = clamp(s, 0, 30);
    parts.push({ k: "sleep", label: "睡眠", score: sc, max: 30, val: `平均${f1(a)}時間`,
      comment: a >= sleepT ? `目標の${sleepT}時間を取れています。` : a >= 7 ? `平均${f1(a)}時間。目標の${sleepT}時間まであと${f1(sleepT - a)}時間。` : `平均${f1(a)}時間で、7時間未満の日が${Math.round(short * 100)}%。睡眠不足です。` });
    if (a < sleepT) tips.push({ p: 30 - sc, t: a < 7 ? `寝る時間を今より30分早くする。まずは7時間を下回る日をなくす（今は7時間未満が${Math.round(short * 100)}%の日）。` : `寝る時間をあと${Math.round((sleepT - a) * 60 / 10) * 10}分早くして${sleepT}時間に。寝る前30分はスマホを置く。` });
  } else {
    parts.push({ k: "sleep", label: "睡眠", score: 0, max: 30, val: "記録なし", comment: "この2週間、睡眠の記録がありません。" });
  }

  // ② 食事（30点）：カロリー15点＋たんぱく質15点（記録した日の平均）
  const withMeal = recent.filter(x => eatCount(x.rec) > 0);
  if (withMeal.length) {
    const dayNut = x => sumNut([...MEALS.flatMap(m => x.rec.meals?.[m.key]?.items || []), ...(x.rec.snacks || []).flatMap(s => s.items || [])]);
    const N = withMeal.map(dayNut);
    const kT = kcalTarget(athlete, settings);
    const bwL = [...recent].reverse().map(x => pos(x.rec.weight)).find(v => v != null) ?? 65;
    const pT = Math.round(bwL * 2);
    const kA = avg(N.map(n => n.kcal)), pA = avg(N.map(n => n.p));
    // 増量の選手はカロリー不足を大きく減点（95%未満から急に下がり、55%以下は0点。70%未満なら食事全体を最大10点に）
    const bulkP = !bodyPlan(athlete, phys, settings, bwL).cut && (athlete.goal || "bulk") === "bulk";
    const kr = kA / kT;
    const s1 = bulkP ? (kr >= 0.95 ? 15 : Math.round(15 * clamp((kr - 0.55) / 0.4, 0, 1))) : Math.round(clamp(kr, 0, 1) * 15);
    const s2 = Math.round(clamp(pA / pT, 0, 1) * 15);
    const mealSc = bulkP && kr < 0.7 ? Math.min(10, s1 + s2) : s1 + s2;
    parts.push({ k: "meal", label: "食事", score: mealSc, max: 30, val: `${Math.round(kA).toLocaleString()}kcal・P${Math.round(pA)}g`,
      comment: `1日の平均 ${Math.round(kA).toLocaleString()}kcal（目標${kT.toLocaleString()}kcal・${Math.round(kA / kT * 100)}%）、たんぱく質${Math.round(pA)}g（目標${pT}g＝体重×2.0g・${Math.round(pA / pT * 100)}%）。${bulkP && kr < 0.95 ? "増量中なのでカロリー不足は大きく減点しています。" : ""}` });
    if (kA < kT * 0.9) tips.push({ p: 15 - s1 + (kA < kT * 0.7 ? 8 : 0), t: `食事の量が平均${Math.round(kA).toLocaleString()}kcalで、目標まで1日あと${Math.round(kT - kA).toLocaleString()}kcal。毎食ご飯をもう1杯、補食を練習前・練習後・寝る前の3回に。食べたものは全部記録しよう。` });
    if (pA < pT * 0.9) tips.push({ p: 15 - s2, t: `たんぱく質が平均${Math.round(pA)}gで、目標まで1日あと${Math.round(pT - pA)}g。毎食、肉・魚・卵・大豆のおかずを1品＋牛乳かヨーグルトを1日2回。` });
  } else {
    parts.push({ k: "meal", label: "食事", score: 0, max: 30, val: "記録なし", comment: "この2週間、食事の記録がありません。" });
  }

  // ③ 体の変化（25点）：InBodyの直近6ヶ月
  const resolve = phys ? buildPidResolver(cachedRoster(), phys) : null;
  const ib = phys ? physicalFor(resolve(athlete), phys).inbody.filter(x => x.w) : [];
  const set = phys ? phySet(phys) : { ffmi: 22, fat: 17 };
  if (ib.length >= 2) {
    const last0 = ib[ib.length - 1];
    const last = { ...last0, pbf: last0.pbf ?? (last0.w && last0.ffm ? (last0.w - last0.ffm) / last0.w * 100 : null) };
    const six = ib.filter(x => daysBetween(x.date, last.date) <= 190);
    const use = six.length >= 2 ? six : ib.slice(-3);
    const t0 = use[0].date;
    const sw = slopePerMonth(use.map(x => [daysBetween(t0, x.date), x.w]));
    const sf = slopePerMonth(use.filter(x => x.ffm).map(x => [daysBetween(t0, x.date), x.ffm]));
    const dw = last.w - use[0].w, dl = last.ffm != null && use[0].ffm != null ? last.ffm - use[0].ffm : null;
    const fatGain = dl != null ? dw - dl : null;
    let sc, cm;
    if (last.ffmi != null && last.ffmi >= set.ffmi) {
      sc = sf != null && sf < -0.1 ? 18 : 25;
      cm = `FFMI ${f1(last.ffmi)}でチーム基準（${set.ffmi}）以上。${sc < 25 ? "ただし除脂肪がやや減っています。" : "今の体を維持できています。"}`;
    } else if (goal === "cut") {
      sc = sw <= -0.2 ? 25 : sw <= 0 ? 17 : 8;
      cm = `体重は月${sgn(sw)}kgのペース。`;
    } else {
      sc = sw >= 1.0 ? 25 : sw <= 0 ? 3 : Math.max(3, Math.round(25 * sw)); // 月+1kgで満点、それ未満は比例
      cm = `直近${use.length}回のInBodyで、体重は月${sgn(sw)}kgのペース（月+1kgで満点）。`;
    }
    if (fatGain != null && fatGain > 0.5 && fatGain >= (dl || 0) && last.pbf > 13) { sc = Math.max(0, sc - 5); cm += `増えた分の多くが脂肪です（脂肪${sgn(fatGain)}kg・除脂肪${sgn(dl)}kg）。`; }
    else if (last.pbf != null && last.pbf > set.fat) { sc = Math.max(0, sc - 3); cm += `体脂肪率${f1(last.pbf)}%で基準（${set.fat}%）を超えています。`; }
    parts.push({ k: "body", label: "体の変化", score: sc, max: 25, val: `体重 月${sgn(sw)}kg`, comment: cm });
    if (sc < 25) {
      if (fatGain != null && fatGain > 0.5 && fatGain >= (dl || 0)) tips.push({ p: 25 - sc, t: "量は足りているので中身を見直す。お菓子・ジュース・揚げ物を、ご飯・肉・魚・牛乳に置き換える。" });
      else if (last.ffmi == null || last.ffmi < set.ffmi) {
        if (goal !== "cut" && sw < 1.0) tips.push({ p: 25 - sc, t: `体重の増え方が足りません（月${sgn(sw)}kg）。ご飯を毎食あと半膳〜1膳増やし、月+1kgを目標に。${last.h && last.ffmi ? `FFMI ${set.ffmi}まで除脂肪をあと${f1((set.ffmi - last.ffmi) * (last.h / 100) ** 2)}kg。` : ""}` });
      }
    }
  } else {
    parts.push({ k: "body", label: "体の変化", score: null, max: 25, val: "データなし", comment: "InBodyの記録が2回以上たまると評価できます。" });
  }

  // ④ 記録の継続（15点）
  const nd = inWin.length;
  const sc4 = Math.round(nd / DAYS * 15);
  parts.push({ k: "log", label: "記録", score: sc4, max: 15, val: `${nd}/${DAYS}日`, comment: nd >= 12 ? "毎日記録できています。" : nd ? `2週間で${nd}日の記録。記録が少ないと正しく評価できません。` : "この2週間、記録がありません。" });
  if (nd < 12) tips.push({ p: 15 - sc4 + (nd < 5 ? 20 : 0), t: "毎日の記録をつける（30秒）。夜の通知をオンにすると忘れにくくなります。まずは睡眠と体重だけでもOK。" });

  // 合計（データがない「体の変化」は満点から除いて100点に換算）
  const valid = parts.filter(p => p.score != null);
  const got = valid.reduce((t, p) => t + p.score, 0), max = valid.reduce((t, p) => t + p.max, 0);
  const total = Math.round(got / max * 100);
  const grade = total >= 85 ? "S" : total >= 70 ? "A" : total >= 55 ? "B" : total >= 40 ? "C" : "D";
  const weakest = [...valid].sort((a, b) => a.score / a.max - b.score / b.max)[0];
  const summary = nd === 0 ? (period ? `この2週間の記録がないため、睡眠と食事は最後に記録した期間（${period}）で評価しています。まずは毎日の記録を再開しましょう。` : "記録がないので、生活の評価がほとんどできていません。まずは毎日の記録から。")
    : total >= 85 ? "生活全体がよく整っています。この調子で続けましょう。"
    : total >= 70 ? `全体的にはできています。いちばん伸ばせるのは「${weakest.label}」です。`
    : total >= 55 ? `いくつか足りないところがあります。まず「${weakest.label}」から直しましょう。`
    : `生活の土台が足りていません。「${weakest.label}」を最優先に。`;
  tips.sort((a, b) => b.p - a.p);
  return { total, grade, parts, tips: tips.slice(0, 3).map(x => x.t), summary, nd, period };
}

export const GC = { S: "#1e9e5a", A: "#6aa84f", B: "#d4a20f", C: "#e07b1f", D: "#d63a2f" };
export default function LifeScoreCard({ athlete, rows, phys, settings }) {
  const [open, setOpen] = useState(true);
  const E = useMemo(() => lifeEval(athlete, rows, phys, settings), [athlete, rows, phys, settings]);
  return (
    <div className="card" style={{ borderLeft: `6px solid ${GC[E.grade]}` }}>
      <h2>🧭 今の生活の評価<span className="aside">{E.period ? `${E.period}の記録＋InBody` : "直近2週間＋InBody"}</span></h2>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: GC[E.grade], color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34, fontWeight: 900, flexShrink: 0 }}>{E.grade}</div>
        <div style={{ flex: 1 }}>
          <div><span className="num" style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>{E.total}</span><b> 点</b><span className="tiny muted"> / 100</span></div>
          <div className="small" style={{ fontWeight: 700, marginTop: 4 }}>{E.summary}</div>
        </div>
      </div>
      <div style={{ marginTop: 12 }}>
        {E.parts.map(p => (
          <div key={p.k} style={{ padding: "8px 0", borderTop: "1px dashed var(--line)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <b style={{ width: 64 }}>{p.label}</b>
              <span className="tiny muted">{p.val}</span>
              <span style={{ marginLeft: "auto" }}><span className="num" style={{ fontSize: 18 }}>{p.score ?? "--"}</span><span className="tiny muted"> / {p.max}</span></span>
            </div>
            <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${p.score == null ? 0 : p.score / p.max * 100}%`, background: p.score == null ? "var(--line)" : p.score / p.max >= 0.8 ? "#1e9e5a" : p.score / p.max >= 0.5 ? "#d4a20f" : "#d63a2f" }} /></div>
            {open && <div className="small" style={{ marginTop: 4 }}>{p.comment}</div>}
          </div>
        ))}
      </div>
      {E.tips.length > 0 && (
        <div style={{ marginTop: 10, background: "#fffaf0", border: "1px solid #f0d9a0", borderRadius: 12, padding: "10px 12px" }}>
          <div style={{ fontWeight: 900, fontSize: 14, marginBottom: 6 }}>💡 改善案（効果の大きい順）</div>
          {E.tips.map((t, i) => (
            <div key={i} className="small" style={{ display: "flex", gap: 8, padding: "3px 0" }}>
              <b style={{ color: "var(--green2)" }}>{i + 1}</b><span>{t}</span>
            </div>
          ))}
        </div>
      )}
      <button className="link tiny" style={{ marginTop: 8 }} onClick={() => setOpen(o => !o)}>{open ? "コメントを隠す" : "コメントを見る"}</button>
    </div>
  );
}
