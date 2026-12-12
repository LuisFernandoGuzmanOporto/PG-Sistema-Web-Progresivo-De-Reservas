import { useEffect, useState } from 'react'
import {
  etapasDelTorneo, armarCalendario, moverFila, revisarCalendario, costoDelCalendario,
  cambiarFinDeFila, margenDeFila,
} from '../lib/calendario'
import { DIAS_SEMANA, DIA_INDICE } from '../lib/jornadas'
import { FORMATOS, gruposSugeridos } from '../lib/torneo'
import { choquesEnFranja, mantenimientoDe, entrenamientosDeEmpresa, mismo } from '../lib/datos'
import { hoyBolivia, nombreDia, diaConFecha, noAntesDe } from '../lib/fecha'
import { montoBs } from '../lib/dinero'

// ─────────────────────────────────────────────────────────────────────────────
// CALENDARIO POR RONDAS (en los formularios de crear torneo)
//
// El organizador elige desde qué día, qué días de la semana y a qué hora
// empieza; el calendario se arma solo: cada etapa (fecha de liga, fecha de
// grupos, octavos, cuartos, semis, final) en un día de juego, con las horas
// justas de sus partidos. Después puede mover cada día o su hora de inicio.
// Lo usan el cliente (CrearTorneo) y el administrador (GestionTorneos).
// ─────────────────────────────────────────────────────────────────────────────

// Quién juega las últimas dos etapas, para que no se confundan
const DETALLE_RONDA = {
  'Tercer puesto': 'Los dos que pierden las semifinales',
  'Final': 'Los dos que ganan las semifinales',
}
const iconoDeFila = (f) => f.ronda === 'Tercer puesto' ? '🥉 ' : f.ronda === 'Final' ? '🏆 ' : f.fase === 'eliminatoria' ? '🏅 ' : '⚽ '

const quitarTilde = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
const DIA_DE_INDICE = Object.fromEntries(Object.entries(DIA_INDICE).map(([k, v]) => [v, k]))
const diaDe = (iso) => { const [a, m, d] = iso.split('-').map(Number); return DIA_DE_INDICE[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] }

/** Por qué no se puede usar la cancha ese día a esas horas, o null. */
export function choqueDeFila(empresaId, cancha, f) {
  if (!cancha || !f.fecha) return null
  const m = mantenimientoDe(cancha.id, f.fecha)
  if (m) return `Ese día la cancha está en mantenimiento (${m.motivo}).`
  const fin = f.horaFin === '24:00' ? '23:59' : f.horaFin
  const r = choquesEnFranja(empresaId, cancha.nombre, [f.fecha], f.horaInicio, fin)[0]
  if (r) {
    const quien = r.torneo ? 'el torneo ' + r.torneo : r.origen === 'torneo' ? 'otro torneo' : 'una reserva'
    return `De ${r.horaInicio} a ${r.horaFin} la cancha ya está tomada por ${quien}. Cambia la hora o el día.`
  }
  const dia = quitarTilde(diaDe(f.fecha))
  const e = entrenamientosDeEmpresa(empresaId).find(x => mismo(x.cancha_id, cancha.id) &&
    (x.dias || []).some(d => quitarTilde(d).slice(0, 3) === dia) &&
    x.horaInicio < fin && x.horaFin > f.horaInicio)
  if (e) return `De ${e.horaInicio} a ${e.horaFin} está el entrenamiento «${e.nombre}». Cambia la hora o el día.`
  return null
}

/** Los problemas del calendario: { [fila]: texto }, y el primero para el aviso del paso. */
export function problemasDelCalendario({ filas, empresaId, cancha, atiende, inscripcionHasta }) {
  const errores = revisarCalendario(filas || [], {
    hoy: hoyBolivia(), inscripcionHasta, atiende,
    choques: (f) => choqueDeFila(empresaId, cancha, f),
  })
  const primera = Object.keys(errores)[0]
  return { errores, primero: primera != null ? `${filas[primera].nombre} (${diaConFecha(filas[primera].fecha)}): ${errores[primera]}` : null }
}

