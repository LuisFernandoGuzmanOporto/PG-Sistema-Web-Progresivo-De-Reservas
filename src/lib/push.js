import { supabase } from './supabase'

// ─────────────────────────────────────────────────────────────────────────────
// AVISOS AL TELÉFONO (notificaciones push)
//
// Cada notificación de la campana también puede llegar como aviso del sistema,
// aunque SPORTIKA esté cerrada. Para eso, en cada dispositivo la persona toca
// «Activar avisos» una vez: el navegador pide permiso y entrega una
// suscripción, que se guarda en Supabase (migraciones/051). Después la función
// enviar-push manda ahí cada aviso.
//
// En iPhone solo funciona con SPORTIKA agregada a la pantalla de inicio
// (iOS 16.4 o más nuevo): desde Safari, sin instalar, el navegador no ofrece
// avisos. Por eso estadoPush() distingue ese caso, para explicarlo.
// ─────────────────────────────────────────────────────────────────────────────

// La clave pública VAPID del proyecto. La privada está solo en Supabase, como
// secreto de la función enviar-push (supabase/functions/enviar-push).
export const VAPID_PUBLICA =
  'BIDJJUczNbKIFZHed_m9yEXtxWBgC7O2wTstIDxt_lW6bmI7jQRsM9zOnWKIvUff_IqITP699pxJmg2zA-B-9og'

const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
const instalada = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

/**
 * En qué punto está este dispositivo:
 *  'no-soportado'  el navegador no tiene avisos push
 *  'instalar-ios'  iPhone desde Safari: primero hay que agregarla a la pantalla de inicio
 *  'bloqueado'     la persona dijo que no (se cambia en los ajustes del navegador)
 *  'activo'        ya recibe avisos
 *  'inactivo'      se pueden activar
 */
export async function estadoPush() {
  const soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!soporta) return esIOS() && !instalada() ? 'instalar-ios' : 'no-soportado'
  if (Notification.permission === 'denied') return 'bloqueado'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = reg && await reg.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'activo' : 'inactivo'
}

/** Pide permiso, suscribe el dispositivo y lo guarda. Debe llamarse al tocar un botón. */
export async function activarPush() {
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') return { error: 'No se dio permiso para mostrar avisos.' }

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: aBytes(VAPID_PUBLICA),
    })
  }
  const j = sub.toJSON()
  const { error } = await supabase.rpc('guardar_suscripcion_push', {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys.p256dh,
    p_auth: j.keys.auth,
    p_dispositivo: nombreDispositivo(),
  })
  if (error) return { error: error.message }
  return { ok: true }
}

/** Deja de recibir avisos en este dispositivo. */
export async function desactivarPush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = reg && await reg.pushManager.getSubscription()
  if (!sub) return { ok: true }
  await supabase.from('suscripciones_push').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  return { ok: true }
}

function nombreDispositivo() {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Mac/.test(ua)) return 'Mac'
  return 'Otro'
}

// La clave viene en base64 «para URL»; el navegador la pide en bytes
function aBytes(b64) {
  const relleno = '='.repeat((4 - (b64.length % 4)) % 4)
  const crudo = atob((b64 + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(crudo, c => c.charCodeAt(0))
}
