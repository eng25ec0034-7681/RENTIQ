self.addEventListener("push", (event) => {
    const data = event.data ? event.data.json() : {};
    event.waitUntil(
        self.registration.showNotification(data.title || "New job on RENTIT", {
            body: data.body || "A job is waiting for you.",
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            vibrate: [400, 200, 400, 200, 400],
            requireInteraction: true,
            tag: data.jobId || "job",
            data: { url: data.url || "/partner" },
        })
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
