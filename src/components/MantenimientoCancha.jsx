import { useState } from 'react'
import Confirmar from './Confirmar'
import {
  MANTENIMIENTOS, mantenimientosPorVenir, reservasDeEmpresa, entrenamientosDeEmpresa,
  ocupaLaCancha, reservaTerminada, mismo,
} from '../lib/datos'
import { hoyBolivia, diaConFecha, diasLegibles, noAntesDe } from '../lib/fecha'
import { programarMantenimiento, suspenderMantenimiento } from '../lib/guardar'

// ─────────────────────────────────────────────────────────────────────────────
// MANTENIMIENTO DE UNA CANCHA POR FECHAS (migraciones/066)
//
// Antes «Sacar de servicio» la sacaba desde ese momento y sin fecha de vuelta.
// Ahora se eligen los días y, ANTES de confirmar, se ve si esos días tienen
// reservas o jornadas de torneo (no se deja hasta resolverlas) y qué
// entrenamientos caen en esas fechas (para avisarles). Al terminar, la cancha
// vuelve sola. Lo usan el administrador (Canchas) y el empleado (Estado de
// las canchas): los dos ven y validan exactamente lo mismo.
// ─────────────────────────────────────────────────────────────────────────────

const MOTIVOS = ['Mantenimiento general', 'Reparación', 'Cambio de césped o piso',
                 'Pintado de líneas', 'Limpieza', 'Otro']

// Fechas como '2026-12-14', sin horas: se suman días en UTC para no saltar
// uno con el cambio de horario del equipo
const aUTC = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) }
const sumarDias = (iso, n) => new Date(aUTC(iso) + n * 86400000).toISOString().slice(0, 10)
const diasEntre = (desde, hasta) => Math.round((aUTC(hasta) - aUTC(desde)) / 86400000) + 1
const sinTilde = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toLowerCase()
const DIA_CORTO = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab']

/** «del sáb 12 dic al lun 14 dic» o «el sáb 12 dic» si es un solo día. */
export const rangoLegible = (desde, hasta) =>
  desde === hasta ? 'el ' + diaConFecha(desde) : 'del ' + diaConFecha(desde) + ' al ' + diaConFecha(hasta)

/** Lo que choca con esos días: reservas que no dejan y entrenamientos para avisar. */
function choquesDe(empresaId, cancha, desde, hasta) {
  if (!desde || !hasta || hasta < desde) return { reservas: [], entrenamientos: [] }
  const reservas = reservasDeEmpresa(empresaId)
    .filter(r => r.cancha === cancha.nombre && ocupaLaCancha(r) && !reservaTerminada(r) &&
                 r.fechaISO >= desde && r.fechaISO <= hasta)
    .sort((a, b) => (a.fechaISO + a.horaInicio).localeCompare(b.fechaISO + b.horaInicio))

  // Qué días de la semana abarca el rango (con 7 o más, todos)
  const dias = new Set()
  for (let i = 0; i < Math.min(diasEntre(desde, hasta), 7); i++) {
    dias.add(DIA_CORTO[new Date(aUTC(sumarDias(desde, i))).getUTCDay()])
  }
  const entrenamientos = entrenamientosDeEmpresa(empresaId)
    .filter(e => mismo(e.cancha_id, cancha.id) && (e.dias || []).some(d => dias.has(sinTilde(d))))
  return { reservas, entrenamientos }
}

