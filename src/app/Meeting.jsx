// ミーティング（コラム）：指導者が書いた記事を、選手が記事のように読む
// 読み書きは chat 関数を通す（選手は連絡と同じ4桁の番号、指導者は自分の番号でログイン）
import { useEffect, useState, useCallback } from "react";
import { chatCall, chatToken, setChatToken } from "./api.js";
import { Spinner, toast } from "./ui.jsx";
import { Gate, CoachPick, getCoachId, setCoachId, shrink } from "./Chat.jsx";
import { go, back } from "./App.jsx";

const ymd = iso => { const d = new Date(iso); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
const plain = t => String(t || "").replace(/\*\*/g, "").replace(/^\s*(#{1,3}|[■>・•]|-\s)\s*/gm, "").replace(/\s+/g, " ").trim();
const md = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };

// 本文の書き方：空行で段落、「## 」で見出し、「・」か「- 」で箇条書き、「> 」で引用、**太字**
function inline(t) {
  const out = []; let i = 0;
  t.split(/(\*\*[^*]+\*\*)/g).forEach(p => { if (/^\*\*[^*]+\*\*$/.test(p)) out.push(<b key={i++}>{p.slice(2, -2)}</b>); else if (p) out.push(p); });
  return out;
}
export function ArticleBody({ text }) {
  const blocks = []; let para = [], list = [];
  const flushP = () => { if (para.length) blocks.push(<p key={blocks.length}>{para.map((l, i) => <span key={i}>{i > 0 && <br />}{inline(l)}</span>)}</p>); para = []; };
  const flushL = () => { if (list.length) blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>); list = []; };
  for (const raw of String(text || "").split("\n")) {
    const l = raw.trimEnd();
    if (!l.trim()) { flushP(); flushL(); continue; }
    let m;
    if ((m = l.match(/^#{1,3}\s*(.+)/)) || (m = l.match(/^[■【](.+)/))) { flushP(); flushL(); blocks.push(<h3 key={blocks.length}>{l.startsWith("【") ? l : m[1]}</h3>); continue; }
    if ((m = l.match(/^\s*(?:[・•]|-\s)\s*(.+)/))) { flushP(); list.push(m[1]); continue; }
    if ((m = l.match(/^>\s?(.*)/))) { flushP(); flushL(); blocks.push(<blockquote key={blocks.length}>{inline(m[1])}</blockquote>); continue; }
    flushL(); para.push(l);
  }
  flushP(); flushL();
  return <div className="art-body">{blocks}</div>;
}

// ログイン（連絡と共通）
function useAuth(coach, playerId) {
  const [cid, setCid] = useState(() => (coach ? getCoachId() : null));
  const id = coach ? cid : playerId;
  const [token, setToken] = useState(() => (id ? chatToken(id) : null));
  const done = (who, t) => { setChatToken(who, t); if (coach) { setCoachId(who); setCid(who); } setToken(t); };
  const out = () => { if (id) setChatToken(id, null); setToken(null); if (coach) { setCoachId(null); setCid(null); } };
  return { id, token, done, out };
}
function Login({ coach, playerId, done }) {
  const [picked, setPicked] = useState(null);
  return (
    <div className="page">
      <div className="small muted" style={{ margin: "0 4px 8px" }}>ミーティングは、連絡と同じ番号で読めます。</div>
      {coach && !picked ? <CoachPick onPick={setPicked} onToken={done} />
        : <Gate key={coach ? picked.id : playerId} id={coach ? picked.id : playerId} coach={coach} title={coach ? picked.name : null} onToken={t => done(coach ? picked.id : playerId, t)} onBack={coach ? () => setPicked(null) : null} />}
    </div>
  );
}

function List({ token, coach, base, onRelogin }) {
  const [data, setData] = useState(null);
  useEffect(() => { chatCall("posts", { token }).then(setData).catch(e => { if (e.relogin) onRelogin(); else toast(e.message); }); }, [token]);
  if (!data) return <div className="page"><Spinner /></div>;
  const unread = data.posts.filter(p => !p.read).length;
  return (
    <div className="page">
      {coach && <button className="btn gold block" style={{ marginBottom: 12 }} onClick={() => go(base + "/new")}>✏️ 新しく書く</button>}
      {!coach && unread > 0 && <div className="small" style={{ fontWeight: 800, color: "var(--green)", margin: "0 4px 8px" }}>まだ読んでいない記事が {unread} 本あります</div>}
      {!data.posts.length && <div className="card small muted">まだ記事はありません。{coach ? "「新しく書く」から書けます。" : "指導者が書くとここに出ます。"}</div>}
      {data.posts.map((p, i) => (
        <button key={p.id} className={"art-card" + (i === 0 ? " first" : "") + (!p.read ? " unread" : "")} onClick={() => go(base + "/" + p.id)}>
          <div className="art-meta">{!p.read && <em>NEW</em>}<span>{md(p.created_at)}</span><span>{p.author_name}</span>{p.hasImage && <span>📷</span>}</div>
          <div className="art-title">{p.title}</div>
          {p.excerpt && <div className="art-ex">{plain(p.excerpt).slice(0, 80)}{p.excerpt.length >= 80 ? "…" : ""}</div>}
          {coach && <div className="art-reads">既読 {p.reads}/{data.total}</div>}
        </button>
      ))}
    </div>
  );
}

function Article({ token, coach, base, pid, onRelogin }) {
  const [p, setP] = useState(null), [err, setErr] = useState("");
  const [who, setWho] = useState(null);
  useEffect(() => { chatCall("post", { token, id: pid }).then(r => setP(r.post)).catch(e => { if (e.relogin) onRelogin(); else setErr(e.message); }); }, [pid, token]);
  const del = async () => { if (!confirm("この記事を消しますか？")) return; try { await chatCall("delpost", { token, id: pid }); toast("消しました"); back(base); } catch (e) { toast(e.message); } };
  const readers = async () => { try { setWho(await chatCall("postreaders", { token, id: pid })); } catch (e) { toast(e.message); } };
  if (err) return <div className="page"><div className="card small">{err}</div><button className="btn ghost block" onClick={() => back(base)}>一覧へ</button></div>;
  if (!p) return <div className="page"><Spinner /></div>;
  return (
    <div className="page">
      <article className="art">
        {p.imageUrl && <img className="art-img" src={p.imageUrl} alt="" />}
        <div className="art-in">
          <div className="art-kicker">MEETING</div>
          <h1 className="art-h1">{p.title}</h1>
          <div className="art-by">{p.author_name}　{ymd(p.created_at)}{p.updated_at && Date.parse(p.updated_at) - Date.parse(p.created_at) > 60e3 ? "（更新 " + md(p.updated_at) + "）" : ""}</div>
          <ArticleBody text={p.body} />
        </div>
      </article>
      {coach && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          <button className="btn ghost" onClick={readers}>👀 読んだ人</button>
          <button className="btn ghost" onClick={() => go(`${base}/${pid}/edit`)}>✏️ 直す</button>
          <button className="btn ghost" style={{ marginLeft: "auto", color: "var(--red)" }} onClick={del}>消す</button>
        </div>
      )}
      <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => back(base)}>‹ 記事一覧へ</button>
      {who && (
        <div className="chat-who" onClick={() => setWho(null)}>
          <div className="card" onClick={e => e.stopPropagation()}>
            <h2>読んだ {who.read.length}人／まだ {who.unread.length}人</h2>
            <div className="small" style={{ lineHeight: 1.8 }}><b>まだ：</b>{who.unread.join("・") || "なし"}</div>
            <div className="small muted" style={{ lineHeight: 1.8, marginTop: 6 }}><b>読んだ：</b>{who.read.join("・") || "なし"}</div>
            <button className="btn block" style={{ marginTop: 10 }} onClick={() => setWho(null)}>閉じる</button>
          </div>
        </div>
      )}
    </div>
  );
}

const DRAFT = "kgf2_meet_draft";
function Editor({ token, base, pid, onRelogin }) {
  const [title, setTitle] = useState(""), [body, setBody] = useState("");
  const [img, setImg] = useState(null), [oldImg, setOldImg] = useState(null), [drop, setDrop] = useState(false);
  const [ready, setReady] = useState(!pid), [busy, setBusy] = useState(false), [prev, setPrev] = useState(false);
  useEffect(() => {
    if (pid) chatCall("post", { token, id: pid }).then(r => { setTitle(r.post.title); setBody(r.post.body); setOldImg(r.post.imageUrl); setReady(true); }).catch(e => { if (e.relogin) onRelogin(); else toast(e.message); });
    else { try { const d = JSON.parse(localStorage.getItem(DRAFT) || "null"); if (d) { setTitle(d.title || ""); setBody(d.body || ""); } } catch {} }
  }, [pid]);
  useEffect(() => { if (!pid && ready) try { localStorage.setItem(DRAFT, JSON.stringify({ title, body })); } catch {} }, [title, body]); // 書きかけを端末に残す
  const pick = async e => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setImg(await shrink(f)); setDrop(false); } catch { toast("この画像は使えません"); } };
  const save = async () => {
    if (!title.trim()) return toast("タイトルを入れてください");
    if (!pid && !confirm("公開しますか？\n選手全員に通知が届きます。")) return;
    setBusy(true);
    try {
      const r = await chatCall("savepost", { token, id: pid || undefined, title, body, img: img || undefined, dropImg: drop || undefined });
      if (!pid) try { localStorage.removeItem(DRAFT); } catch {}
      toast(pid ? "直しました" : "公開しました"); go(`${base}/${r.id}`);
    } catch (e) { toast("保存できませんでした：" + e.message); }
    setBusy(false);
  };
  if (!ready) return <div className="page"><Spinner /></div>;
  const shown = img || (!drop && oldImg);
  return (
    <div className="page">
      <div className="seg" style={{ marginBottom: 10 }}>
        <button aria-pressed={!prev} onClick={() => setPrev(false)}>✏️ 書く</button>
        <button aria-pressed={prev} onClick={() => setPrev(true)}>👀 プレビュー</button>
      </div>
      {prev ? (
        <article className="art">
          {shown && <img className="art-img" src={shown} alt="" />}
          <div className="art-in"><div className="art-kicker">MEETING</div><h1 className="art-h1">{title || "（タイトル）"}</h1><ArticleBody text={body} /></div>
        </article>
      ) : (
        <div className="card">
          <input className="input" style={{ fontSize: 18, fontWeight: 800 }} placeholder="タイトル" maxLength={80} value={title} onChange={e => setTitle(e.target.value)} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0" }}>
            {shown ? <img src={shown} alt="" style={{ width: 96, height: 64, objectFit: "cover", borderRadius: 8 }} /> : null}
            <label className="btn sm ghost" style={{ cursor: "pointer" }}>📷 {shown ? "写真を変える" : "写真をつける（任意）"}<input type="file" accept="image/*" hidden onChange={pick} /></label>
            {shown && <button className="btn sm ghost" onClick={() => { setImg(null); setDrop(true); }}>外す</button>}
          </div>
          <textarea className="input art-edit" placeholder={"本文\n\n空行で段落が分かれます。"} value={body} onChange={e => setBody(e.target.value)} />
          <div className="tiny muted" style={{ lineHeight: 1.7, marginTop: 6 }}>
            書き方：行の頭に「## 」で見出し、「・」で箇条書き、「&gt; 」で引用、**ことば** で太字。書きかけはこの端末に自動で残ります。
          </div>
        </div>
      )}
      <button className="btn gold block" style={{ marginTop: 12 }} disabled={busy || !title.trim()} onClick={save}>{busy ? "保存中…" : pid ? "直して保存" : "📝 公開する"}</button>
      <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => back(pid ? `${base}/${pid}` : base)}>やめる</button>
    </div>
  );
}

// sub: ルートの残り（[] 一覧 / ["12"] 記事 / ["new"] 新規 / ["12","edit"] 直す）
export default function Meeting({ id: playerId, coach, base, sub = [] }) {
  const a = useAuth(coach, playerId);
  if (!a.token) return <Login coach={coach} playerId={playerId} done={a.done} />;
  const [s0, s1] = sub;
  if (coach && s0 === "new") return <Editor token={a.token} base={base} onRelogin={a.out} />;
  if (coach && s0 && s1 === "edit") return <Editor key={s0} token={a.token} base={base} pid={Number(s0)} onRelogin={a.out} />;
  if (s0) return <Article key={s0} token={a.token} coach={coach} base={base} pid={Number(s0)} onRelogin={a.out} />;
  return <List token={a.token} coach={coach} base={base} onRelogin={a.out} />;
}
