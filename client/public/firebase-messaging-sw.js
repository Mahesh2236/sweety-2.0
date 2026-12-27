// Firebase Cloud Messaging background service worker (privacy-safe: no glucose values)
// Uses the native Push API so it works with any Firebase SDK version and never fails on CDN mismatches.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { body: event.data?.text() || "" } };
  }

  const title = payload.notification?.title || payload.data?.title || "Sweety Reminder";
  const body =
    payload.notification?.body ||
    payload.data?.body ||
    "Time to log your blood glucose reading.";
  const tag = payload.data?.slot ? `sweety-${payload.data.slot}` : `sweety-reminder-${Date.now()}`;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      requireInteraction: true,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow("/");
    })
  );
});
