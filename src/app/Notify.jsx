import { useEffect, useState } from "react";
import { pushPublicKey, savePushSub, deletePushSub, pushTest } from "./api.js";
import { toast } from "./ui.jsx";

const b64ToU8 = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s); return Uint8Array.from(b, c => c.charCodeAt(0)); };
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

// 選手のホームに出す「通知」カード
export default function NotifyCard({ athlete, onText = "記録がまだの日は夜に通知が届きます", title = "🔔 記録を忘れたときに通知する", desc = "記録がまだの日に、夜スマホに通知が届きます。", always }) {
  const [state, setState] = useState("check"); // check | ios-home | unsupported | denied | off | on
  const [busy, setBusy] = useState(false);
  const [hide, setHide] = useState(() => { try { return localStorage.getItem("kgf2_notify_hide") === "1"; } catch { return false; } });
  const refresh = async () => {
    if (!pushSupported()) return setState(isIOS() && !isStandalone() ? "ios-home" : "unsupported");
    if (Notification.permission === "denied") return setState("denied");
    const s = await currentSub();
    if (s) { savePushSub(athlete.id, s).catch(() => {}); setState("on"); } else setState("off");
  };
  useEffect(() => { refresh(); }, [athlete.id]);

  const turnOn = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.ready;
      const key = await pushPublicKey();
      let s = await reg.pushManager.getSubscription();
      if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
      await savePushSub(athlete.id, s);
      setState("on");
      toast("通知をオンにしました");
      pushTest(s.endpoint).catch(() => {});
    } catch (e) {
      toast("通知をオンにできませんでした");
    } finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try { const s = await currentSub(); if (s) { await deletePushSub(s.endpoint).catch(() => {}); await s.unsubscribe(); } setState("off"); toast("通知をオフにしました"); }
    finally { setBusy(false); }
  };
  const test = async () => {
    const s = await currentSub(); if (!s) return;
    try { const r = await pushTest(s.endpoint); toast(r.ok ? "テスト通知を送りました" : "送れませんでした（" + r.status + "）"); } catch { toast("送れませんでした"); }
  };

  if (state === "check") return null;
  if (state === "on") return (
    <div className="card flat" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px" }}>
      <span>🔔</span><span className="small" style={{ fontWeight: 800 }}>{onText}</span>
      <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
        <button className="btn sm ghost" onClick={test}>テスト</button>
        <button className="btn sm ghost" disabled={busy} onClick={turnOff}>オフ</button>
      </span>
    </div>
  );
  if (hide && !always && state !== "off") return null;
  return (
    <div className="card" style={{ borderLeft: "6px solid var(--blue)" }}>
      <h2>{title}</h2>
      {state === "off" && <>
        <div className="small" style={{ marginBottom: 10 }}>{desc}</div>
        <button className="btn block" disabled={busy} onClick={turnOn}>{busy ? "設定中…" : "通知をオンにする"}</button>
      </>}
      {state === "ios-home" && <>
        <div className="small" style={{ lineHeight: 1.8 }}>iPhoneで通知を受け取るには、先にこのアプリを<b>ホーム画面に追加</b>してください。<br />
          ① Safariの下にある共有ボタン（□に↑）をタップ<br />② 「ホーム画面に追加」をタップ<br />③ ホーム画面のアイコンから開き、ここで「通知をオンにする」</div>
      </>}
      {state === "denied" && <div className="small" style={{ lineHeight: 1.8 }}>通知が「許可しない」になっています。スマホの設定 → 通知 から、このアプリ（またはブラウザ）の通知を許可してください。</div>}
      {state === "unsupported" && <div className="small">この端末・ブラウザは通知に対応していません。iPhoneはSafari、AndroidはChromeで開いてください。</div>}
      {state !== "off" && <button className="link small" style={{ marginTop: 8 }} onClick={() => { setHide(true); try { localStorage.setItem("kgf2_notify_hide", "1"); } catch {} }}>今は表示しない</button>}
    </div>
  );
}
