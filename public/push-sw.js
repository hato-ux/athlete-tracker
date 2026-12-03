// プッシュ通知の受け取り（サービスワーカーに読み込まれる）
self.addEventListener("push", event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: "お知らせ", body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || "コンディション管理", {
    body: d.body || "",
    tag: d.tag || "kgf",
    renotify: true,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: d.url || "/" },
  }));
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
