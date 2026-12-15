// マネージャー：連絡とミーティングだけ使う（記録はつけない）。名前を選んで自分の4桁の番号で入る
import { useEffect, useState } from "react";
import { chatCall, chatToken, setChatToken } from "./api.js";
import { Header, TabBar, Spinner } from "./ui.jsx";
import Chat from "./Chat.jsx";
import Meeting from "./Meeting.jsx";
import Weigh from "./Weigh.jsx";
import { Gate } from "./Chat.jsx";
import NotifyCard from "./Notify.jsx";
import { useUnread } from "./badge.js";
import { swap, up, back, go } from "./App.jsx";

const KEY = "kgf2_mgr_id";
const getMgr = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };
const setMgr = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} };

function Pick({ onPick }) {
  const [list, setList] = useState(null), [err, setErr] = useState("");
  useEffect(() => { chatCall("managers").then(r => setList(r.managers)).catch(e => setErr(e.message)); }, []);
  return (
    <div className="app">
      <Header sub="マネージャー・学生コーチ" title="自分の名前を選ぶ" onBack={() => up("/")} />
      <div className="page">
        {err ? <div className="card small">{err}</div> : !list ? <Spinner /> : (
          <div className="card">
            <div className="chips">{list.map(m => <button key={m.id} className="chip" style={{ fontSize: 16, padding: "9px 16px" }} onClick={() => onPick(m)}>{m.grade ? m.grade + "年 " : ""}{m.name}{m.role === "staff" ? "（学生コーチ）" : ""}</button>)}</div>
            <div className="small muted" style={{ marginTop: 12, lineHeight: 1.7 }}>名前がないときは指導者に言ってください。</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ManagerApp({ route, roster = [] }) {
  const [me, setMe] = useState(getMgr);
  const tab = ["meet", "weigh"].includes(route[1]) ? route[1] : "chat";
  const [, bump] = useState(0);
  const unread = useUnread({ id: me?.id });
  if (!me) return <Pick onPick={m => { const v = { id: m.id, name: m.name, role: m.role }; setMgr(v); setMe(v); }} />;
  const change = () => { setChatToken(me.id, null); setMgr(null); setMe(null); };
  const sub = route.slice(2);
  const base = "/m/" + tab;
  const tabs = [
    { id: "chat", icon: "💬", label: "連絡", badge: unread.chat },
    { id: "meet", icon: "📝", label: "ミーティング", badge: unread.meet },
    { id: "weigh", icon: "🏋️", label: "ウェイト体重" },
  ];
  return (
    <div className="app">
      <Header sub={me.role === "staff" ? "学生コーチ" : "マネージャー"} title={me.name} onBack={() => (sub[0] ? back(base) : up("/"))}
        right={<button className="btn sm ghost" style={{ color: "#fff", borderColor: "rgba(255,255,255,.5)" }} onClick={() => confirm("名前を選び直しますか？") && change()}>名前を変える</button>} />
      {tab === "weigh"
        ? (chatToken(me.id) ? <Weigh key={me.id} roster={roster} tokens={[chatToken(me.id)]} /> : <div className="page"><Gate id={me.id} title={me.name} onToken={() => bump(x => x + 1)} /></div>)
        : tab === "meet"
        ? <Meeting key={me.id} id={me.id} base={base} sub={sub} />
        : <>
            <Chat key={me.id} id={me.id} initialRoom={sub[0]} base={base} />
            {!sub[0] && chatToken(me.id) && <div className="page" style={{ paddingTop: 0 }}><NotifyCard athlete={{ id: me.id }} always title="🔔 連絡が来たら通知する" desc="メッセージや新しいミーティング記事が来たら、この端末に通知が届きます。" onText="連絡が来たらこの端末に通知されます" /></div>}
          </>}
      <TabBar items={tabs} value={tab} onChange={t => swap("/m/" + t)} />
    </div>
  );
}
