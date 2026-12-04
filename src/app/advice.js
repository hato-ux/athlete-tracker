// InBodyの数値から「今の段階」と1日の目安を決め、その日の睡眠・食事を評価してアドバイスを作る
import { buildPidResolver, physicalFor, phySet, pos, kcalTarget, daysBetween } from "./model.js";
import { cachedRoster } from "./api.js";
import { sumNut, kcalPenalty } from "./mealScore.js";
import { FOOD_DB } from "./foods.js";
const BY = Object.fromEntries(FOOD_DB.map(f => [f.n, f]));

const r1 = v => Math.round(v * 10) / 10;
const md = d => d.slice(5).replace("-", "/").replace(/^0/, "");

// 体の状態（最新のInBody）と1日の目安
// カロリーは全員チームの目標（4500kcal）。体脂肪率が基準（14%）以上で、身長−体重が97未満の選手は「中身の改善」（脂質25%以下・揚げ物とお菓子を減らす）「脂肪を落とす」基準（4000kcal・脂質25%以下）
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
  const team = kcalTarget(athlete, settings), cutFat = settings.cutFat ?? 14;
  const spare = settings.cutSpare ?? 97; // 身長−体重がこれ以上（まだ体が細い）なら、体脂肪率が高くても通常
  const hw = ib?.h && ib?.w ? ib.h - ib.w : null;
  const cut = ib && ib.pbf >= cutFat && !(hw != null && hw >= spare);
  if (cut) {
    return { ib, phase: "cut", label: "食べる中身を改善して脂肪を落とす", kcal: team, p: Math.round(bw * 2), c: Math.round(bw * 6), fatMax: 25, bw,
      why: `体脂肪率${r1(ib.pbf)}%で基準（${cutFat}%以上）に入っています。量（${team.toLocaleString()}kcal）はそのままで、揚げ物・お菓子・ジュースを減らし、脂質を25%以下にして脂肪を落とす段階です。` };
  }
  const need = ib?.h && ib.ffmi != null && ib.ffmi < set.ffmi ? r1((set.ffmi - ib.ffmi) * (ib.h / 100) ** 2) : null;
  return { ib, phase: "bulk", label: "増量", kcal: team, p: Math.round(bw * 2), c: Math.round(bw * 6), fatMax: 30, bw,
    why: !ib ? "InBodyの記録がないため、チームの目標値で評価しています。"
      : ib.pbf >= cutFat ? `体脂肪率${r1(ib.pbf)}%と高めですが、身長−体重が${r1(hw)}でまだ体が細いため、しっかり食べて体を大きくする段階です。脂質は控えめに。`
      : `体脂肪率${r1(ib.pbf)}%（基準${cutFat}%未満）。しっかり食べて体を大きくする段階です${need ? `（FFMI${set.ffmi}まで除脂肪あと${need}kg）` : ""}。` };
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
  if (gap > 2000) return "朝・昼・夜のご飯をそれぞれ1杯増やす（約+750kcal）＋おかずを1品増やす（約+300kcal）＋補食を練習前・練習後・寝る前に（おにぎり・牛乳・パンで約+1,000kcal）";
  if (gap > 1000) return "朝・昼・夜のご飯をそれぞれ1杯増やす（約+750kcal）＋補食におにぎり2個と牛乳（約+530kcal）";
  if (gap > 500) return "2食でご飯を1杯ずつ増やす（約+500kcal）＋補食におにぎり1個（約+200kcal）";
  return "補食におにぎり2個（約+400kcal）";
}

