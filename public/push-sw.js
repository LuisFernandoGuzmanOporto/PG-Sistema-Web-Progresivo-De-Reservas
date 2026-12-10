// ─────────────────────────────────────────────────────────────────────────────
// AVISOS AL TELÉFONO · parte del Service Worker
//
// El Service Worker lo arma vite-plugin-pwa (vite.config.js) y carga este
// archivo con importScripts. Corre aunque SPORTIKA esté cerrada: el sistema
// operativo lo despierta cuando llega un aviso.
//
// El aviso lo manda la función enviar-push de Supabase con el texto de la
// notificación de la campana: { titulo, detalle, enlace, tipo, id }.
// ─────────────────────────────────────────────────────────────────────────────

self.addEventListener('push', (event) => {
  let n = {}
  try { n = event.data ? event.data.json() : {} } catch { n = { titulo: event.data && event.data.text() } }

  const titulo = n.titulo || 'SPORTIKA'
  event.waitUntil(self.registration.showNotification(titulo, {
    body: n.detalle || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    // Con la misma etiqueta, un aviso repetido reemplaza al anterior en lugar
    // de amontonarse
    tag: n.id || undefined,
    data: { enlace: n.enlace || '/' },
    lang: 'es',
  }))
})

// Al tocar el aviso: si SPORTIKA ya está abierta, se trae al frente y va a la
// pantalla de la notificación; si no, se abre ahí.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const enlace = (event.notification.data && event.notification.data.enlace) || '/'
  // Solo rutas de la propia aplicación: un enlace de afuera no se abre
  const destino = new URL(enlace.startsWith('/') ? enlace : '/', self.location.origin).href

  event.waitUntil((async () => {
    const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of abiertas) {
      if (new URL(c.url).origin === self.location.origin) {
        await c.focus()
        if ('navigate' in c) await c.navigate(destino)
        return
      }
    }
    await self.clients.openWindow(destino)
  })())
})
