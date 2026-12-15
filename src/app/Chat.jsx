// 部員連絡（LINEのようなトーク）。選手も指導者も一人ずつ自分の4桁の番号でログイン
import { useEffect, useRef, useState, useCallback } from "react";
import { chatCall, chatToken, setChatToken } from "./api.js";
import { Spinner, toast, Header } from "./ui.jsx";
import NotifyCard from "./Notify.jsx";
import { go, up, back } from "./App.jsx";

const isCoachId = s => s === "coach" || String(s || "").startsWith("c_");
const CKEY = "kgf2_chat_coach_id";
export const getCoachId = () => { try { return localStorage.getItem(CKEY) || (chatToken("coach") ? "coach" : null); } catch { return null; } };
export const setCoachId = v => { try { v ? localStorage.setItem(CKEY, v) : localStorage.removeItem(CKEY); } catch {} };

const hm = iso => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
const dayLabel = iso => { const d = new Date(iso), t = new Date(); const s = (a, b) => a.toDateString() === b.toDateString(); const y = new Date(t); y.setDate(t.getDate() - 1); return s(d, t) ? "今日" : s(d, y) ? "昨日" : `${d.getMonth() + 1}/${d.getDate()}(${"日月火水木金土"[d.getDay()]})`; };

// ログイン（はじめては番号を決める）
export function Gate({ id, coach, title, onToken, onBack }) {
  const [has, setHas] = useState(null);
  const [pin, setPin] = useState(""), [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { chatCall("status", { id }).then(r => setHas(r.hasPin)).catch(() => setHas(true)); }, [id]);
  const ok = /^\d{4}$/.test(pin);
  const go = async () => {
    setErr("");
    if (!has && pin !== pin2) return setErr("番号が一致しません");
    setBusy(true);
    try { const r = await chatCall(has ? "login" : "setpin", { id, pin }); setChatToken(id, r.token); onToken(r.token); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (has == null) return <Spinner />;
  const lab = "4桁の番号";
  return (
    <div className="card chat-gate">
      <h2>{title ? "💬 " + title + "さん：" : "💬 連絡："}{has ? `${lab}を入れる` : `${lab}を決める`}</h2>
      <div className="small muted" style={{ lineHeight: 1.7, marginBottom: 10 }}>
        {has ? `連絡を見るには${lab}が必要です。` : coach
          ? "自分だけの4桁の番号を決めてください。ほかの指導者とも共有しないでください。忘れたらほかの指導者がリセットできます。"
          : "自分だけの4桁の番号を決めてください。ほかの人に教えないこと。忘れたら指導者に言えばリセットできます。"}
      </div>
      <input className="input" type="tel" inputMode="numeric" maxLength={4} placeholder={lab} value={pin}
        onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} onKeyDown={e => e.key === "Enter" && has && ok && go()} style={{ letterSpacing: 8, fontSize: 22, textAlign: "center" }} />
      {!has && <input className="input" type="tel" inputMode="numeric" maxLength={4} placeholder="もう一度" value={pin2}
        onChange={e => setPin2(e.target.value.replace(/\D/g, "").slice(0, 4))} style={{ letterSpacing: 8, fontSize: 22, textAlign: "center", marginTop: 8 }} />}
      {err && <div className="small" style={{ color: "var(--red)", fontWeight: 800, marginTop: 8 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 12 }} disabled={!ok || busy} onClick={go}>{busy ? "確認中…" : has ? "ひらく" : "この番号にする"}</button>
      {onBack && <button className="link small" style={{ marginTop: 10 }} onClick={onBack}>‹ 名前を選び直す</button>}
    </div>
  );
}

// 指導者：自分の名前を選ぶ（最初の1人はここで登録）
export function CoachPick({ onPick, onToken }) {
  const [list, setList] = useState(null);
  const [name, setName] = useState(""), [pin, setPin] = useState(""), [pin2, setPin2] = useState("");
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { chatCall("coaches").then(r => setList(r.coaches)).catch(e => setErr(e.message)); }, []);
  if (!list) return err ? <div className="card small">{err}</div> : <Spinner />;
  if (!list.length) {
    const first = async () => {
      setErr(""); if (pin !== pin2) return setErr("番号が一致しません");
      setBusy(true);
      try { const r = await chatCall("addcoach", { name, pin }); setChatToken(r.id, r.token); onToken(r.id, r.token); } catch (e) { setErr(e.message); }
      setBusy(false);
    };
    const num = v => v.replace(/\D/g, "").slice(0, 4);
    return (
      <div className="card chat-gate">
        <h2>💬 連絡：最初の指導者を登録</h2>
        <div className="small muted" style={{ lineHeight: 1.7, marginBottom: 10 }}>自分の名前と、自分だけの4桁の番号を決めてください。ほかの指導者は、登録後にこの画面から追加できます。</div>
        <input className="input" placeholder="名前（例：羽鳥）" value={name} onChange={e => setName(e.target.value)} />
        <input className="input" type="tel" inputMode="numeric" placeholder="4桁の番号" value={pin} onChange={e => setPin(num(e.target.value))} style={{ marginTop: 8, letterSpacing: 8, fontSize: 22, textAlign: "center" }} />
        <input className="input" type="tel" inputMode="numeric" placeholder="もう一度" value={pin2} onChange={e => setPin2(num(e.target.value))} style={{ marginTop: 8, letterSpacing: 8, fontSize: 22, textAlign: "center" }} />
        {err && <div className="small" style={{ color: "var(--red)", fontWeight: 800, marginTop: 8 }}>{err}</div>}
        <button className="btn block" style={{ marginTop: 12 }} disabled={!name.trim() || pin.length !== 4 || busy} onClick={first}>登録する</button>
      </div>
    );
  }
  return (
    <div className="card chat-gate">
      <h2>💬 連絡：あなたはどの指導者ですか？</h2>
      <div className="chips" style={{ marginTop: 6 }}>{list.map(c => <button key={c.id} className="chip" style={{ fontSize: 16, padding: "8px 14px" }} onClick={() => onPick(c)}>{c.name}{c.hasPin ? "" : "（番号まだ）"}</button>)}</div>
      <div className="small muted" style={{ lineHeight: 1.7, marginTop: 12 }}>名前がないときは、登録済みの指導者に「連絡」タブの下から追加してもらってください。</div>
    </div>
  );
}

// 指導者だけの道具：通知・指導者の管理・番号リセット
function CoachTools({ token, me, roster }) {
  const [list, setList] = useState([]);
  const [nm, setNm] = useState(""), [q, setQ] = useState("");
  const load = () => chatCall("coaches").then(r => setList(r.coaches)).catch(() => {});
  useEffect(() => { load(); }, []);
  const add = async () => { try { await chatCall("addcoach", { token, name: nm }); toast(`${nm}さんを追加しました。本人の端末で名前を選んで番号を決めてもらってください`); setNm(""); load(); } catch (e) { toast(e.message); } };
  const reset = async (id, name) => {
    if (!confirm(`${name}の連絡用の番号をリセットしますか？\nその人は今ログインしている端末からも出され、次に開いたときに新しい番号を決め直します。`)) return;
    try { await chatCall("reset", { token, target: id }); toast(`${name}の番号をリセットしました`); setQ(""); load(); } catch (e) { toast(e.message); }
  };
  const remove = async c => {
    if (!confirm(`${c.name}さんを指導者から外しますか？\n連絡は見られなくなります（送ったメッセージは残ります）。`)) return;
    try { await chatCall("removecoach", { token, target: c.id }); toast(`${c.name}さんを外しました`); load(); } catch (e) { toast(e.message); }
  };
  const hit = q ? roster.filter(a => a.name.includes(q)).slice(0, 8) : [];
  return (
    <>
      <NotifyCard athlete={{ id: me }} always title="🔔 選手からの連絡を通知する" desc="メッセージが来たら、この端末に通知が届きます。" onText="連絡が来たらこの端末に通知されます" />
      <div className="card flat">
        <h2>👔 指導者</h2>
        {list.map(c => (
          <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
            <b style={{ flex: 1 }}>{c.name}{c.id === me && <span className="tiny muted">（自分）</span>}{!c.hasPin && <span className="tiny muted">　番号まだ</span>}</b>
            {c.hasPin && <button className="btn sm ghost" onClick={() => reset(c.id, c.name + "さん")}>番号リセット</button>}
            {c.id !== me && <button className="btn sm ghost" onClick={() => remove(c)}>外す</button>}
          </div>
        ))}
        <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
          <input className="input" placeholder="追加する指導者の名前" value={nm} onChange={e => setNm(e.target.value)} />
          <button className="btn" style={{ whiteSpace: "nowrap", flex: "none" }} disabled={!nm.trim()} onClick={add}>追加</button>
        </div>
        <div className="tiny muted" style={{ marginTop: 6, lineHeight: 1.6 }}>追加した人は、自分の端末で「連絡」を開き、名前を選んで自分の番号を決めます。</div>
      </div>
      <div className="card flat">
        <h2>🔑 選手が番号を忘れたとき</h2>
        <input className="input" placeholder="名前で探す" value={q} onChange={e => setQ(e.target.value)} />
        <div className="chips" style={{ marginTop: 8 }}>{hit.map(a => <button key={a.id} className="chip" onClick={() => reset(a.id, a.name)}>{a.name} をリセット</button>)}</div>
      </div>
    </>
  );
}

// トークの一覧
function RoomList({ token, coach, roster, onOpen, onLogout }) {
  const [data, setData] = useState(null);
  const [newDm, setNewDm] = useState(false);
  const [mgrs, setMgrs] = useState([]);
  useEffect(() => { if (coach) chatCall("managers").then(r => setMgrs(r.managers)).catch(() => {}); }, [coach]);
  const load = useCallback(() => chatCall("rooms", { token }).then(setData).catch(e => { if (e.relogin) onLogout(); }), [token]);
  useEffect(() => { load(); const iv = setInterval(() => document.visibilityState === "visible" && load(), 15000); const v = () => document.visibilityState === "visible" && load(); document.addEventListener("visibilitychange", v); return () => { clearInterval(iv); document.removeEventListener("visibilitychange", v); }; }, [load]);
  if (!data) return <Spinner />;
  const groups = data.rooms.filter(r => !r.room.startsWith("dm:")), dms = data.rooms.filter(r => r.room.startsWith("dm:")).sort((a, b) => (b.last?.id || 0) - (a.last?.id || 0));
  const Row = r => (
    <button key={r.room} className="chat-room" onClick={() => onOpen(r)}>
      <span className="chat-av">{r.room === "team" ? "⚾" : r.room === "mgr" ? "📋" : r.room.startsWith("dm:") ? (coach ? r.name.slice(0, 1) : "👤") : r.name.slice(0, 1)}</span>
      <span className="chat-rm">
        <b>{r.name}</b>
        <span>{r.last ? `${r.last.sender_name}：${r.last.image ? "📷 画像" : r.last.body}` : "まだメッセージはありません"}</span>
      </span>
      <span className="chat-rt">{r.last && <small>{dayLabel(r.last.created_at) === "今日" ? hm(r.last.created_at) : dayLabel(r.last.created_at)}</small>}{r.unread > 0 && <em>{r.unread}</em>}</span>
    </button>
  );
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="chat-sec">グループ</div>
      {groups.map(Row)}
      <div className="chat-sec" style={{ display: "flex", alignItems: "center" }}>個別{coach && <button className="chip" style={{ marginLeft: "auto" }} onClick={() => setNewDm(v => !v)}>＋ 選手に個別で送る</button>}</div>
      {coach && newDm && (
        <div className="chips" style={{ padding: "6px 12px 10px" }}>
          {roster.map(a => <button key={a.id} className="chip" onClick={() => onOpen({ room: "dm:" + a.id, name: a.name })}>{a.name}</button>)}
          {mgrs.map(a => <button key={a.id} className="chip" onClick={() => onOpen({ room: "dm:" + a.id, name: a.name + (a.role === "staff" ? "（学生コーチ）" : "（マネージャー）") })}>📋 {a.name}</button>)}
        </div>
      )}
      {dms.length ? dms.map(Row) : <div className="small muted" style={{ padding: "10px 14px" }}>{coach ? "まだ個別のやり取りはありません" : "指導者に個別で連絡できます"}</div>}
      <div style={{ padding: "10px 14px", borderTop: "1px solid var(--line)" }}><button className="link small" onClick={onLogout}>この端末でログアウト</button></div>
    </div>
  );
}