// その日の評価とアドバイス
export function dailyAdvice({ rec, meals, snacks, plan, settings, avg7 }) {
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
    if (kr < 0.7) { /* 量が大きく足りない日は下の強い警告で出す */ }
    else if (kr < 0.85) tips.push({ w: 80 * (1 - kr) + 40, t: `今日は${Math.round(t.kcal).toLocaleString()}kcalで、目安${plan.kcal.toLocaleString()}kcalまであと${Math.round(plan.kcal - t.kcal).toLocaleString()}kcal。例：${kcalIdea(plan.kcal - t.kcal)}${plan.phase === "cut" ? "（揚げ物・お菓子ではなく、ご飯・肉・魚・牛乳で）" : ""}。` });
    else if (kr >= 0.9 && kr <= 1.15) good.push(`カロリー${Math.round(t.kcal).toLocaleString()}kcal ✓`);
    // たんぱく質
    if (t.p < plan.p * 0.85) { const gap = Math.round(plan.p - t.p); tips.push({ w: 85, t: `たんぱく質${Math.round(t.p)}g（目標${plan.p}g＝体重×2.0g）。あと${gap}g。${proteinIdea(gap, plan.phase)}。` }); }
    else good.push(`たんぱく質${Math.round(t.p)}g ✓`);
    // 脂質
    if (t.fatpct > plan.fatMax + 3) tips.push({ w: plan.phase === "cut" ? 75 : 45, t: `脂質がエネルギーの${Math.round(t.fatpct)}%と多め（目安${plan.fatMax}%以下）。揚げ物・バラ肉・お菓子を、焼き魚・鶏むね・赤身肉に替えよう。` });
    // 炭水化物
    if (t.c < plan.c * 0.75 && plan.phase === "bulk") tips.push({ w: 55, t: `炭水化物${Math.round(t.c)}g（目標${plan.c}g）。練習のエネルギーが足りなくなります。ご飯をあと${Math.max(1, Math.round((plan.c - t.c) / 55))}杯分。` });
    // ミネラル・野菜
    if (t.ca < 500) tips.push({ w: 35, t: `カルシウム${Math.round(t.ca)}mg（目標800mg）。牛乳かヨーグルトを1日2回。` });
    if (t.fe < 6) tips.push({ w: 30, t: `鉄${r1(t.fe)}mg（目標9.0mg）。赤身肉・レバー・納豆・ほうれん草を。` });
    if (t.fib < 12) tips.push({ w: 25, t: `野菜が少なめ（食物繊維${Math.round(t.fib)}g）。毎食1品、野菜か汁物を。` });
  }
  tips.sort((a, b) => b.w - a.w);
  // 食事量が大きく足りない（その日が目安の70%未満、または1週間の平均が75%未満）
  let alert = null;
  const short7 = avg7 != null && avg7 < plan.kcal * 0.75;
  if (items.length && (t.kcal < plan.kcal * 0.7 || short7)) {
    const pct = Math.round(t.kcal / plan.kcal * 100);
    alert = `食事の量が大きく足りません。今日は${Math.round(t.kcal).toLocaleString()}kcalで目安（${plan.kcal.toLocaleString()}kcal）の${pct}%${short7 ? `、この1週間の平均も${Math.round(avg7).toLocaleString()}kcal（${Math.round(avg7 / plan.kcal * 100)}%）` : ""}です。この量では練習で使った分も補えず、体は大きくなりません。筋肉が分解されて細くなったり、ケガや疲れが抜けない原因にもなります。今日から「毎食ご飯をもう1杯」「補食を1日3回」を必ず実行しよう。足りない分（あと${Math.round(Math.max(0, plan.kcal - t.kcal)).toLocaleString()}kcal）の例：${kcalIdea(plan.kcal - t.kcal)}。`;
  }
  const content = items.length ? contentAdvice(meals, snacks, plan, t, good) : [];
  // 点数（睡眠30・カロリー25・たんぱく質25・その他20）
  let score = 0;
  if (sleepH != null) score += Math.min(1, Math.max(0, (sleepH - 5.5) / (target - 5.5))) * 30;
  if (items.length) {
    score += Math.min(1, t.kcal / plan.kcal) * 25 * 1;
    score += Math.min(1, t.p / plan.p) * 25;
    score += (t.fatpct <= plan.fatMax + 3 ? 6 : 2) + Math.min(1, t.c / plan.c) * 6 + Math.min(1, t.ca / 800) * 3 + Math.min(1, t.fe / 9) * 3 + Math.min(1, t.fib / 19) * 2;
  }
  // 食べる内容の減点（揚げ物・お菓子が多い日は最大10点減）
  if (items.length) score -= Math.min(10, content.filter(c => c.pen).reduce((a, c) => a + c.pen, 0));
  // 増量の選手はカロリー不足を大きく減点（夕食がまだなら入れた食事の回数分で判定）
  if (!plan.cut && items.length) {
    const done = ["morning", "lunch", "dinner"].filter(k => (meals?.[k]?.items || []).length).length;
    const kT = (meals?.dinner?.items || []).length ? plan.kcal : plan.kcal * Math.max(1, done) / 3;
    score -= kcalPenalty(t.kcal, kT);
    if (t.kcal <= 4000) score = Math.min(score, 69); // 4,000kcalを超えていなければA以上にしない
  }
  const improve = items.length ? improvePlan(meals, snacks, plan, t) : null;
  return { score: Math.max(0, Math.round(score)), alert, improve, tips: tips.slice(0, 3).map(x => x.t), content: content.slice(0, 4).map(x => x.t), family: items.length ? familyAsks(meals, snacks, plan, t, !!alert) : [], good, t };
}

