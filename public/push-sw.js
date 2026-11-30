// Subscription support only. The server currently has a mock sender, so no real push is dispatched.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('push', event => {
  // Do not trust payload URLs or expose order/personal details on the lock screen.
  event.waitUntil(self.registration.showNotification('Figura', { body: '你有新的通知，請開啟會員通知中心查看。', tag: 'figura-notification' }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/shop/notifications'))
})
