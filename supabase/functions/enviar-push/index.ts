// Avisos al teléfono (notificaciones push)
//
// La llama el disparador trg_mandar_push (migraciones/051) cada vez que nace
// una notificación de la campana, con solo su número: { "id": "<uuid>" }.
//
// No recibe el texto ni a quién mandarlo: eso lo lee aquí, de la base, con la
// clave de servicio. Así nadie puede usar esta función para mandar avisos
// inventados. Lo peor que puede hacer quien la llame por su cuenta es pedir
// que salga una notificación que ya existe, y eso pasa una sola vez: antes de
// mandarla se marca push_enviada.
//
// El aviso va firmado con la clave VAPID del proyecto. La pública está en
// src/lib/push.js (la usa el navegador para suscribirse); la privada vive solo
// aquí, como secreto de Supabase: VAPID_PRIVATE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const URL = Deno.env.get('SUPABASE_URL')!
const SERVICIO =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
  Deno.env.get('SUPABASE_SECRET_KEY')!

// La misma que src/lib/push.js. Si se cambia una, hay que cambiar la otra y
// todos tendrán que volver a activar los avisos.
const VAPID_PUBLICA =
  'BIDJJUczNbKIFZHed_m9yEXtxWBgC7O2wTstIDxt_lW6bmI7jQRsM9zOnWKIvUff_IqITP699pxJmg2zA-B-9og'
const VAPID_PRIVADA = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
// A quién puede escribir el servicio de avisos si algo anda mal: la dirección
// del sistema publicado.
const VAPID_CONTACTO = Deno.env.get('VAPID_SUBJECT') ?? 'https://sportika-iota.vercel.app'

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  })

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405)
  if (!VAPID_PRIVADA) return json({ error: 'Falta el secreto VAPID_PRIVATE_KEY' }, 500)

  let id = ''
  try { id = (await req.json()).id } catch { /* cuerpo vacío o roto */ }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Falta el número de la notificación' }, 400)

  const db = createClient(URL, SERVICIO, { auth: { persistSession: false } })

  // Se marca y se lee en un solo paso: si dos pedidos llegan juntos, solo uno
  // encuentra push_enviada = false.
  const { data: n, error } = await db.from('notificaciones')
    .update({ push_enviada: true })
    .eq('id', id).eq('push_enviada', false)
    .gte('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
    .select('usuario_id, tipo, titulo, detalle, enlace')
    .maybeSingle()

  if (error) return json({ error: error.message }, 500)
  if (!n) return json({ ok: true, enviados: 0, motivo: 'ya enviada, vieja o inexistente' })

  const { data: subs } = await db.from('suscripciones_push')
    .select('id, endpoint, p256dh, auth')
    .eq('usuario_id', n.usuario_id)

  webpush.setVapidDetails(VAPID_CONTACTO, VAPID_PUBLICA, VAPID_PRIVADA)

  const aviso = JSON.stringify({
    titulo: n.titulo,
    detalle: n.detalle ?? '',
    enlace: n.enlace ?? '/',
    tipo: n.tipo,
    id,
  })

  let enviados = 0
  const vencidas: string[] = []
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        aviso,
        { TTL: 24 * 60 * 60, urgency: 'high' },
      )
      enviados++
    } catch (e) {
      // 404 o 410: el dispositivo ya no existe o quitó el permiso. Se borra
      // para no seguir intentando.
      const estado = (e as { statusCode?: number }).statusCode
      if (estado === 404 || estado === 410) vencidas.push(s.id)
      else console.error('Aviso no enviado', estado, (e as Error).message)
    }
  }
  if (vencidas.length) await db.from('suscripciones_push').delete().in('id', vencidas)

  return json({ ok: true, enviados, borradas: vencidas.length })
})
