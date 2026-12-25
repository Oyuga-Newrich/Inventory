self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {});

self.addEventListener("push", (event) => {
  let data = { title: "Kodi Stock", body: "Open Kodi Stock for the latest job update.", url: "/schedule" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    // Keep the fallback text if the payload is not JSON.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Kodi Stock", {
      body: data.body || "Open Kodi Stock for the latest job update.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url || "/schedule" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/schedule";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