// ---------- 食べる内容の指導 ----------
const FRIED = /揚げ|フライ|カツ|天ぷら|天丼|天むす|唐揚げ|から揚げ|からあげ|竜田|フライドポテト|フライポテト|ナゲット|ファミチキ|Lチキ|コロッケ|メンチ|春巻|フライドチキン|ケンタッキー|チキン南蛮|かき揚げ|イカリング|エビフライ/;
const SWAP = [[/フライドポテト|フライポテト/, "フライドポテト → おにぎり・ふかし芋"], [/唐揚げ|から揚げ|からあげ|竜田|ファミチキ|Lチキ|フライドチキン|ナゲット|チキン南蛮/, "唐揚げ → 焼き鳥・チキンソテー・サラダチキン"], [/カツ/, "とんかつ → 豚の生姜焼き・ヒレ肉のソテー"], [/フライ|天ぷら|天丼|かき揚げ|イカリング/, "フライ・天ぷら → 焼き魚・刺身・煮魚"], [/コロッケ|メンチ/, "コロッケ・メンチ → ハンバーグ（焼き）・肉じゃが"]];
const SWEET_DRINK = /ジュース|コーラ|サイダー|エナジー|モンスター|レッドブル|ラテ|カフェオレ|ココア|ホットチョコ|スムージー（フルーツ|甘酒|ヤクルト|カルピス|コーヒー（砂糖/;
const isSweet = n => { const f = BY[n]; return (f && f.cat === "菓子") || SWEET_DRINK.test(n); };
function itemsOf(m) { return m?.items || []; }
function contentAdvice(meals, snacks, plan, t, good) {
  const out = [];
  const cut = plan.phase === "cut";
  const mealsL = [["morning", "朝"], ["lunch", "昼"], ["dinner", "夜"]];
  const all = [...mealsL.flatMap(([k]) => itemsOf(meals?.[k])), ...(snacks || []).flatMap(itemsOf)];
  const base = n => String(n).replace(/×[\d.]+$/, "");
  // ① 毎食の組み合わせ（主食・たんぱく質・野菜）
  const lack = [];
  mealsL.forEach(([k, l]) => {
    const it = itemsOf(meals?.[k]); if (!it.length) return;
    const n = sumNut(it);
    const staple = it.some(i => BY[base(i.base || i.name)]?.cat === "主食") || n.c >= 50;
    const miss = [];
    if (!staple) miss.push("主食");
    if (n.p < 20) miss.push(`たんぱく質（${Math.round(n.p)}g）`);
    if (n.fib < 3) miss.push("野菜");
    if (miss.length) lack.push(`${l}は${miss.join("・")}`);
  });
  if (lack.length) out.push({ w: 70, t: `毎食「主食＋たんぱく質20g以上＋野菜」をそろえよう。足りないのは：${lack.join("、")}。たんぱく質は卵2個・納豆・牛乳・焼き魚・肉で、野菜は汁物やサラダ1品でOK。` });
  else if (all.length) good.push("毎食そろっている ✓");
  // ② 揚げ物
  const fried = all.filter(i => FRIED.test(i.name));
  const friedK = fried.reduce((a, i) => a + (parseFloat(i.kcal) || 0), 0);
  if (fried.length >= (cut ? 1 : 2) || friedK > t.kcal * 0.25) {
    const sw = [...new Set(fried.map(i => (SWAP.find(([re]) => re.test(i.name)) || [])[1]).filter(Boolean))].slice(0, 2);
    out.push({ w: cut ? 90 : 55, pen: cut ? 5 : 3, t: `揚げ物が${fried.length}品（${[...new Set(fried.map(i => base(i.base || i.name)))].slice(0, 3).join("・")}）。${cut ? "体脂肪を落とす段階なので1日1品までに。" : "1日1品までが目安。"}${sw.length ? "置きかえ例：" + sw.join("、") + "。" : "焼く・蒸す・煮る料理に替えよう。"}` });
  } else if (all.length) good.push("揚げ物少なめ ✓");
  // ③ お菓子・甘い飲み物
  const sweets = all.filter(i => isSweet(base(i.base || i.name)));
  const sweetK = sweets.reduce((a, i) => a + (parseFloat(i.kcal) || 0), 0);
  if (sweetK >= (cut ? 150 : 300)) out.push({ w: cut ? 85 : 60, pen: cut ? 5 : 3, t: `お菓子・甘い飲み物で${Math.round(sweetK)}kcal（${[...new Set(sweets.map(i => base(i.base || i.name)))].slice(0, 3).join("・")}）。同じカロリーなら、おにぎり・パン・牛乳・ヨーグルト・バナナに替えると、たんぱく質や炭水化物もとれます。` });
  // ④ 補食の中身
  const snack = (snacks || []).flatMap(itemsOf);
  if (!snack.length) out.push({ w: 50, t: "補食がありません。練習前におにぎり1〜2個、練習後すぐに牛乳かプロテイン＋おにぎりを。練習後30分以内が体づくりのチャンスです。" });
  else { const sn = sumNut(snack); if (sn.p < 10) out.push({ w: 45, t: `補食のたんぱく質が${Math.round(sn.p)}g。練習後の補食に牛乳・ヨーグルト・プロテイン・サラダチキンのどれかを足そう。` }); }
  // ⑤ たんぱく質の配分（朝が少ない）
  const mp = itemsOf(meals?.morning).length ? sumNut(itemsOf(meals.morning)).p : null;
  if (mp != null && mp < 20 && !lack.some(x => x.startsWith("朝"))) out.push({ w: 55, t: `朝のたんぱく質が${Math.round(mp)}g。朝は少なくなりがちです。卵2個＋牛乳1杯で約20g足せます。` });
  // ⑥ 乳製品・果物
  const dairy = all.some(i => BY[base(i.base || i.name)]?.cat === "乳製品" || /牛乳|ヨーグルト|チーズ/.test(i.name));
  if (!dairy) out.push({ w: 40, t: "牛乳・ヨーグルトがありません。骨を強くするカルシウムとたんぱく質がとれるので、1日2回（朝と練習後）を習慣に。" });
  const fruit = all.some(i => BY[base(i.base || i.name)]?.cat === "果物" || /バナナ|オレンジジュース/.test(i.name));
  if (!fruit && t.vc < 60) out.push({ w: 30, t: "果物がありません。バナナ・みかん・キウイを1日1回。ビタミンCは鉄の吸収も助けます。" });
  // ⑦ 体脂肪が高い選手：脂質の多い肉
  if (cut && all.some(i => /バラ|カルビ|角煮|ベーコン|ウインナー|ソーセージ|サーロイン|リブロース/.test(i.name))) out.push({ w: 65, pen: 2, t: "脂の多い肉（バラ・カルビ・ベーコン・ウインナー）が入っています。鶏むね・ささみ・豚ヒレ・牛もも・魚にすると、同じたんぱく質で脂質を大きく減らせます。" });
  return out.sort((a, b) => b.w - a.w);
}

