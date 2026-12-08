// Web Push receiver. The server sends only a fixed title, one generic sentence, an in-site link and a
// tag (no amounts, names or addresses). The link is trusted only as a same-origin /shop/ path.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
function safePath(url) {
  return typeof url === 'string' && url.startsWith('/shop/') && !url.startsWith('//') && !/[\s\\]/.test(url) ? url : '/shop/notifications'
}
self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = {} }
  const title = typeof data.title === 'string' && data.title.length <= 80 ? data.title : 'Figura'
  const body = typeof data.body === 'string' && data.body.length <= 200 ? data.body : '你有新的通知，請開啟會員通知中心查看。'
  const tag = typeof data.tag === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(data.tag) ? data.tag : 'figura-notification'
  event.waitUntil(self.registration.showNotification(title, { body, tag, data: { url: safePath(data.url) } }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = safePath(event.notification.data && event.notification.data.url)
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (new URL(c.url).origin === self.location.origin && 'focus' in c) { c.navigate(url); return c.focus() }
    return self.clients.openWindow(url)
  }))
})
