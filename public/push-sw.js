// プッシュ通知の受け取り（サービスワーカーに読み込まれる）
// アプリのアイコンの数字：連絡・ミーティングの通知が届くたびに1つ増やす（アプリを開くと本当の未読数に合わせ直す）
const BADGE = "/__badge";
async function getBadge() {
  try { const c = await caches.open("kgf-badge"); const r = await c.match(BADGE); return r ? Number(await r.text()) || 0 : 0; } catch (e) { return 0; }
}
async function putBadge(n) {
  try { const c = await caches.open("kgf-badge"); await c.put(BADGE, new Response(String(n))); } catch (e) {}
  try { if (n > 0) { if (self.navigator.setAppBadge) await self.navigator.setAppBadge(n); } else if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge(); } catch (e) {}
}
self.addEventListener("push", event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: "お知らせ", body: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    if (d.tag === "kgf-chat") await putBadge((await getBadge()) + 1);
    await self.registration.showNotification(d.title || "コンディション管理", {
      body: d.body || "",
      tag: d.tag || "kgf",
      renotify: true,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: d.url || "/" },
    });
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if ("focus" in c) { await c.focus(); if ("navigate" in c) { try { await c.navigate(url); } catch (e) {} } return; }
    }
    if (clients.openWindow) await clients.openWindow(url);
  })());
});
