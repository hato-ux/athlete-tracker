// Supabase（REST）との読み書き。旧アプリと同じ表・同じ形式を使う。
export const SUPA_URL = "https://uxwevkooivnepuzqzfdz.supabase.co";
export const SUPA_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4d2V2a29vaXZuZXB1enF6ZmR6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIwNTE5MzMsImV4cCI6MjA4NzYyNzkzM30.FEOWSyZ4139D3BC_mQT8qyIocf2Yw8Xwa4NmbfIORNE";

export async function sb(path, opts = {}) {
  // 電波が悪いと返事が来ないまま止まることがあるので、20秒で打ち切る
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), opts.timeout || 20000);
  let res;
  try {
    res = await fetch(`${SUPA_URL}/rest/v1/${path}`, {
    ...opts,
    signal: ctl?.signal,
    headers: {
      apikey: SUPA_KEY,
      Authorization: `Bearer ${SUPA_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(opts.headers || {}),
    },
  });
  } finally { if (timer) clearTimeout(timer); }
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const t = await res.text();
  return t ? JSON.parse(t) : [];
}

// 1回に返る件数には上限（1000件）があるので、ページを分けて全部取る
export async function sbAll(path, page = 1000) {
  const out = [];
  for (let from = 0; ; from += page) {
    const rows = await sb(path, { headers: { Range: `${from}-${from + page - 1}`, "Range-Unit": "items" } });
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

// ---- 端末キャッシュ（通信できないときの表示用） ----
const cacheGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const cacheSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// ---- 名簿 ----
export async function fetchRoster() {
  try {
    const rows = await sb("roster?select=*&order=created_at.asc");
    cacheSet("kgf2_roster", rows);
    return rows;
  } catch (e) {
    return cacheGet("kgf2_roster", []);
  }
}
export const cachedRoster = () => cacheGet("kgf2_roster", []);

export async function saveAthlete(a) {
  const body = {
    id: a.id, name: a.name, position: a.position ?? "", height: a.height ?? "", goal: a.goal || "bulk",
    grade: a.grade ?? null, grade_base_year: a.grade_base_year ?? null,
  };
  if (a.coach_comment !== undefined) body.coach_comment = a.coach_comment;
  await sb("roster?on_conflict=id", { method: "POST", body: JSON.stringify(body), headers: { Prefer: "resolution=merge-duplicates,return=representation" } });
}
export async function updateAthlete(id, patch) {
  await sb(`roster?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function deleteAthlete(id) {
  // 記録は残し、名簿からだけ外す
  await sb(`roster?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
}

// ---- 体調の記録 ----
// 一覧用は軽い列だけ取る（食事の中身は除く）
const LIGHT = "athlete_id,record_date,weight,sleep,fatigue,stamina,kcal_total,pain,throwing_status,memo,saved,snacks,meals,practice:data->>practice,updated_at";
export async function fetchRecordsSince(fromDate) {
  const rows = await sbAll(`records?select=${LIGHT}&record_date=gte.${fromDate}&order=record_date.asc,id.asc`);
  return dedupe(rows);
}
// 変わった行だけ取ってくる：更新時刻が「手元のいちばん新しい更新」より少し前（端末の時計ずれ分）以降の行
const SKEW = 2 * 864e5;
const maxUpd = rows => rows.reduce((m, r) => (r.updated_at && r.updated_at > m ? r.updated_at : m), "");
const sinceOf = rows => { const m = maxUpd(rows); return m ? new Date(Math.min(Date.parse(m), Date.now()) - SKEW).toISOString() : null; }; // 未来の時刻が混じっていても取りこぼさない

// 選手の記録：手元に保存した分をすぐ出し、裏で「変わった分だけ」取りに行く（12時間ごとに全部取り直す）
const RKEY = id => "kgf2_recs2_" + id;
// 1台を何人かで使っても容量があふれないよう、手元に残すのは最近開いた3人分まで（記録の送信待ちなど大事な保存を邪魔しない）
function keepCache(key, val) {
  try {
    const ks = Object.keys(localStorage);
    ks.filter(k => k.startsWith("kgf2_recs_")).forEach(k => localStorage.removeItem(k)); // 前の形式の残り
    const mine = ks.filter(k => k.startsWith("kgf2_recs2_") && k !== key)
      .map(k => [k, (() => { try { return JSON.parse(localStorage.getItem(k)).u || 0; } catch { return 0; } })()])
      .sort((a, b) => b[1] - a[1]);
    mine.slice(2).forEach(([k]) => localStorage.removeItem(k));
    localStorage.setItem(key, JSON.stringify({ ...val, u: Date.now() }));
  } catch { try { localStorage.removeItem(key); } catch {} }
}
export function cachedAthleteRecords(athleteId) {
  const c = cacheGet(RKEY(athleteId), null);
  return c && Array.isArray(c.rows) ? withPending(c.rows, athleteId) : null;
}
export async function fetchAthleteRecords(athleteId, { full = false } = {}) {
  const key = RKEY(athleteId), base = `records?select=*&athlete_id=eq.${encodeURIComponent(athleteId)}`;
  const c = cacheGet(key, null);
  try {
    let rows, t;
    const since = c && c.rows?.length ? sinceOf(c.rows) : null;
    if (!full && since && Date.now() - c.t < 12 * 3600e3) {
      const diff = await sbAll(`${base}&updated_at=gt.${encodeURIComponent(since)}&order=record_date.asc,id.asc`);
      rows = dedupe([...c.rows, ...diff]); t = c.t;
    } else {
      rows = dedupe(await sbAll(`${base}&order=record_date.asc,id.asc`)); t = Date.now();
    }
    rows.sort((a, b) => (a.record_date < b.record_date ? -1 : a.record_date > b.record_date ? 1 : 0));
    keepCache(key, { t, rows: rows.slice(-150) });
    return withPending(rows, athleteId);
  } catch (e) {
    return withPending(c?.rows || [], athleteId);
  }
}
// 指導者：期間内で変わった行だけ
export async function fetchRecordsChanged(fromDate, rows) {
  const since = sinceOf(rows);
  if (!since) return fetchRecordsSince(fromDate);
  const diff = await sbAll(`records?select=${LIGHT}&record_date=gte.${fromDate}&updated_at=gt.${encodeURIComponent(since)}&order=record_date.asc,id.asc`);
  if (!diff.length) return rows;
  return dedupe([...rows, ...diff]).sort((a, b) => (a.record_date < b.record_date ? -1 : a.record_date > b.record_date ? 1 : 0));
}
// 同じ選手・同じ日の行が複数ある場合は、最後に保存したものを使う
export function dedupe(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = r.athlete_id + "|" + r.record_date;
    const p = m.get(k);
    if (!p || String(r.updated_at || r.created_at || "") >= String(p.updated_at || p.created_at || "")) m.set(k, r);
  }
  return [...m.values()].sort((a, b) => (a.record_date < b.record_date ? -1 : a.record_date > b.record_date ? 1 : 0));
}

// 保存。通信できないときは端末にためて、次に開いたときに送る
const QKEY = "kgf2_queue";
export function rowFromRecord(athlete, date, rec, kcal) {
  return {
    athlete_id: athlete.id,
    athlete_name: athlete.name,
    record_date: date,
    data: rec,
    weight: parseFloat(rec.weight) || null,
    sleep: parseFloat(rec.sleep) || null,
    fatigue: rec.fatigue ?? null,
    stamina: rec.stamina ?? null,
    kcal_total: kcal || null,
    meals: rec.meals || null,
    snacks: rec.snacks || null,
    pain: rec.pain || null,
    throwing_status: rec.throwingStatus || null,
    memo: rec.memo || null,
    saved: !!rec.saved,
    updated_at: new Date().toISOString(),
  };
}
// 同じ選手・同じ日の行は1つだけ。あれば上書き、なければ追加を1回の通信で行う
async function postRow(row) {
  let res;
  try {
    res = await sb("records?on_conflict=athlete_id,record_date&select=athlete_id,record_date,updated_at", {
      method: "POST", body: JSON.stringify(row), headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    });
  } catch (e) {
    // 一意の制約がまだ無いデータベース向け（上書き→なければ追加）
    if (!/42P10|on_conflict|unique|exclusion/i.test(String(e.message))) throw e;
    const q = `records?athlete_id=eq.${encodeURIComponent(row.athlete_id)}&record_date=eq.${row.record_date}`;
    res = await sb(q + "&select=athlete_id,record_date,updated_at", { method: "PATCH", body: JSON.stringify(row) });
    if (!(Array.isArray(res) && res.length)) res = await sb("records?select=athlete_id,record_date,updated_at", { method: "POST", body: JSON.stringify(row) });
  }
  // 保存できたかを返ってきた行で確認する
  const ok = Array.isArray(res) && res.some(r => r.athlete_id === row.athlete_id && r.record_date === row.record_date);
  if (!ok) throw new Error("保存の確認ができませんでした");
}
const wait = ms => new Promise(r => setTimeout(r, ms));
let flushing = null;
const listeners = new Set();
const notify = () => { const n = pendingCount(); listeners.forEach(f => { try { f(n); } catch {} }); };
export const onPending = f => { listeners.add(f); return () => listeners.delete(f); };
export async function saveRecordRow(row) {
  // 失敗しても2回までやり直す
  for (const ms of [0, 1500, 4000]) {
    if (ms) await wait(ms);
    try {
      await postRow(row);
      cacheSet(QKEY, cacheGet(QKEY, []).filter(r => !(r.athlete_id === row.athlete_id && r.record_date === row.record_date)));
      notify();
      return true;
    } catch (e) {}
  }
  const q = cacheGet(QKEY, []).filter(r => !(r.athlete_id === row.athlete_id && r.record_date === row.record_date));
  q.push(row);
  cacheSet(QKEY, q);
  notify();
  return false;
}
export function flushQueue() {
  if (flushing) return flushing;
  flushing = (async () => {
    const q = cacheGet(QKEY, []);
    if (!q.length) return 0;
    let sent = 0;
    for (const r of q) {
      try {
        await postRow(r);
        sent++;
        // 送っている間に同じ日を保存し直していたら、そちらを残す
        cacheSet(QKEY, cacheGet(QKEY, []).filter(x => !(x.athlete_id === r.athlete_id && x.record_date === r.record_date && x.updated_at === r.updated_at)));
      } catch {}
    }
    notify();
    return sent;
  })().finally(() => { flushing = null; });
  return flushing;
}
export const pendingCount = () => cacheGet(QKEY, []).length;
export const pendingFor = athleteId => cacheGet(QKEY, []).filter(r => r.athlete_id === athleteId);
// まだ送れていない記録も画面には出す（同じ日なら新しい方）
function withPending(rows, athleteId) {
  const pend = pendingFor(athleteId);
  if (!pend.length) return rows;
  return dedupe([...rows, ...pend.map(r => ({ ...r, _pending: true }))]);
}

// ---- フィジカル（体力測定・VALD・InBody） ----
// フィジカル（InBody・測定）はあまり変わらないので、10分以内に取ったものはそのまま使う
export const cachedPhysical = () => cacheGet("kgf2_phys", null);
export async function fetchPhysical({ maxAge = 10 * 60e3 } = {}) {
  try { const t = Number(localStorage.getItem("kgf2_phys_t") || 0); const c = cacheGet("kgf2_phys", null); if (c && Date.now() - t < maxAge) return c; } catch {}
  try {
    const [inbody, recs, meta, players] = await Promise.all([
      sbAll("phys_inbody?select=date,pid,data&order=date.asc,pid.asc"),
      sbAll("phys_records?select=app,sess,pid,data&order=sess.asc,pid.asc"),
      sb("phys_meta?select=app,key,data"),
      sb("phys_players?select=pid,name,grade,active"),
    ]);
    const out = { inbody, recs, meta, players };
    cacheSet("kgf2_phys", out); try { localStorage.setItem("kgf2_phys_t", String(Date.now())); } catch {}
    return out;
  } catch (e) {
    return cacheGet("kgf2_phys", { inbody: [], recs: [], meta: [], players: [] });
  }
}

// ---- チーム設定（目標カロリーなど） ----
export async function fetchTeamSettings() {
  try {
    const rows = await sb("phys_meta?app=eq.cond&key=eq.set&select=data");
    const v = rows?.[0]?.data || null;
    if (v) cacheSet("kgf2_set", v);
    return v;
  } catch { return cacheGet("kgf2_set", null); }
}
export async function saveTeamSettings(data) {
  await sb("phys_meta?on_conflict=app,key", {
    method: "POST",
    body: JSON.stringify({ app: "cond", key: "set", data, updated_at: new Date().toISOString() }),
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
  });
  cacheSet("kgf2_set", data);
}

// ---- プッシュ通知 ----
const FN = `${SUPA_URL}/functions/v1/remind`;
async function fn(body) {
  const r = await fetch(FN, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${SUPA_KEY}`, apikey: SUPA_KEY, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}
export const pushPublicKey = () => fn(null).then(j => j.publicKey);
export const pushTest = endpoint => fn({ action: "test", endpoint });
export const pushSendNow = (dry = false) => fn({ action: "send", dry });
export async function savePushSub(athleteId, sub) {
  const j = sub.toJSON();
  await sb("push_subs?on_conflict=endpoint", {
    method: "POST",
    body: JSON.stringify({ endpoint: j.endpoint, athlete_id: athleteId, sub: j, ua: navigator.userAgent.slice(0, 200), updated_at: new Date().toISOString() }),
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
  });
}
export const deletePushSub = endpoint => sb(`push_subs?endpoint=eq.${encodeURIComponent(endpoint)}`, { method: "DELETE" });
export const fetchPushSubs = () => sb("push_subs?select=athlete_id,updated_at").catch(() => []);
export const fetchPushLog = () => sb("push_log?select=day,slot,sent,failed,targets,created_at&order=created_at.desc&limit=10").catch(() => []);

// ---- 食事の言葉（覚えた言い方） ----
export const cachedAlias = () => cacheGet("kgf2_alias", []);
export async function fetchFoodAlias() {
  try { const rows = await sb("food_alias?select=word,food,kcal,label,source,votes,updated_at"); cacheSet("kgf2_alias", rows); return rows; }
  catch { return cachedAlias(); }
}
export async function saveFoodAlias(a) {
  await sb("food_alias?on_conflict=word", { method: "POST", body: JSON.stringify({ ...a, source: "coach", updated_at: new Date().toISOString() }), headers: { Prefer: "resolution=merge-duplicates,return=representation" } });
}
export async function deleteFoodAlias(word) {
  await sb(`food_alias?word=eq.${encodeURIComponent(word)}`, { method: "DELETE" });
}
export async function fetchFoodVotes() {
  try { return await sbAll("food_votes?select=word,raw,choice,kind,athlete_id,created_at&order=created_at.desc"); } catch { return []; }
}

// その日に記録を出した選手（トップ画面の「昨日まだの人」用）
export async function fetchSubmitted(day) {
  const key = "kgf2_sub_" + day;
  try { const rows = await sb(`records?select=athlete_id&record_date=eq.${day}&saved=eq.true`); const ids = rows.map(r => r.athlete_id); cacheSet(key, ids); return ids; }
  catch { return cacheGet(key, null); }
}

// その日の記録（トップ画面の「まだの人」用。体重・睡眠・食事の有無だけ使う）
export async function fetchDayRows(day) {
  const key = "kgf2_day_" + day;
  try {
    const rows = await sb(`records?select=athlete_id,weight,sleep,meals,saved&record_date=eq.${day}&saved=eq.true`);
    const slim = rows.map(r => ({ id: r.athlete_id, w: r.weight > 0, s: r.sleep > 0, m: ["morning", "lunch", "dinner"].filter(k => (r.meals?.[k]?.items || []).length > 0 || Number(r.meals?.[k]?.kcal) > 0) }));
    cacheSet(key, slim); return slim;
  } catch { return cacheGet(key, null); }
}

// ---- 部員連絡（チャット）：中身は chat 関数を通してだけ読み書きする ----
export async function chatCall(action, payload = {}) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(`${SUPA_URL}/functions/v1/chat`, { method: "POST", signal: ctl?.signal, headers: { Authorization: `Bearer ${SUPA_KEY}`, apikey: SUPA_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || String(r.status)); e.relogin = !!j.relogin; e.status = r.status; throw e; }
    return j;
  } finally { if (timer) clearTimeout(timer); }
}
const TKEY = id => "kgf2_chat_" + id;
export const chatToken = id => { try { return localStorage.getItem(TKEY(id)); } catch { return null; } };
export const setChatToken = (id, t) => { try { t ? localStorage.setItem(TKEY(id), t) : localStorage.removeItem(TKEY(id)); } catch {} };
