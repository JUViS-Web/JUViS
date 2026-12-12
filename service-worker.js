const JUVIS_PUSH_ICON = "./assets/jf-digital-icon-dark.png?v=20261212-2";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

// Push-Nachrichten werden später serverseitig mit Titel, Text und Ziel-URL befüllt.
self.addEventListener("push", event => {
  let payload = {};

  if (event.data) {
    try {
      payload = event.data.json();
    } catch (error) {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || "JF DIGITAL";
  const options = {
    body: payload.body || "Du hast eine neue Mitteilung.",
    icon: payload.icon || JUVIS_PUSH_ICON,
    badge: payload.badge || JUVIS_PUSH_ICON,
    data: {
      // Preserve the destination and record identifiers until the notification is clicked.
      url: payload.url || "./?page=messages",
      page: payload.page || null,
      category: payload.category || null,
      alarmId: payload.alarmId || null,
      conversationId: payload.conversationId || null,
      groupId: payload.groupId || null,
      pollId: payload.pollId || null,
      messageId: payload.messageId || null
    },
    tag: payload.tag || undefined,
    renotify: Boolean(payload.renotify),
    requireInteraction: payload.category === "pager_alarm",
    actions: payload.category === "pager_alarm" ? [
      { action: "pager_yes", title: "JA · Dabei" },
      { action: "pager_no", title: "NEIN · Verhindert" }
    ] : []
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const target = new URL(event.notification.data?.url || "./?page=messages", self.registration.scope);
  if (event.action === "pager_yes" || event.action === "pager_no") {
    target.searchParams.set("page", "pager");
    target.searchParams.set("pager_alarm", event.notification.data?.alarmId || "");
    target.searchParams.set("pager_action", event.action === "pager_yes" ? "yes" : "no");
  }
  const targetUrl = target.href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    });

    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(targetUrl);
        return;
      }
    }

    if (self.clients.openWindow) {
      await self.clients.openWindow(targetUrl);
    }
  })());
});