// ---------- おうちの人へのお願い（家庭の協力） ----------
function familyAsks(meals, snacks, plan, t, short) {
  const out = [];
  const morning = itemsOf(meals?.morning);
  const mp = morning.length ? sumNut(morning).p : 0;
  if (short || t.kcal < plan.kcal * 0.85) out.push("ご飯を毎食大盛りにしてもらう・夕食のおかずを1品増やしてもらう");
  if (!morning.length) out.push("朝ごはんを用意してもらう（おにぎりと卵・牛乳だけでも十分です）");
  else if (mp < 20) out.push("朝ごはんに卵・納豆・ヨーグルトなど、たんぱく質のおかずを1品足してもらう");
  if (!(snacks || []).flatMap(itemsOf).length) out.push("練習の補食におにぎりを2〜3個持たせてもらう");
  if (plan.phase === "cut" && [...["morning", "lunch", "dinner"].flatMap(k => itemsOf(meals?.[k])), ...(snacks || []).flatMap(itemsOf)].some(i => FRIED.test(i.name))) out.push("揚げ物の日を減らし、焼き魚・鶏むね・生姜焼きなど焼く料理を増やしてもらう");
  if (t.fib < 12) out.push("具だくさんの味噌汁やサラダを毎食1品つけてもらう");
  if (t.ca < 500) out.push("牛乳・ヨーグルトを家に切らさないようにしてもらう");
  return out.slice(0, 3);
}