// 画像：端末で縮小してから送る（長い辺1600px・JPEG）
export async function shrink(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { src = await new Promise((ok, ng) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ng; im.src = URL.createObjectURL(file); }); }
  const w0 = src.width, h0 = src.height, k = Math.min(1, 1600 / Math.max(w0, h0));
  const c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  let q = 0.82, out = c.toDataURL("image/jpeg", q);
  while (out.length > 1_400_000 && q > 0.45) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
  return out;
}
// 画像は見るときだけ一時URLをもらう（1時間有効。50分は使い回す）
const IMG = new Map();
function ChatImage({ token, room, id, onOpen, onDouble }) {
  const [url, setUrl] = useState(() => { const c = IMG.get(id); return c && c.t > Date.now() - 50 * 60e3 ? c.url : null; });
  const [bad, setBad] = useState(false);
  useEffect(() => { if (url) return; let live = true; chatCall("img", { token, room, id }).then(r => { IMG.set(id, { url: r.url, t: Date.now() }); live && setUrl(r.url); }).catch(() => live && setBad(true)); return () => { live = false; }; }, [id]);
  if (bad) return <div className="chat-bubble">📷 画像を読み込めませんでした</div>;
  if (!url) return <div className="chat-img wait">📷</div>;
  return <img className="chat-img" src={url} alt="画像" onClick={() => onOpen(url)} onDoubleClick={onDouble} onError={() => { IMG.delete(id); setBad(true); }} />;
}

