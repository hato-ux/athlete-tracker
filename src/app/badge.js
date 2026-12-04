// アプリのアイコンの数字（LINEのような未読の数）と、タブの未読の数
// 数は「連絡の未読メッセージ」＋「まだ読んでいないミーティング記事」
// ・アプリを開いている間：サーバーに未読の数を聞いて合わせる（1分ごと・画面を移ったとき）
// ・閉じている間：通知が届くたびにサービスワーカーが1つ増やす（push-sw.js）
import { useEffect, useState, useCallback } from "react";
import { chatCall, chatToken } from "./api.js";
import { getCoachId } from "./Chat.jsx";

export async function setBadge(n) {
  try { const c = await caches.open("kgf-badge"); await c.put("/__badge", new Response(String(n))); } catch {}
  try { if (n > 0) await navigator.setAppBadge?.(n); else await navigator.clearAppBadge?.(); } catch {}
}

export function useUnread({ id, coach }) {
  const [u, setU] = useState({ chat: 0, meet: 0 });
  const check = useCallback(async () => {
    const me = coach ? getCoachId() : id;
    const token = me && chatToken(me);
    if (!token) return; // まだ番号を入れていない端末は、届いた通知の数のまま
    try {
      const [rooms, posts] = await Promise.all([
        chatCall("rooms", { token }),
        coach ? Promise.resolve(null) : chatCall("posts", { token }),
      ]);
      const chat = rooms.rooms.reduce((s, r) => s + (r.unread || 0), 0);
      const meet = posts ? posts.posts.filter(p => !p.read).length : 0;
      setU({ chat, meet });
      setBadge(chat + meet);
    } catch {}
  }, [id, coach]);
  useEffect(() => {
    check();
    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(check, 1500); }; // 読んだあとに数を合わせる
    const vis = () => document.visibilityState === "visible" && check();
    const iv = setInterval(() => document.visibilityState === "visible" && check(), 60000);
    window.addEventListener("hashchange", later);
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(iv); clearTimeout(t); window.removeEventListener("hashchange", later); document.removeEventListener("visibilitychange", vis); };
  }, [check]);
  return u;
}
