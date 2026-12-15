// Un empleado dado de baja no tiene ningún poder en su complejo, aunque su
// contraseña siga sirviendo para iniciar sesión. Se da de baja a Willy un
// momento y al final se lo reactiva.
import WebSocket from 'ws'
globalThis.WebSocket ??= WebSocket
import { entrarComo } from '../integracion/conexion.js'
import { CUENTAS as PAPEL, COMPLEJO } from '../cuentas.js'

const w = await entrarComo(PAPEL.willy)
const admin = await entrarComo(PAPEL.admin)
const { error } = await admin.sb.from('empleados').update({ activo: false }).eq('id', w.usuario.id).select().single()
if (error) { console.log('No se pudo dar de baja:', error.message); process.exit(1) }
try {
  const { data: reservas } = await w.sb.from('reservas').select('id').eq('empresa_id', COMPLEJO).limit(5)
  const { data: conf } = await w.sb.from('reservas').update({ estado: 'confirmada' }).eq('empresa_id', COMPLEJO).eq('estado', 'pendiente').select('id')
  console.log('Reservas del complejo que puede ver:', reservas?.length ?? 0)
  console.log('Reservas que logró confirmar:', conf?.length ?? 0)
} finally {
  await admin.sb.from('empleados').update({ activo: true }).eq('id', w.usuario.id)
}
process.exit(0)