// トーク画面
function Room({ token, room, name, me, coach, onBack, onLogout }) {
  const [msgs, setMsgs] = useState(null);
  const [members, setMembers] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState(null);
  const [view, setView] = useState(null);
  const fileRef = useRef(null);
  const end = useRef(null), lastId = useRef(0);
  const markRead = id => id && chatCall("read", { token, room, last: id }).catch(() => {});
  const load = useCallback(async (full) => {
    try {
      const r = await chatCall("messages", { token, room, after: full ? 0 : lastId.current });
      setMembers(r.members);
      if (!full && !r.messages.length) return; // 新しいのがなければ何もしない
      setMsgs(prev => {
        const base = full || !prev ? [] : prev;
        const byId = new Map(base.map(m => [m.id, m]));
        r.messages.forEach(m => byId.set(m.id, m));
        const out = [...byId.values()].sort((a, b) => a.id - b.id);
        const top = out[out.length - 1]?.id || 0;
        if (top > lastId.current) { lastId.current = top; markRead(top); setTimeout(() => end.current?.scrollIntoView({ block: "end" }), 30); }
        return out;
      });
    } catch (e) { if (e.relogin) onLogout(); }
  }, [token, room]);
  useEffect(() => { // 4秒ごとに新しい分だけ、30秒ごとに全部（既読の数を更新）。画面を閉じている間は止める
    lastId.current = 0; load(true);
    let n = 0;
    const iv = setInterval(() => { if (document.visibilityState !== "visible") return; n++; load(n % 8 === 0); }, 4000);
    const v = () => document.visibilityState === "visible" && load(true);
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", v); };
  }, [load]);
  const send = async () => {
    const body = text.trim(); if (!body || busy) return;
    setBusy(true);
    try { await chatCall("send", { token, room, body }); setText(""); await load(true); }
    catch (e) { toast("送れませんでした：" + e.message); }
    setBusy(false);
  };
  const sendImage = async e => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f || busy) return;
    if (!/^image\//.test(f.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(f.name)) return toast("画像を選んでください");
    setBusy(true);
    try { const data = await shrink(f); await chatCall("sendimg", { token, room, data }); await load(true); }
    catch (err) { toast("画像を送れませんでした：" + (err.message || "この形式は使えません")); }
    setBusy(false);
  };
  const del = async m => { if (!confirm("このメッセージを消しますか？")) return; try { await chatCall("delete", { token, room, id: m.id }); load(true); } catch (e) { toast(e.message); } };
  const readers = async m => { try { setWho({ m, ...(await chatCall("readers", { token, room, id: m.id })) }); } catch (e) { toast(e.message); } };
  let lastDay = "";
  return (
    <div className="chat-room-page">
      <div className="chat-top">
        <button className="btn sm ghost" data-back onClick={onBack}>‹ 一覧</button>
        <b>{name}</b>
        <span className="tiny muted" style={{ marginLeft: "auto" }}>{room.startsWith("dm:") ? "個別" : `${members + 1}人`}</span>
      </div>
      <div className="chat-msgs">
        {!msgs ? <Spinner /> : !msgs.length ? <div className="small muted" style={{ textAlign: "center", padding: 30 }}>まだメッセージはありません</div> : msgs.map(m => {
          const mine = m.sender === me, d = dayLabel(m.created_at), showDay = d !== lastDay; lastDay = d;
          return (
            <div key={m.id}>
              {showDay && <div className="chat-day"><span>{d}</span></div>}
              <div className={"chat-msg" + (mine ? " mine" : "") + (isCoachId(m.sender) ? " coach" : "")}>
                {!mine && <div className="chat-from">{m.sender_name}{isCoachId(m.sender) ? "（指導者）" : ""}</div>}
                <div className="chat-line">
                  {mine && <div className="chat-meta">
                    {m.read != null && members > 0 && (coach
                      ? <button className="link tiny" onClick={() => readers(m)}>既読 {m.read}{room.startsWith("dm:") ? "" : `/${members}`}</button>
                      : <span>{m.read > 0 ? (room.startsWith("dm:") ? "既読" : `既読 ${m.read}`) : ""}</span>)}
                    <span>{hm(m.created_at)}</span>
                  </div>}
                  {m.image
                    ? <ChatImage token={token} room={room} id={m.id} onOpen={setView} onDouble={() => (mine || coach) && del(m)} />
                    : <div className="chat-bubble" onDoubleClick={() => (mine || coach) && del(m)}>{m.body}</div>}
                  {!mine && <div className="chat-meta"><span>{hm(m.created_at)}</span></div>}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div className="chat-input">
        <button className="chat-pic" aria-label="画像を送る" disabled={busy} onClick={() => fileRef.current?.click()}>📷</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={sendImage} />
        <textarea className="input" rows={1} value={text} placeholder="メッセージ" onChange={e => setText(e.target.value)} />
        <button className="btn" disabled={!text.trim() || busy} onClick={send}>{busy ? "…" : "送信"}</button>
      </div>
      {view && (
        <div className="chat-view" onClick={() => setView(null)}>
          <img src={view} alt="画像" />
          <button className="btn sm ghost">✕ 閉じる</button>
        </div>
      )}
      {who && (
        <div className="chat-who" onClick={() => setWho(null)}>
          <div className="card" onClick={e => e.stopPropagation()}>
            <h2>既読 {who.read.length}人／未読 {who.unread.length}人</h2>
            <div className="small" style={{ lineHeight: 1.8 }}><b>未読：</b>{who.unread.join("・") || "なし"}</div>
            <div className="small muted" style={{ lineHeight: 1.8, marginTop: 6 }}><b>既読：</b>{who.read.join("・") || "なし"}</div>
            <button className="btn block" style={{ marginTop: 10 }} onClick={() => setWho(null)}>閉じる</button>
          </div>
        </div>
      )}
    </div>
  );
}

// 画面全体。id＝選手ID（指導者は 'coach'）
const roomName = (room, coach, roster) => room === "team" ? "⚾ 全体" : room === "mgr" ? "📋 マネージャー" : /^g\d$/.test(room) ? room[1] + "年" : room.startsWith("dm:") ? (coach ? roster.find(a => a.id === room.slice(3))?.name || "個別" : "👤 指導者と個別") : room;

// 画面全体。開いているトークはURL（base/ルーム）で持つので、端末の「戻る」でも一覧に戻れる
export default function Chat({ id: playerId, coach, roster = [], initialRoom, base }) {
  const [cid, setCid] = useState(() => (coach ? getCoachId() : null));
  const [picked, setPicked] = useState(null); // 指導者：選んだ名前（ログイン前）
  const id = coach ? cid : playerId;
  const [token, setToken] = useState(() => (id ? chatToken(id) : null));
  const names = useRef({});
  let room = null;
  if (initialRoom) { try { room = decodeURIComponent(initialRoom); } catch { room = initialRoom; } }
  const logout = () => { if (id) setChatToken(id, null); setToken(null); if (coach) { setCoachId(null); setCid(null); setPicked(null); location.reload(); } else go(base); };
  const loggedIn = (who, t) => { if (coach) { setCoachId(who); setCid(who); } setToken(t); };
  if (!token) {
    if (coach && !picked) return <div className="page"><CoachPick onPick={c => setPicked(c)} onToken={loggedIn} /></div>;
    const gid = coach ? picked.id : playerId;
    return <div className="page"><Gate key={gid} id={gid} coach={coach} title={coach ? picked.name : null} onToken={t => loggedIn(gid, t)} onBack={coach ? () => setPicked(null) : null} /></div>;
  }
  if (room) return <Room key={room} token={token} room={room} name={names.current[room] || roomName(room, coach, roster)} me={id} coach={coach} onBack={() => back(base)} onLogout={logout} />;
  return <div className="page"><RoomList token={token} coach={coach} roster={roster} onOpen={r => { names.current[r.room] = r.name; go(base + "/" + encodeURIComponent(r.room)); }} onLogout={logout} />{coach && <CoachTools token={token} me={id} roster={roster} />}</div>;
}

// 指導者ページの鍵：入口のパスワード（4桁）。確認はサーバーで行う。
// 端末には残さないので、指導者ページを出てまた入るとき・アプリを開き直したときは毎回パスワードが必要
const GATE = "__gate";
let gateTok = null; // 指導者ページの鍵（メモリにだけ持つ。ウェイト体重の入力などに使う）
export const gateToken = () => gateTok;
export function CoachLock({ children }) {
  const [state, setState] = useState("need");
  const [pin, setPin] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { setChatToken(GATE, null); }, []); // 以前の「入ったまま」の記録を消す
  useEffect(() => { // アプリを5分以上閉じていたら、戻ったときにもう一度パスワード
    let hid = 0;
    const f = () => { if (document.visibilityState === "hidden") hid = Date.now(); else if (hid && Date.now() - hid > 5 * 60e3) { gateTok = null; setState("need"); setPin(""); } };
    document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f);
  }, []);
  const go = async () => {
    setErr(""); setBusy(true);
    try { const r = await chatCall("login", { id: GATE, pin }); gateTok = r.token; setState("ok"); }
    catch (e) { setErr(e.message); setPin(""); }
    setBusy(false);
  };
  if (state === "ok") return children;
  return (
    <div className="app">
      <Header sub="指導者" title="🔒 指導者ページ" onBack={() => up("/")} />
      <div className="page">
        {(
          <div className="card chat-gate">
            <h2>🔒 パスワードを入れてください</h2>
            <input className="input" type="password" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="パスワード" value={pin} autoFocus
              onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} onKeyDown={e => e.key === "Enter" && pin.length === 4 && go()} style={{ letterSpacing: 10, fontSize: 24, textAlign: "center" }} />
            {err && <div className="small" style={{ color: "var(--red)", fontWeight: 800, marginTop: 8 }}>{err.replace("番号", "パスワード")}</div>}
            <button className="btn block" style={{ marginTop: 12 }} disabled={pin.length !== 4 || busy} onClick={go}>{busy ? "確認中…" : "入る"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

export function lockCoach() { gateTok = null; up("/"); }
