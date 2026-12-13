import { iconoEvento, presentacionDeporte, marcadorPorSets, parcialesPorCuarto, etiquetaMinuto, nombreCanasta, FALTAS_PARA_SALIR } from '../../../lib/torneo'

// ─────────────────────────────────────────────────────────────────────────────
// Quien anoto y quien vio tarjeta en un partido, para el que lo sigue.
//
// Dos columnas, una por equipo, en el orden en que la mesa tecnica los fue
// registrando. El minuto solo se muestra en los deportes que lo llevan
// (futbol); en basquet, voley, wally, tenis y padel no se juega por reloj.
// ─────────────────────────────────────────────────────────────────────────────

export default function EventosPartido({ partido, deporte, sets, compacto = false }) {
  const eventos = partido.eventos || []
  if (eventos.length === 0) return null
  const pres = presentacionDeporte(deporte)

  // En los deportes por sets se anota punto por punto: un partido de wally
  // son 30 o más renglones. Ahí se muestra cómo van los sets y cuántos
  // puntos hizo cada jugador, no cada punto por separado.
  const ms = sets ? marcadorPorSets(eventos, partido.equipo1_id, sets) : null
  if (ms) {
    const porJugador = (equipoId) => {
      const cuenta = new Map()
      for (const ev of eventos) {
        if (ev.tipo !== 'gol' || String(ev.equipo_id) !== String(equipoId)) continue
        const k = ev.jugador + (ev.dorsal != null ? ' (' + ev.dorsal + ')' : '')
        cuenta.set(k, (cuenta.get(k) || 0) + 1)
      }
      return [...cuenta.entries()].sort((a, b) => b[1] - a[1])
    }
    const col = (equipoId, alinear) => (
      <div style={{ textAlign: alinear, display: 'flex', flexDirection: 'column', gap: 3 }}>
        {porJugador(equipoId).map(([j, n]) => (
          <span key={j} style={{ fontSize: compacto ? '0.72rem' : '0.78rem', color: '#bbb' }}>
            {j} · <strong style={{ color: '#f5f5f5' }}>{n}</strong> pt{n > 1 ? 's' : ''}
          </span>
        ))}
      </div>
    )
    return (
      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <p style={{ textAlign: 'center', fontSize: '0.82rem', color: '#888', marginBottom: 8 }}>
          Sets <strong style={{ color: '#f5f5f5', fontSize: '1rem' }}>{ms.ganados1} - {ms.ganados2}</strong>
          {!ms.ganador && <> · <span style={{ color: '#00BCD4' }}>Set {ms.setEnJuego}: {ms.actual.a}-{ms.actual.b}</span></>}
          {/* Terminó un set y el siguiente todavía no empezó */}
          {!ms.ganador && ms.sets.length > 0 && ms.actual.a === 0 && ms.actual.b === 0 && partido.estado === 'en_vivo' && (
            <span style={{ display: 'block', color: '#f59e0b', fontWeight: 700, marginTop: 4 }}>
              ☕ Descanso · terminó el set {ms.sets.length}: {ms.sets[ms.sets.length - 1].a}-{ms.sets[ms.sets.length - 1].b}
            </span>
          )}
          {ms.sets.length > 0 && <span style={{ display: 'block', fontSize: '0.72rem', color: '#666', marginTop: 2 }}>
            {ms.sets.map((x, i) => 'Set ' + (i + 1) + ': ' + x.a + '-' + x.b).join(' · ')}</span>}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {col(partido.equipo1_id, 'right')}
          {col(partido.equipo2_id, 'left')}
        </div>
      </div>
    )
  }

  // Básquet (por cuartos): cada canasta son 1, 2 o 3 renglones de un punto.
  // Se muestran los parciales de cada cuarto y los puntos de cada jugador,
  // como en la planilla de un partido (13/12/2026).
  if (pres.porCuartos) {
    const parciales = parcialesPorCuarto(eventos, partido.equipo1_id)
    // Puntos (sumando el valor de cada canasta) y faltas de cada jugador
    const porJugador = (equipoId) => {
      const cuenta = new Map()
      for (const ev of eventos) {
        if (String(ev.equipo_id) !== String(equipoId) || (ev.tipo !== 'gol' && ev.tipo !== 'falta')) continue
        const k = ev.jugador + (ev.dorsal != null ? ' (' + ev.dorsal + ')' : '')
        const c = cuenta.get(k) || { pts: 0, faltas: 0 }
        if (ev.tipo === 'gol') c.pts += ev.valor || 1; else c.faltas++
        cuenta.set(k, c)
      }
      return [...cuenta.entries()].sort((a, b) => b[1].pts - a[1].pts)
    }
    const col = (equipoId, alinear) => (
      <div style={{ textAlign: alinear, display: 'flex', flexDirection: 'column', gap: 3 }}>
        {porJugador(equipoId).map(([j, c]) => (
          <span key={j} style={{ fontSize: compacto ? '0.72rem' : '0.78rem', color: '#bbb' }}>
            {j} · <strong style={{ color: '#f5f5f5' }}>{c.pts}</strong> pt{c.pts === 1 ? '' : 's'}
            {c.faltas > 0 && <span style={{ color: c.faltas >= FALTAS_PARA_SALIR ? '#ef4444' : '#f59e0b' }}> · {c.faltas} falta{c.faltas > 1 ? 's' : ''}{c.faltas >= FALTAS_PARA_SALIR ? ' (fuera)' : ''}</span>}
          </span>
        ))}
      </div>
    )
    const ultimo = eventos.filter(ev => ev.tipo === 'gol').slice(-1)[0]
    return (
      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        {parciales.length > 0 && (
          <p style={{ textAlign: 'center', fontSize: '0.74rem', color: '#9a9a9a', marginBottom: 8 }}>
            {parciales.map(x => x.nombre.replace(' C', ' cuarto') + ': ' + x.a + '-' + x.b).join(' · ')}
          </p>
        )}
        {ultimo && !compacto && (
          <p style={{ textAlign: 'center', fontSize: '0.72rem', color: '#666', marginBottom: 8 }}>
            Última canasta: {nombreCanasta(ultimo.valor || 1)} de {ultimo.jugador} · {etiquetaMinuto(deporte, ultimo.minuto)}
          </p>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {col(partido.equipo1_id, 'right')}
          {col(partido.equipo2_id, 'left')}
        </div>
      </div>
    )
  }

  const columna = (equipoId, alinear) => (
    <div style={{ textAlign: alinear, display: 'flex', flexDirection: 'column', gap: 3 }}>
      {eventos.filter(ev => String(ev.equipo_id) === String(equipoId)).map(ev => (
        <span key={ev.id} style={{ fontSize: compacto ? '0.72rem' : '0.78rem', color: '#bbb' }}>
          {alinear === 'right'
            ? <>{ev.jugador}{ev.dorsal != null ? ` (${ev.dorsal})` : ''}{pres.tieneMinuto && ev.minuto != null ? ' ' + etiquetaMinuto(deporte, ev.minuto) : ''} {iconoEvento(ev.tipo, deporte)}</>
            : <>{iconoEvento(ev.tipo, deporte)} {ev.jugador}{ev.dorsal != null ? ` (${ev.dorsal})` : ''}{pres.tieneMinuto && ev.minuto != null ? ' ' + etiquetaMinuto(deporte, ev.minuto) : ''}</>}
        </span>
      ))}
    </div>
  )

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 12,
                  paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
      {columna(partido.equipo1_id, 'right')}
      {columna(partido.equipo2_id, 'left')}
    </div>
  )
}
