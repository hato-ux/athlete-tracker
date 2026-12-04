// 部員連絡（LINEのようなトーク）。選手は4桁の番号、指導者は合言葉でログイン
import { useEffect, useRef, useState, useCallback } from "react";
import { chatCall, chatToken, setChatToken } from "./api.js";
import { Spinner, toast } from "./ui.jsx";

const hm = iso => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
const dayLabel = iso => { const d = new Date(iso), t = new Date(); const s = (a, b) => a.toDateString() === b.toDateString(); const y = new Date(t); y.setDate(t.getDate() - 1); return s(d, t) ? "今日" : s(d, y) ? "昨日" : `${d.getMonth() + 1}/${d.getDate()}(${"日月火水木金土"[d.getDay()]})`; };

// ログイン（はじめては番号を決める）
function Gate({ id, coach, onToken }) {
  const [has, setHas] = useState(null);
  const [pin, setPin] = useState(""), [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { chatCall("status", { id }).then(r => setHas(r.hasPin)).catch(() => setHas(true)); }, [id]);
  const ok = coach ? pin.length >= 4 : /^\d{4}$/.test(pin);
  const go = async () => {
    setErr("");
    if (!has && pin !== pin2) return setErr(coach ? "合言葉が一致しません" : "番号が一致しません");
    setBusy(true);
    try { const r = await chatCall(has ? "login" : "setpin", { id, pin }); setChatToken(id, r.token); onToken(r.token); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (has == null) return <Spinner />;
  const lab = coach ? "合言葉" : "4桁の番号";
  return (
    <div className="card chat-gate">
      <h2>💬 連絡{has ? `：${lab}を入れる` : `：${lab}を決める`}</h2>
      <div className="small muted" style={{ lineHeight: 1.7, marginBottom: 10 }}>
        {has ? `連絡を見るには${lab}が必要です。` : coach
          ? "指導者用の合言葉を決めてください（4文字以上）。ほかの指導者にも同じ合言葉を伝えてください。"
          : "自分だけの4桁の番号を決めてください。ほかの人に教えないこと。忘れたら指導者に言えばリセットできます。"}
      </div>
      <input className="input" type={coach ? "password" : "tel"} inputMode={coach ? undefined : "numeric"} maxLength={coach ? 32 : 4} placeholder={lab} value={pin}
        onChange={e => setPin(coach ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 4))} onKeyDown={e => e.key === "Enter" && has && ok && go()} style={{ letterSpacing: coach ? 0 : 8, fontSize: 22, textAlign: "center" }} />
      {!has && <input className="input" type={coach ? "password" : "tel"} inputMode={coach ? undefined : "numeric"} maxLength={coach ? 32 : 4} placeholder="もう一度" value={pin2}
        onChange={e => setPin2(coach ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 4))} style={{ letterSpacing: coach ? 0 : 8, fontSize: 22, textAlign: "center", marginTop: 8 }} />}
      {err && <div className="small" style={{ color: "var(--red)", fontWeight: 800, marginTop: 8 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 12 }} disabled={!ok || busy} onClick={go}>{busy ? "確認中…" : has ? "ひらく" : "この" + (coach ? "合言葉" : "番号") + "にする"}</button>
    </div>
  );
}

// トークの一覧
function RoomList({ token, coach, roster, onOpen, onLogout }) {
  const [data, setData] = useState(null);
  const [newDm, setNewDm] = useState(false);
  const load = useCallback(() => chatCall("rooms", { token }).then(setData).catch(e => { if (e.relogin) onLogout(); }), [token]);
  useEffect(() => { load(); const iv = setInterval(load, 15000); return () => clearInterval(iv); }, [load]);
  if (!data) return <Spinner />;
  const groups = data.rooms.filter(r => !r.room.startsWith("dm:")), dms = data.rooms.filter(r => r.room.startsWith("dm:")).sort((a, b) => (b.last?.id || 0) - (a.last?.id || 0));
  const Row = r => (
    <button key={r.room} className="chat-room" onClick={() => onOpen(r)}>
      <span className="chat-av">{r.room === "team" ? "⚾" : r.room.startsWith("dm:") ? (coach ? r.name.slice(0, 1) : "👤") : r.name.slice(0, 1)}</span>
      <span className="chat-rm">
        <b>{r.name}</b>
        <span>{r.last ? `${r.last.sender_name}：${r.last.body}` : "まだメッセージはありません"}</span>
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
        </div>
      )}
      {dms.length ? dms.map(Row) : <div className="small muted" style={{ padding: "10px 14px" }}>{coach ? "まだ個別のやり取りはありません" : "指導者に個別で連絡できます"}</div>}
      <div style={{ padding: "10px 14px", borderTop: "1px solid var(--line)" }}><button className="link small" onClick={onLogout}>この端末でログアウト</button></div>
    </div>
  );
}