/** La ventana para programar días de mantenimiento. */
export function ProgramarMantenimiento({ cancha, empresaId, onCerrar, onListo }) {
  const hoy = hoyBolivia()
  const [desde, setDesde] = useState(hoy)
  const [hasta, setHasta] = useState(hoy)
  const [tipo, setTipo] = useState(MOTIVOS[0])
  const [detalle, setDetalle] = useState('')
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const motivo = (tipo === 'Otro' ? detalle.trim() : tipo + (detalle.trim() ? ': ' + detalle.trim() : '')).slice(0, 120)
  const fechasBien = desde >= hoy && hasta >= desde && diasEntre(desde, hasta) <= 90
  const { reservas, entrenamientos } = choquesDe(empresaId, cancha, desde, hasta)
  const puede = fechasBien && motivo.length >= 3 && reservas.length === 0 && !guardando
  const nDias = fechasBien ? diasEntre(desde, hasta) : 0

  const guardar = async () => {
    if (!puede) return
    setGuardando(true); setError(null)
    const g = await programarMantenimiento({ canchaId: cancha.id, empresaId, desde, hasta, motivo })
    setGuardando(false)
    if (g.error) { setError(g.error); return }
    const m = {
      id: g.mantenimiento.id, cancha_id: cancha.id, empresa_id: empresaId,
      desde: g.mantenimiento.desde, hasta: g.mantenimiento.hasta, motivo: g.mantenimiento.motivo,
      creadoPor: g.mantenimiento.creado_por_nombre || '', canceladoEl: null,
    }
    // En la lista compartida: la agenda del cliente y del mostrador lo ven ya
    MANTENIMIENTOS.push(m)
    onListo?.(m)
  }

  const campo = { display: 'block', fontSize: '0.75rem', color: '#888', marginBottom: 4, fontWeight: 600 }

  return (
    <div className="modal-overlay" onClick={onCerrar}>
      <div className="modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
        <h2 style={{ fontFamily: 'Bebas Neue', fontSize: '1.4rem', color: '#f5f5f5', letterSpacing: 0.5, marginBottom: 4 }}>
          🛠️ Mantenimiento · {cancha.nombre}
        </h2>
        <p style={{ color: '#777', fontSize: '0.8rem', marginBottom: 16 }}>
          Elige los días. Esos días nadie podrá reservarla y después vuelve sola.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
          <label>
            <span style={campo}>Desde</span>
            <input type="date" className="input" value={desde} min={hoy} style={{ marginBottom: 0 }}
              onChange={e => { const v = noAntesDe(e.target.value, hoy); if (!v) return; setDesde(v); if (hasta < v) setHasta(v) }} />
          </label>
          <label>
            <span style={campo}>Hasta</span>
            <input type="date" className="input" value={hasta} min={desde || hoy}
              max={desde ? sumarDias(desde, 89) : undefined} style={{ marginBottom: 0 }}
              onChange={e => e.target.value && setHasta(noAntesDe(e.target.value, desde || hoy))} />
          </label>
        </div>

        <span style={campo}>Motivo</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {MOTIVOS.map(m => (
            <button key={m} type="button" onClick={() => setTipo(m)} aria-pressed={tipo === m}
              style={{ padding: '6px 12px', borderRadius: 20, cursor: 'pointer', fontFamily: 'Outfit',
                fontSize: '0.76rem', fontWeight: 600,
                border: '1px solid ' + (tipo === m ? '#8B0000' : '#2a2a2a'),
                background: tipo === m ? 'rgba(139,0,0,0.2)' : 'transparent',
                color: tipo === m ? '#ff6b6b' : '#888' }}>
              {m}
            </button>
          ))}
        </div>
        <input className="input" value={detalle} maxLength={100}
          placeholder={tipo === 'Otro' ? 'Escribe el motivo (obligatorio)' : 'Detalle (opcional), por ejemplo: arco roto'}
          onChange={e => setDetalle(e.target.value)} style={{ marginBottom: 14 }} />

        {/* Lo que choca, antes de confirmar */}
        {!fechasBien ? (
          <Aviso color="#f59e0b">
            {desde < hoy ? 'No puede empezar en un día que ya pasó.'
              : hasta < desde ? 'La fecha «hasta» tiene que ser igual o posterior a «desde».'
              : 'Como máximo 90 días. Si hace falta más, programa otro al terminar.'}
          </Aviso>
        ) : reservas.length > 0 ? (
          <Aviso color="#ef4444">
            <strong>Todavía no se puede:</strong> esos días la cancha tiene{' '}
            {reservas.length === 1 ? 'una reserva' : reservas.length + ' reservas'} por jugarse.
            Primero hay que hablar con {reservas.length === 1 ? 'ese cliente y resolverla' : 'esos clientes y resolverlas'}.
            <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
              {reservas.slice(0, 5).map(r => (
                <li key={r.id}>
                  {diaConFecha(r.fechaISO)} {r.horaInicio} · {r.origen === 'torneo' ? 'Jornada de ' + (r.torneo || 'torneo') : r.nro + (r.cliente ? ' · ' + r.cliente : '')}
                </li>
              ))}
              {reservas.length > 5 && <li>y {reservas.length - 5} más</li>}
            </ul>
          </Aviso>
        ) : (
          <Aviso color="#22c55e">
            Esos días no tiene reservas. {rangoLegible(desde, hasta).replace(/^./, c => c.toUpperCase())}
            {' '}({nDias === 1 ? '1 día' : nDias + ' días'}) los clientes la verán «En mantenimiento».
            {' '}El {diaConFecha(sumarDias(hasta, 1))} vuelve a estar disponible sola.
          </Aviso>
        )}

        {fechasBien && entrenamientos.length > 0 && (
          <Aviso color="#a78bfa">
            Esos días le toca {entrenamientos.length === 1 ? 'el entrenamiento' : 'a los entrenamientos'}{' '}
            {entrenamientos.map(e => `«${e.nombre}» (${diasLegibles(e.dias)} ${e.horaInicio})`).join(', ')}.
            Avisa al entrenador y a los alumnos.
          </Aviso>
        )}

        {error && <Aviso color="#ef4444">⚠ {error}</Aviso>}

        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button onClick={onCerrar} className="btn btn-outline" style={{ flex: 1 }}>Cancelar</button>
          <button onClick={guardar} disabled={!puede} className="btn btn-primary" style={{ flex: 1, opacity: puede ? 1 : 0.5 }}>
            {guardando ? 'Guardando…' : 'Programar mantenimiento'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Aviso({ color, children }) {
  return (
    <div role="status" style={{ padding: '10px 12px', borderRadius: 10, marginBottom: 12, fontSize: '0.8rem',
      lineHeight: 1.55, color: '#ccc', background: color + '14', border: '1px solid ' + color + '55' }}>
      {children}
    </div>
  )
}

/**
 * Los mantenimientos que todavía no terminaron, con el botón para suspenderlos.
 * Va debajo de cada cancha, en el panel del administrador y en el del empleado.
 */
export function MantenimientosDeCancha({ cancha, onSuspendido }) {
  const [porSuspender, setPorSuspender] = useState(null)
  const [error, setError] = useState(null)
  const lista = mantenimientosPorVenir(cancha.id)
  if (lista.length === 0) return null
  const hoy = hoyBolivia()

  const suspender = async (m) => {
    setPorSuspender(null); setError(null)
    const g = await suspenderMantenimiento(m.id)
    if (g.error) { setError(g.error); return }
    const real = MANTENIMIENTOS.find(x => x.id === m.id)
    if (real) real.canceladoEl = new Date().toISOString()
    onSuspendido?.(m)
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
      {lista.map(m => (
        <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
          flexWrap: 'wrap', padding: '8px 12px', borderRadius: 8,
          background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.3)' }}>
          <span style={{ fontSize: '0.78rem', color: '#ccc' }}>
            🛠️ <strong style={{ color: '#f59e0b' }}>{m.desde <= hoy ? 'En mantenimiento' : 'Mantenimiento'}</strong>{' '}
            {rangoLegible(m.desde, m.hasta)} · {m.motivo}
            {m.creadoPor && <span style={{ color: '#666' }}> · lo programó {m.creadoPor}</span>}
          </span>
          <button className="btn btn-outline btn-sm" onClick={() => setPorSuspender(m)}>
            {m.desde <= hoy ? 'Terminar ya' : 'Suspender'}
          </button>
        </div>
      ))}
      {error && <p role="alert" style={{ color: '#ef4444', fontSize: '0.78rem' }}>⚠ {error}</p>}
      {porSuspender && (
        <Confirmar abierto
          titulo={porSuspender.desde <= hoy ? '¿Terminar el mantenimiento ya?' : '¿Suspender este mantenimiento?'}
          detalle={cancha.nombre + ' vuelve a estar disponible ' +
            (porSuspender.desde <= hoy ? 'desde ahora' : rangoLegible(porSuspender.desde, porSuspender.hasta)) +
            ' y los clientes podrán reservarla.'}
          textoSi={porSuspender.desde <= hoy ? 'Sí, terminarlo' : 'Sí, suspenderlo'}
          onNo={() => setPorSuspender(null)}
          onSi={() => suspender(porSuspender)} />
      )}
    </div>
  )
}