export default function CalendarioPorRondas({
  empresaId, cancha, atiende, formato, equipos, fechaInicio, inscripcionHasta,
  dias, horaInicio, horaFin, horasPorPartido, tercerPuesto = true, onCambiar, filas, onFilas, mostrarErrores, delComplejo,
}) {
  const [errorArmar, setErrorArmar] = useState(null)

  // Se arma de nuevo cuando cambia algo de lo que depende. Lo que se movió a
  // mano se pierde en ese caso: se avisa abajo.
  useEffect(() => {
    if (!formato || !fechaInicio || !horaInicio) { onFilas([]); setErrorArmar(null); return }
    const r = armarCalendario({
      etapas: etapasDelTorneo({ formato, equipos, tercerPuesto }),
      fechaInicio, dias, horaInicio, horaFin, horasPorPartido, cierre: atiende?.hasta,
    })
    onFilas(r.filas)
    setErrorArmar(r.error)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formato, equipos, fechaInicio, (dias || []).join(','), horaInicio, horaFin, horasPorPartido, tercerPuesto, atiende?.hasta])

  const { errores } = problemasDelCalendario({ filas, empresaId, cancha, atiende, inscripcionHasta })
  const costo = costoDelCalendario(filas, cancha?.precio)
  // Lo que costaría con el sistema anterior: el bloque más largo, todos los días
  const masLarga = Math.max(0, ...filas.map(f => Number(f.horaFin.slice(0, 2)) - Number(f.horaInicio.slice(0, 2))))
  const bloqueFijo = filas.length * masLarga
  const horasDelDia = []
  const desde = Number((atiende?.desde || '06:00').slice(0, 2))
  const hasta = atiende?.hasta && atiende.hasta !== '00:00' ? Number(atiende.hasta.slice(0, 2)) : 24
  for (let x = desde; x < hasta; x++) horasDelDia.push(String(x).padStart(2, '0') + ':00')
  // Hasta: de una hora después del inicio al cierre (medianoche se escribe 00:00)
  const horasDeFin = []
  for (let x = Number(String(horaInicio || '00').slice(0, 2)) + 1; x <= hasta; x++) horasDeFin.push(x === 24 ? '00:00' : String(x).padStart(2, '0') + ':00')
  const cambiarDesde = (v) => {
    onCambiar('horaInicio', v)
    // Si el fin queda antes del nuevo inicio, se corre: al menos un partido
    const fin = horaFin === '00:00' ? 24 : Number(String(horaFin || '00').slice(0, 2))
    const ini = Number(v.slice(0, 2))
    if (fin <= ini) onCambiar('horaFin', String(Math.min(ini + (Number(horasPorPartido) || 1), hasta)).padStart(2, '0') + ':00')
  }

  const toggleDia = (d) => onCambiar('dias', dias.includes(d) ? dias.filter(x => x !== d) : [...dias, d])
  const etiqueta = { fontSize: '0.74rem', color: '#888', fontWeight: 600, display: 'block', marginBottom: 4 }
  const veces = {}

  return (
    <div id="campo-calendario" tabIndex={-1} style={{ padding: 16, background: 'rgba(0,188,212,0.05)', border: '1px solid rgba(0,188,212,0.2)', borderRadius: 12 }}>
      <p style={{ color: '#00BCD4', fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>📅 Calendario por rondas</p>
      <p style={{ color: '#888', fontSize: '0.78rem', marginBottom: 14, lineHeight: 1.5 }}>
        Cada etapa se juega en un día y reserva solo las horas de sus partidos: los cuartos usan la mitad
        que los octavos, y la final solo lo que dura. Si al cerrar las inscripciones hay menos equipos,
        al sortear se sueltan las horas que sobran.
      </p>

      <span style={etiqueta}>Días de la semana en que se juega</span>
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 6 }}>
        {DIAS_SEMANA.map(d => {
          const on = dias.includes(d)
          return (
            <button key={d} type="button" onClick={() => toggleDia(d)} aria-pressed={on}
              style={{ padding: '8px 12px', borderRadius: 9, cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.8rem',
                background: on ? 'rgba(0,188,212,0.18)' : '#1a1a1a', border: '1px solid ' + (on ? '#00BCD4' : '#2a2a2a'),
                color: on ? '#00BCD4' : '#777' }}>
              {nombreDia(d)}
            </button>
          )
        })}
      </div>
      <p style={{ fontSize: '0.72rem', color: '#666', marginBottom: 12 }}>
        {dias.length ? 'Las etapas van en esos días, una tras otra.' : 'Sin marcar ninguno, se usa un día tras otro.'}
      </p>

      <span style={etiqueta}>Horario de juego de cada día</span>
      <div data-columnas style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 6 }}>
        <label>
          <span style={{ ...etiqueta, fontWeight: 400 }}>Desde</span>
          <select className="input" value={horaInicio} onChange={e => cambiarDesde(e.target.value)} style={{ marginBottom: 0 }}>
            {horasDelDia.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label>
          <span style={{ ...etiqueta, fontWeight: 400 }}>Hasta</span>
          <select className="input" value={horaFin} onChange={e => onCambiar('horaFin', e.target.value)} style={{ marginBottom: 0 }}>
            {horasDeFin.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
      </div>
      <p style={{ fontSize: '0.72rem', color: '#666', marginBottom: 12 }}>
        {(() => {
          // Cuántos partidos entran en un día con ese horario
          const fin = horaFin === '00:00' ? 24 : Number(String(horaFin || '00').slice(0, 2))
          const porDia = Math.max(0, Math.floor((Math.min(fin, hasta) - Number(String(horaInicio || '00').slice(0, 2))) / (Number(horasPorPartido) || 1)))
          return <>Con ese horario entran <strong style={{ color: '#9be7f0' }}>{porDia} partido{porDia === 1 ? '' : 's'} por día</strong>. </>
        })()}
        Si una etapa tiene más, se reparte en partes iguales entre los días que hagan falta.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12, marginBottom: 12 }}>
        <label>
          <span style={etiqueta}>Cada partido ocupa</span>
          <select className="input" value={horasPorPartido} onChange={e => onCambiar('horasPorPartido', Number(e.target.value))} style={{ marginBottom: 0 }}>
            <option value={1}>1 hora de cancha</option>
            <option value={2}>2 horas de cancha</option>
          </select>
        </label>
      </div>
      {atiende && <p style={{ fontSize: '0.74rem', color: '#888', marginBottom: 10 }}>🕐 {atiende.texto}</p>}
      {formato === FORMATOS.GRUPOS && (
        <p style={{ fontSize: '0.74rem', color: '#888', marginBottom: 10 }}>
          Calculado con {gruposSugeridos(Number(equipos))} grupo{gruposSugeridos(Number(equipos)) > 1 ? 's' : ''} y
          dos clasificados por grupo. Si al sortear se eligen otros, se ajusta.
        </p>
      )}
      {/* El partido por el tercer puesto: solo si hay semifinales */}
      {formato !== FORMATOS.LIGA && Number(equipos) >= 3 && (
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', marginBottom: 12,
          borderRadius: 10, background: 'rgba(205,127,50,0.07)', border: '1px solid rgba(205,127,50,0.3)', cursor: 'pointer' }}>
          <input type="checkbox" checked={tercerPuesto} onChange={e => onCambiar('tercerPuesto', e.target.checked)}
            style={{ marginTop: 3, accentColor: '#cd7f32' }} />
          <span>
            <span style={{ display: 'block', color: '#e0a060', fontSize: '0.82rem', fontWeight: 700 }}>🥉 Se juega el partido por el tercer puesto</span>
            <span style={{ display: 'block', color: '#888', fontSize: '0.74rem', lineHeight: 1.5 }}>
              {tercerPuesto
                ? 'Lo juegan los dos que pierden las semifinales, el día de la final y antes de ella.'
                : 'Sin ese partido, el tercer lugar lo comparten los dos que pierden las semifinales.'}
            </span>
          </span>
        </label>
      )}

      {!fechaInicio ? (
        <p style={{ color: '#888', fontSize: '0.8rem' }}>Elige la fecha de inicio para armar el calendario.</p>
      ) : errorArmar ? (
        <p role="alert" style={{ color: '#ef4444', fontSize: '0.8rem' }}>⚠ {errorArmar}</p>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filas.map((f, i) => {
              veces[f.etapa] = (veces[f.etapa] || 0) + 1
              const deLaEtapa = filas.filter(x => x.etapa === f.etapa)
              const parte = deLaEtapa.length > 1 ? ` · día ${veces[f.etapa]} de ${deLaEtapa.length}` : ''
              const totalEtapa = deLaEtapa.reduce((s, x) => s + x.partidos, 0)
              const horas = Number(f.horaFin.slice(0, 2)) - Number(f.horaInicio.slice(0, 2))
              const err = errores[i]
              return (
                <div key={i} style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(0,0,0,0.3)',
                  border: '1px solid ' + (err && mostrarErrores ? 'rgba(239,68,68,0.5)' : err ? 'rgba(245,158,11,0.4)' : '#2a2a2a') }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <span style={{ color: '#f5f5f5', fontWeight: 700, fontSize: '0.84rem' }}>
                      {iconoDeFila(f)}{f.nombre}{parte}
                      {DETALLE_RONDA[f.ronda] && (
                        <span style={{ display: 'block', color: '#666', fontWeight: 400, fontSize: '0.72rem' }}>{DETALLE_RONDA[f.ronda]}</span>
                      )}
                    </span>
                    <span style={{ color: '#888', fontSize: '0.76rem' }}>
                      {f.partidos} partido{f.partidos > 1 ? 's' : ''} · {horas} h · Bs. {montoBs(horas * (cancha?.precio || 0))}
                    </span>
                    {margenDeFila(f, horasPorPartido) > 0 && (
                      <span style={{ flexBasis: '100%', color: '#f59e0b', fontWeight: 400, fontSize: '0.72rem' }}>
                        Incluye {margenDeFila(f, horasPorPartido)} h de margen (descansos o atrasos): también se reservan y se pagan.
                      </span>
                    )}
                    {/* Una etapa en varios días: decir por qué, en su primer día.
                        En una fecha de grupos o de liga juegan todos los equipos
                        una vez; esos partidos no se pueden pasar a otra fecha. */}
                    {deLaEtapa.length > 1 && veces[f.etapa] === 1 && (
                      <span style={{ flexBasis: '100%', color: '#888', fontWeight: 400, fontSize: '0.72rem', lineHeight: 1.45 }}>
                        {f.nombre} tiene {totalEtapa} partidos{f.fase === 'grupos' ? ' (juegan todos los equipos una vez)' : ''} y
                        va en {deLaEtapa.length} días. Para jugarla en menos días, amplía el «Hasta» de arriba o el «Termina» de cada día.
                      </span>
                    )}
                  </div>
                  {/* La fecha en su renglón y debajo las dos horas: en tres columnas
                      no entraba en el celular (en el iPhone la fecha se salía) */}
                  {(() => {
                    // No antes de hoy ni antes del día de la etapa anterior
                    const minimo = [hoyBolivia(), filas[i - 1]?.fecha].filter(Boolean).sort().pop()
                    const ini = Number(f.horaInicio.slice(0, 2))
                    const hpp = Number(horasPorPartido) || 1
                    // Cualquier hora hasta el cierre de la cancha: si sobra tiempo
                    // para los partidos, queda como margen (y se reserva)
                    const opciones = []
                    for (let x = ini + hpp; x <= hasta; x++) opciones.push(x === 24 ? '00:00' : String(x).padStart(2, '0') + ':00')
                    return (
                      <>
                        <input type="date" className="input" value={f.fecha} min={minimo} style={{ marginBottom: 0 }}
                          aria-label={'Fecha de ' + f.nombre + parte}
                          onChange={e => e.target.value && onFilas(moverFila(filas, i, { fecha: noAntesDe(e.target.value, minimo) }, horasPorPartido))} />
                        <div data-columnas style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
                          <label style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#777', marginBottom: 3 }}>Empieza</span>
                            <select className="input" value={f.horaInicio} style={{ marginBottom: 0 }}
                              aria-label={'Hora de inicio de ' + f.nombre + parte}
                              onChange={e => onFilas(moverFila(filas, i, { horaInicio: e.target.value }, horasPorPartido))}>
                              {horasDelDia.map(x => <option key={x} value={x}>{x}</option>)}
                            </select>
                          </label>
                          {/* Hasta qué hora ese día: cambia cuántos partidos entran.
                              Lo que sobra o falta se acomoda en los días siguientes. */}
                          <label style={{ minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#777', marginBottom: 3 }}>Termina</span>
                            <select className="input" value={f.horaFin === '24:00' ? '00:00' : f.horaFin} style={{ marginBottom: 0 }}
                              aria-label={'Hasta qué hora se juega ' + f.nombre + parte}
                              onChange={e => onFilas(cambiarFinDeFila(filas, i, e.target.value,
                                { dias, horaInicio, horaFin, horasPorPartido, cierre: atiende?.hasta }))}>
                              {opciones.map(x => <option key={x} value={x}>{x}</option>)}
                            </select>
                          </label>
                        </div>
                      </>
                    )
                  })()}
                  <p style={{ color: '#666', fontSize: '0.72rem', marginTop: 4 }}>{diaConFecha(f.fecha)}</p>
                  {err && <p role="alert" style={{ color: mostrarErrores ? '#ef4444' : '#f59e0b', fontSize: '0.76rem', marginTop: 4 }}>⚠ {err}</p>}
                </div>
              )
            })}
          </div>

          {filas.length > 0 && (
            <div style={{ marginTop: 12, padding: '12px 14px', background: 'rgba(0,0,0,0.35)', borderRadius: 10 }}>
              {/* En el celular las dos partes van una debajo de la otra: juntas
                  quedaba «lun 21 dic8 horas» y se leía «218 horas» */}
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 12px', fontSize: '0.8rem', color: '#888', marginBottom: 4 }}>
                <span>{costo.dias} día{costo.dias > 1 ? 's' : ''} de juego · {diaConFecha(filas[0].fecha)} a {diaConFecha(filas[filas.length - 1].fecha)}</span>
                <span>{costo.horas} horas de cancha</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 12px', paddingTop: 8, borderTop: '1px solid #2a2a2a' }}>
                <span style={{ fontSize: '0.8rem', color: '#888' }}>Bs. {montoBs(cancha?.precio || 0)} por hora</span>
                <span style={{ fontFamily: 'Bebas Neue', fontSize: '1.5rem', color: '#f59e0b' }}>Total: Bs. {montoBs(costo.total)}</span>
              </div>
              {delComplejo && (
                <p style={{ fontSize: '0.74rem', color: '#888', marginTop: 6 }}>
                  Como el torneo es tuyo no se te cobra, pero la cancha queda ocupada esas {costo.horas} horas
                  (equivalen a Bs. {montoBs(costo.total)} que no vas a poder alquilar).
                </p>
              )}
              {bloqueFijo > costo.horas && (
                <p style={{ fontSize: '0.74rem', color: '#22c55e', marginTop: 6 }}>
                  Con el mismo horario todos los días serían {bloqueFijo} horas: te ahorras {bloqueFijo - costo.horas} horas
                  (Bs. {montoBs((bloqueFijo - costo.horas) * (cancha?.precio || 0))}).
                </p>
              )}
              <p style={{ fontSize: '0.72rem', color: '#666', marginTop: 6 }}>
                Puedes mover cada día, su hora de inicio y hasta qué hora se juega: si ese día entran menos
                partidos, los que sobran pasan a los días siguientes. Para jugar más un día, pon la etapa
                siguiente en esa misma fecha, después de la hora de fin. Si cambias el formato, los equipos,
                la fecha de inicio, los días, el horario, la duración o el tercer puesto, el calendario se vuelve a armar.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * El calendario para mirar: qué etapa se juega qué día y de qué hora a qué
 * hora. Va en la ficha del torneo (lo ve quien se quiere inscribir) y en la
 * solicitud de cancha que revisa el complejo.
 */
export function VerCalendario({ filas, compacto }) {
  const lista = (filas || []).filter(f => f.partidos > 0)
  if (!lista.length) return null
  const veces = {}
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {lista.map((f, i) => {
        veces[f.etapa] = (veces[f.etapa] || 0) + 1
        const parte = lista.filter(x => x.etapa === f.etapa).length > 1 ? ` · día ${veces[f.etapa]}` : ''
        return (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap',
            fontSize: compacto ? '0.76rem' : '0.8rem', padding: '5px 0', borderTop: i ? '1px solid #1e1e1e' : 'none' }}>
            <span style={{ color: '#ddd', fontWeight: 600 }}>
              {iconoDeFila(f)}{f.nombre}{parte}
              <span style={{ color: '#666', fontWeight: 400 }}> · {f.partidos} partido{f.partidos > 1 ? 's' : ''}</span>
            </span>
            <span style={{ color: '#9be7f0', whiteSpace: 'nowrap' }}>{diaConFecha(f.fecha)} · {f.horaInicio} a {f.horaFin}</span>
          </div>
        )
      })}
    </div>
  )
}