// トーク画面
function Room({ token, room, name, me, coach, onBack, onLogout }) {
  const [msgs, setMsgs] = useState(null);
  const [members, setMembers] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState(null);
  const [cname, setCname] = useState(() => { try { return localStorage.getItem("kgf2_chat_name") || ""; } catch { return ""; } });
  const end = useRef(null), lastId = useRef(0);
  const markRead = id => id && chatCall("read", { token, room, last: id }).catch(() => {});
  const load = useCallback(async (full) => {
    try {
      const r = await chatCall("messages", { token, room, after: full ? 0 : lastId.current });
      setMembers(r.members);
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
  useEffect(() => { lastId.current = 0; load(true); const iv = setInterval(() => load(true), 6000); return () => clearInterval(iv); }, [load]);
  const send = async () => {
    const body = text.trim(); if (!body || busy) return;
    if (coach && !cname.trim()) return toast("先に自分の名前（例：羽鳥）を入れてください");
    setBusy(true);
    try { await chatCall("send", { token, room, body, name: cname }); setText(""); await load(true); }
    catch (e) { toast("送れませんでした：" + e.message); }
    setBusy(false);
  };
  const del = async m => { if (!confirm("このメッセージを消しますか？")) return; try { await chatCall("delete", { token, room, id: m.id }); load(true); } catch (e) { toast(e.message); } };
  const readers = async m => { try { setWho({ m, ...(await chatCall("readers", { token, room, id: m.id })) }); } catch (e) { toast(e.message); } };
  let lastDay = "";
  return (
    <div className="chat-room-page">
      <div className="chat-top">
        <button className="btn sm ghost" onClick={onBack}>‹ 一覧</button>
        <b>{name}</b>
        <span className="tiny muted" style={{ marginLeft: "auto" }}>{room.startsWith("dm:") ? "個別" : `${members + 1}人`}</span>
      </div>
      {coach && (
        <div className="chat-name">送る名前：<input className="input" value={cname} placeholder="例：羽鳥" onChange={e => { setCname(e.target.value); try { localStorage.setItem("kgf2_chat_name", e.target.value); } catch {} }} /></div>
      )}
      <div className="chat-msgs">
        {!msgs ? <Spinner /> : !msgs.length ? <div className="small muted" style={{ textAlign: "center", padding: 30 }}>まだメッセージはありません</div> : msgs.map(m => {
          const mine = m.sender === me, d = dayLabel(m.created_at), showDay = d !== lastDay; lastDay = d;
          return (
            <div key={m.id}>
              {showDay && <div className="chat-day"><span>{d}</span></div>}
              <div className={"chat-msg" + (mine ? " mine" : "") + (m.sender === "coach" ? " coach" : "")}>
                {!mine && <div className="chat-from">{m.sender_name}{m.sender === "coach" ? "（指導者）" : ""}</div>}
                <div className="chat-line">
                  {mine && <div className="chat-meta">
                    {m.read != null && members > 0 && (coach
                      ? <button className="link tiny" onClick={() => readers(m)}>既読 {m.read}{room.startsWith("dm:") ? "" : `/${members}`}</button>
                      : <span>{m.read > 0 ? (room.startsWith("dm:") ? "既読" : `既読 ${m.read}`) : ""}</span>)}
                    <span>{hm(m.created_at)}</span>
                  </div>}
                  <div className="chat-bubble" onDoubleClick={() => (mine || coach) && del(m)}>{m.body}</div>
                  {!mine && <div className="chat-meta"><span>{hm(m.created_at)}</span></div>}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div className="chat-input">
        <textarea className="input" rows={1} value={text} placeholder="メッセージ" onChange={e => setText(e.target.value)} />
        <button className="btn" disabled={!text.trim() || busy} onClick={send}>{busy ? "…" : "送信"}</button>
      </div>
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
export default function Chat({ id, coach, roster = [], initialRoom, onRoom }) {
  const [token, setToken] = useState(() => chatToken(id));
  const [open, setOpen] = useState(null);
  useEffect(() => { if (!initialRoom) return; let initial; try { initial = decodeURIComponent(initialRoom); } catch { initial = initialRoom; } if (initial) setOpen({ room: initial, name: initial === "team" ? "⚾ 全体" : /^g\d$/.test(initial) ? initial[1] + "年" : initial.startsWith("dm:") ? (coach ? roster.find(a => a.id === initial.slice(3))?.name || "個別" : "👤 指導者と個別") : initial }); }, [initialRoom]);
  const logout = () => { setChatToken(id, null); setToken(null); setOpen(null); };
  if (!token) return <div className="page"><Gate id={id} coach={coach} onToken={setToken} /></div>;
  if (open) return <Room token={token} room={open.room} name={open.name} me={id} coach={coach} onBack={() => { setOpen(null); onRoom?.(null); }} onLogout={logout} />;
  return <div className="page"><RoomList token={token} coach={coach} roster={roster} onOpen={r => { setOpen(r); onRoom?.(r.room); }} onLogout={logout} /></div>;
}