// ---------- 改善案（明日はこう食べよう） ----------
const it = (n, q = 1) => { const f = BY[n]; return f ? { name: q !== 1 ? `${n}×${q}` : n, kcal: Math.round(f.k * q), _base: n } : null; };
function swapFor(name, cut, isSnack) {
  if (/丼/.test(name) && FRIED.test(name)) return it("親子丼");
  if (/唐揚げ|から揚げ|からあげ|竜田|ファミチキ|Lチキ|フライドチキン|ナゲット|チキン南蛮/.test(name)) return cut ? it("鶏むね肉（皮なし）") : it("鶏の照り焼き");
  if (/カツ/.test(name)) return cut ? it("豚ヒレ", 2) : it("豚の生姜焼き");
  if (/フライドポテト|フライポテト/.test(name)) return it("おにぎり（シャケ）");
  if (/フライ|天ぷら|かき揚げ|イカリング/.test(name)) return it("鮭の塩焼き");
  if (/コロッケ|メンチ|春巻/.test(name)) return it("ハンバーグ（和風）");
  return null;
}
function improvePlan(meals, snacks, plan, t) {
  const cut = plan.phase === "cut";
  const base = n => String(n).replace(/×[\d.]+$/, "");
  const short = t.kcal < plan.kcal * 0.9;
  const lines = []; const after = [];
  let dairyAdded = [...["morning", "lunch", "dinner"].flatMap(k => itemsOf(meals?.[k])), ...(snacks || []).flatMap(itemsOf)].some(i => /牛乳|ヨーグルト|チーズ/.test(i.name) || BY[base(i.base || i.name)]?.cat === "乳製品");
  const mp = Math.max(20, Math.round(plan.p / 4));
  [["morning", "朝"], ["lunch", "昼"], ["dinner", "夜"]].forEach(([k, l]) => {
    const now = itemsOf(meals?.[k]);
    const chg = []; let list = now.map(i => ({ ...i }));
    if (!now.length) {
      const set = k === "morning" ? [it("ご飯（大盛）"), it("ゆで卵", 2), it("納豆"), it("味噌汁"), it("牛乳")] : [it("ご飯（大盛）"), it(k === "lunch" ? "鶏の照り焼き" : "鮭の塩焼き"), it("野菜サラダ"), it("味噌汁")];
      list = set.filter(Boolean); if (k === "morning") dairyAdded = true;
      lines.push({ l, now: "記録なし", chg: ["食べよう：" + list.map(i => i.name).join("・")] }); after.push(...list); return;
    }
    // 揚げ物・お菓子の置きかえ
    let friedLeft = cut ? 0 : 1;
    list = list.map(i => {
      if (FRIED.test(i.name)) { if (friedLeft > 0) { friedLeft--; return i; } const sw = swapFor(i.name, cut); if (sw) { chg.push(`${base(i.base || i.name)} → ${sw.name}`); return sw; } }
      if (isSweet(base(i.base || i.name))) { chg.push(`${base(i.base || i.name)} → ${/ジュース|コーラ|サイダー|エナジー|モンスター|レッドブル/.test(i.name) ? "お茶か牛乳" : "おにぎり"}`); return /ジュース|コーラ|サイダー|エナジー|モンスター|レッドブル/.test(i.name) ? (dairyAdded ? null : (dairyAdded = true, it("牛乳"))) : it("おにぎり（シャケ）"); }
      return i;
    }).filter(Boolean);
    let n = sumNut(list);
    const hasStaple = list.some(i => BY[base(i.base || i.name)]?.cat === "主食");
    if (!hasStaple) { const a = it("ご飯（大盛）"); list.push(a); chg.push("＋ご飯大盛"); }
    else if (short && !list.some(i => /大盛|特盛/.test(i.name))) { chg.push("ご飯を大盛かおかわりに（約+250kcal）"); list.push(it("ご飯（白米）")); }
    n = sumNut(list);
    if (n.p < mp) {
      const add = k === "morning" ? [it("ゆで卵", 2)] : [it(cut ? "鶏むね肉（皮なし）" : "鮭の塩焼き")];
      if (k === "morning" && n.p + 14 < mp) add.push(it("納豆"));
      add.filter(Boolean).forEach(a => { list.push(a); chg.push("＋" + a.name); });
    }
    n = sumNut(list);
    if (n.fib < 3) { const a = it(k === "morning" ? "味噌汁" : "野菜サラダ"); list.push(a); chg.push("＋" + a.name); }
    if (!dairyAdded && k === "morning") { list.push(it("牛乳")); chg.push("＋牛乳"); dairyAdded = true; }
    lines.push({ l, now: [...new Set(now.map(i => base(i.base || i.name)))].slice(0, 4).join("・"), chg });
    after.push(...list);
  });
  // 補食
  const snackNow = (snacks || []).flatMap(itemsOf);
  let snackList = snackNow.filter(i => !isSweet(base(i.base || i.name)) && !FRIED.test(i.name));
  const schg = [];
  snackNow.filter(i => isSweet(base(i.base || i.name)) || FRIED.test(i.name)).forEach(i => schg.push(`${base(i.base || i.name)} → おにぎり・牛乳`));
  const sk = snackList.reduce((a, i) => a + (parseFloat(i.kcal) || 0), 0);
  if (sk < 600) {
    const add = [it("おにぎり（シャケ）", 2), it("牛乳"), it("バナナ（1本）")].filter(Boolean);
    snackList = [...snackList, ...add];
    schg.push("練習前：おにぎり2個／練習後すぐ：牛乳＋バナナ");
  }
  if (cut || t.p < plan.p * 0.85) { const pr = it("ヨーグルト（加糖）"); if (pr) { snackList.push(pr); schg.push("寝る前：ヨーグルト"); } }
  lines.push({ l: "補食", now: snackNow.length ? [...new Set(snackNow.map(i => base(i.base || i.name)))].slice(0, 4).join("・") : "なし", chg: schg });
  after.push(...snackList);
  const a = sumNut(after);
  return { lines: lines.filter(x => x.chg.length), kcal: Math.round(a.kcal), p: Math.round(a.p), fatpct: Math.round(a.fatpct), dk: Math.round(a.kcal - t.kcal), dp: Math.round(a.p - t.p) };
}
export { md as mdShort };
