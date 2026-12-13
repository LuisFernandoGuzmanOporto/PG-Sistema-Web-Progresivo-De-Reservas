// ─────────────────────────────────────────────────────────────────────────────
// CALENDARIO POR RONDAS DE UN TORNEO
//
// Antes un torneo reservaba el mismo bloque de horas en todas sus jornadas
// (por ejemplo, de 08:00 a 16:00 cada sábado). En una eliminación cada ronda
// tiene la mitad de partidos que la anterior: los cuartos usaban 4 de esas 8
// horas, la semifinal 2 y la final 2, y el resto se pagaba sin usarse.
// (Pedido de Fernando, revisión del 11/12/2026.)
//
// Ahora el torneo se divide en etapas (fechas de la liga, fechas de grupos y
// rondas de la eliminatoria). Cada etapa se juega en un día y reserva solo las
// horas de sus partidos, dentro del horario que elige el organizador (por
// ejemplo de 09:00 a 13:00). Si una etapa no entra en un día, se reparte en
// partes iguales entre los días que hagan falta: 16 partidos en dos días son
// 8 y 8, no 13 y 3 (revisión de Fernando, 12/12/2026).
//
// Cada fila del calendario es un día de juego de una etapa:
//   { etapa, nombre, fase, ronda, fecha, horaInicio, horaFin, partidos }
// y se convierte en UNA reserva de la cancha con exactamente esas horas.
// ─────────────────────────────────────────────────────────────────────────────

import { FORMATOS, tamanoCuadro, nombreRonda, gruposSugeridos } from './torneo.js'
import { DIA_INDICE } from './jornadas.js'

const h = (t) => Number(String(t || '0').slice(0, 2))
const hhmm = (n) => String(n).padStart(2, '0') + ':00'
const aUTC = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return Date.UTC(a, m - 1, d) }
const sumarDia = (iso) => new Date(aUTC(iso) + 86400000).toISOString().slice(0, 10)
const diaSemana = (iso) => new Date(aUTC(iso)).getUTCDay()

/** Partidos por fecha de un grupo (todos contra todos, con uno libre si son impares). */
const fechasDeGrupo = (n) => n < 2 ? [] : Array(n % 2 ? n : n - 1).fill(Math.floor(n / 2))

/** Reparte equipos en grupos lo más parejos posible: 10 en 4 → [3, 3, 2, 2]. */
const tamanosDeGrupos = (equipos, grupos) =>
  Array.from({ length: grupos }, (_, i) => Math.floor(equipos / grupos) + (i < equipos % grupos ? 1 : 0))

/**
 * Las rondas de una eliminatoria a partir de cuántas llaves tiene la primera.
 *
 * La final es UN partido: el de los dos ganadores de las semifinales. Los dos
 * que pierden las semifinales juegan aparte el partido por el tercer puesto
 * (el sistema lo arma solo y el torneo tiene premio al tercero). Antes los dos
 * iban juntos como «Final · 2 partidos» y parecía que la final tenía dos
 * partidos (revisión de Fernando, 12/12/2026). Ahora son dos etapas: primero
 * el tercer puesto y, ese mismo día a continuación, la final.
 *
 * El tercer puesto es opcional (migraciones/068): sin él, solo la final.
 */
function rondasEliminatorias(llavesPrimera, partidosPrimera = llavesPrimera, tercerPuesto = true) {
  const etapas = []
  for (let llaves = llavesPrimera, i = 0; llaves >= 1; llaves /= 2, i++) {
    const nombre = nombreRonda(llaves)
    const partidos = i === 0 ? partidosPrimera : llaves
    if (llaves === 1 && llavesPrimera >= 2 && tercerPuesto) {
      etapas.push({ etapa: 'r:Tercer puesto', nombre: 'Tercer puesto', fase: 'eliminatoria', ronda: 'Tercer puesto', partidos: 1 })
      etapas.push({ etapa: 'r:Final', nombre: 'Final', fase: 'eliminatoria', ronda: 'Final', partidos: 1, mismoDia: true })
    } else {
      etapas.push({ etapa: 'r:' + nombre, nombre, fase: 'eliminatoria', ronda: nombre, partidos })
    }
  }
  return etapas
}

/**
 * Las etapas del torneo y cuántos partidos tiene cada una.
 *
 * Al crearlo se calcula con el máximo de equipos; al sortear, con los que de
 * verdad se inscribieron (y los grupos elegidos), para soltar lo que sobra.
 */
export function etapasDelTorneo({ formato, equipos, grupos, tercerPuesto = true }) {
  const n = Number(equipos) || 0
  if (n < 2) return []

  if (formato === FORMATOS.LIGA) {
    return fechasDeGrupo(n).map((partidos, i) => ({
      etapa: 'f' + (i + 1), nombre: 'Fecha ' + (i + 1), fase: 'grupos', ronda: null, partidos,
    }))
  }

  if (formato === FORMATOS.ELIMINACION) {
    const lugares = tamanoCuadro(n)
    // Con menos equipos que lugares, algunos pasan libres: la primera ronda
    // tiene menos partidos (6 equipos en un cuadro de 8 → 2 partidos)
    return rondasEliminatorias(lugares / 2, n - lugares / 2, tercerPuesto)
  }

  // Grupos + eliminación
  const g = Math.max(1, Number(grupos) || gruposSugeridos(n))
  const porGrupo = tamanosDeGrupos(n, g).map(fechasDeGrupo)
  const totalFechas = Math.max(0, ...porGrupo.map(f => f.length))
  const deGrupos = Array.from({ length: totalFechas }, (_, i) => ({
    etapa: 'g' + (i + 1), nombre: 'Grupos · fecha ' + (i + 1), fase: 'grupos', ronda: null,
    partidos: porGrupo.reduce((s, f) => s + (f[i] || 0), 0),
  })).filter(e => e.partidos > 0)
  // Clasifican dos por grupo; con un solo grupo, los cuatro primeros a semifinales
  return [...deGrupos, ...rondasEliminatorias(g === 1 ? 2 : g, g === 1 ? 2 : g, tercerPuesto)]
}

/** Hasta qué hora se puede jugar ('00:00' es medianoche). */
const horaDeCierre = (cierre) => !cierre ? 24 : cierre === '00:00' ? 24 : h(cierre)

/**
 * Arma el calendario: cada etapa empieza en un día de juego nuevo y sus
 * partidos van de corrido desde la hora de inicio, sin pasar la hora de fin
 * (ni el cierre del complejo). Si no entran en un día, se reparten parejo
 * entre los días de juego que hagan falta.
 *
 * dias: los días de la semana en que se juega (['Sab', 'Dom']); vacío = todos.
 */
export function armarCalendario({ etapas, fechaInicio, dias = [], horaInicio, horaFin, horasPorPartido = 1, cierre }) {
  if (!fechaInicio || !horaInicio || !etapas?.length) return { filas: [], error: null }
  const hpp = Math.max(1, Number(horasPorPartido) || 1)
  const fin = Math.min(horaFin ? horaDeCierre(horaFin) : 24, horaDeCierre(cierre))
  const porDia = Math.floor((fin - h(horaInicio)) / hpp)
  if (porDia < 1) {
    return { filas: [], error: `De ${horaInicio} a ${horaFin || cierre} no entra ni un partido de ${hpp === 1 ? 'una hora' : hpp + ' horas'}. Amplía el horario de juego.` }
  }
  const permitidos = dias.length ? new Set(dias.map(d => DIA_INDICE[d])) : null
  const siguiente = (iso) => {
    let d = iso
    for (let i = 0; i < 8; i++) { if (!permitidos || permitidos.has(diaSemana(d))) return d; d = sumarDia(d) }
    return d
  }

  const filas = []
  let fecha = siguiente(fechaInicio)
  for (const e of etapas) {
    // La final va el mismo día que el tercer puesto, a continuación, si entra
    // en el horario; si no, al día de juego siguiente
    const antes = filas[filas.length - 1]
    if (e.mismoDia && antes) {
      const ini = h(antes.horaFin)
      if (ini + e.partidos * hpp <= fin) {
        filas.push({
          etapa: e.etapa, nombre: e.nombre, fase: e.fase, ronda: e.ronda,
          fecha: antes.fecha, horaInicio: hhmm(ini), horaFin: hhmm(ini + e.partidos * hpp), partidos: e.partidos,
        })
        continue
      }
    }
    // Cuántos días hacen falta y cuántos partidos van en cada uno, parejo
    const nDias = Math.ceil(e.partidos / porDia)
    const base = Math.floor(e.partidos / nDias)
    const sobran = e.partidos % nDias
    for (let k = 0; k < nDias; k++) {
      const n = base + (k < sobran ? 1 : 0)
      filas.push({
        etapa: e.etapa, nombre: e.nombre, fase: e.fase, ronda: e.ronda,
        fecha, horaInicio, horaFin: hhmm(h(horaInicio) + n * hpp), partidos: n,
      })
      fecha = siguiente(sumarDia(fecha))
    }
  }
  return { filas, error: null }
}

/** Cuántos partidos le pueden tocar como máximo a una fila: los que le quedan a su etapa. */
export function maxPartidosDeFila(filas, i) {
  const f = filas[i]
  if (!f) return 0
  const total = filas.filter(x => x.etapa === f.etapa).reduce((s, x) => s + x.partidos, 0)
  const antes = filas.slice(0, i).filter(x => x.etapa === f.etapa).reduce((s, x) => s + x.partidos, 0)
  return total - antes
}

/**
 * Cambia hasta qué hora se juega un día: con eso cambian los partidos de ese
 * día (por ejemplo, de 09:00 a 14:00 entra uno más). Lo que sobra o falta de
 * su etapa, y todas las etapas siguientes, se vuelven a acomodar solos desde
 * el día de juego siguiente; lo anterior queda como estaba.
 * (Pedido de Fernando, 12/12/2026: «se debería poder ajustar el fin».)
 */
export function cambiarFinDeFila(filas, i, horaFinNueva, { dias = [], horaInicio, horaFin, horasPorPartido = 1, cierre } = {}) {
  const f = filas[i]
  if (!f) return filas
  const hpp = Math.max(1, Number(horasPorPartido) || 1)
  const maxN = maxPartidosDeFila(filas, i)
  const fin = horaFinNueva === '00:00' ? 24 : h(horaFinNueva)
  const n = Math.min(maxN, Math.max(1, Math.floor((fin - h(f.horaInicio)) / hpp)))
  // La hora elegida se respeta aunque sobre tiempo: de 09:00 a 21:00 con 6
  // partidos quedan 6 horas de margen (descansos, atrasos). Antes «Termina»
  // solo ofrecía las horas que usaban los partidos (Fernando, 12/12/2026).
  const fila = { ...f, partidos: n, horaFin: hhmm(Math.max(fin, h(f.horaInicio) + n * hpp)) }
  // Si no cambian los partidos de ese día, lo demás queda como estaba
  if (n === f.partidos) return filas.map((x, k) => (k === i ? fila : x))

  // Lo que queda por armar: el resto de esta etapa y las etapas que siguen
  const totalDe = (etapa) => filas.filter(x => x.etapa === etapa).reduce((s, x) => s + x.partidos, 0)
  const resto = []
  if (maxN - n > 0) resto.push({ etapa: f.etapa, nombre: f.nombre, fase: f.fase, ronda: f.ronda, partidos: maxN - n })
  const vistos = new Set([f.etapa])
  for (const x of filas.slice(i + 1)) {
    if (vistos.has(x.etapa)) continue
    vistos.add(x.etapa)
    resto.push({ etapa: x.etapa, nombre: x.nombre, fase: x.fase, ronda: x.ronda, partidos: totalDe(x.etapa),
                 mismoDia: x.ronda === 'Final' && resto.some(e => e.ronda === 'Tercer puesto') })
  }
  if (!resto.length) return [...filas.slice(0, i), fila]
  const { filas: despues } = armarCalendario({
    etapas: resto, fechaInicio: sumarDia(f.fecha), dias, horaInicio, horaFin, horasPorPartido: hpp, cierre,
  })
  return [...filas.slice(0, i), fila, ...despues]
}

/** Cambia la fecha o la hora de inicio de una fila; la de fin sale sola. */
export function moverFila(filas, i, { fecha, horaInicio }, horasPorPartido = 1) {
  const hpp = Math.max(1, Number(horasPorPartido) || 1)
  return filas.map((f, k) => {
    if (k !== i) return f
    const ini = horaInicio || f.horaInicio
    // Al mover la hora de inicio se corre todo el bloque, con su margen
    const duracion = Math.max(f.partidos * hpp, h(f.horaFin === '00:00' ? '24:00' : f.horaFin) - h(f.horaInicio))
    return { ...f, fecha: fecha || f.fecha, horaInicio: ini, horaFin: hhmm(h(ini) + duracion) }
  })
}

/**
 * Qué está mal en el calendario, fila por fila: { [índice]: 'texto' }.
 * Revisa que no esté en el pasado, que vaya en orden (una ronda necesita los
 * resultados de la anterior), que entre en el horario y que no choque.
 */
export function revisarCalendario(filas, { hoy, inscripcionHasta, atiende, choques } = {}) {
  const errores = {}
  filas.forEach((f, i) => {
    const antes = filas[i - 1]
    if (!f.fecha) errores[i] = 'Elige la fecha.'
    else if (hoy && f.fecha < hoy) errores[i] = 'Esa fecha ya pasó.'
    else if (i === 0 && inscripcionHasta && f.fecha < inscripcionHasta)
      errores[i] = 'Tiene que ser el día en que cierran las inscripciones o después.'
    else if (antes && (f.fecha < antes.fecha || (f.fecha === antes.fecha && f.horaInicio < antes.horaFin)))
      errores[i] = `Tiene que ir después de «${antes.nombre}» (${antes.fecha === f.fecha ? 'ese día termina a las ' + antes.horaFin : 'el ' + antes.fecha.slice(8) + '/' + antes.fecha.slice(5, 7)}).`
    else if (atiende?.revisar(f.horaInicio, f.horaFin === '24:00' ? '00:00' : f.horaFin))
      errores[i] = atiende.revisar(f.horaInicio, f.horaFin === '24:00' ? '00:00' : f.horaFin).texto
    else if (choques?.(f)) errores[i] = choques(f)
  })
  return errores
}

/** Horas de cancha y lo que cuestan. */
export function costoDelCalendario(filas = [], precioHora = 0) {
  const horas = filas.reduce((s, f) => s + Math.max(0, h(f.horaFin === '00:00' ? '24:00' : f.horaFin) - h(f.horaInicio)), 0)
  // Días distintos, no etapas: el tercer puesto y la final el mismo domingo
  // son un solo día de juego (decía «3 días» con sábado y domingo)
  const dias = new Set(filas.map(f => f.fecha).filter(Boolean)).size || filas.length
  return { dias, horas, total: horas * (Number(precioHora) || 0) }
}

/** La hora de cada partido, en orden, de las filas indicadas: [{ fecha, hora }]. */
export function turnosDelCalendario(filas = [], horasPorPartido = 1) {
  const hpp = Math.max(1, Number(horasPorPartido) || 1)
  const turnos = []
  for (const f of filas) {
    for (let k = 0; k < f.partidos; k++) turnos.push({ fecha: f.fecha, hora: hhmm(h(f.horaInicio) + k * hpp) })
  }
  return turnos
}

/**
 * Cuándo se juega una llave de la eliminatoria ('Cuartos de final 3',
 * 'Final', 'Tercer puesto'), según el calendario. null si no la tiene.
 */
export function horarioDeLlave(filas = [], llave, horasPorPartido = 1) {
  if (!filas?.length || !llave) return null
  const ronda = String(llave).replace(/ \d+$/, '')
  const deLaRonda = filas.filter(f => f.fase === 'eliminatoria' && f.ronda === ronda)
  const turnos = turnosDelCalendario(deLaRonda, horasPorPartido)
  if (!turnos.length) return null
  // La final es un partido (el tercer puesto tiene su propia etapa)
  if (llave === 'Final' || llave === 'Tercer puesto') return turnos[turnos.length - 1]
  return turnos[(Number(String(llave).match(/ (\d+)$/)?.[1]) || 1) - 1] || null
}

/**
 * Ajusta el calendario a lo que de verdad se juega (al sortear): cada etapa
 * se queda con los partidos reales, empezando por sus primeros días. Las
 * filas que quedan en cero se sueltan; nunca se agregan horas.
 *
 * Devuelve las filas nuevas, las horas que se sueltan y lo que no entró
 * (por ejemplo, si se eligieron más grupos que los calculados).
 */
export function ajustarCalendario(filas = [], etapasReales = [], horasPorPartido = 1) {
  const hpp = Math.max(1, Number(horasPorPartido) || 1)
  const reales = Object.fromEntries(etapasReales.map(e => [e.etapa, e.partidos]))
  const quedan = { ...reales }
  const nuevas = filas.map(f => {
    const n = Math.min(f.partidos, Math.max(0, quedan[f.etapa] || 0))
    quedan[f.etapa] = (quedan[f.etapa] || 0) - n
    // El margen que eligió el organizador (descansos) se mantiene
    const margen = Math.max(0, h(f.horaFin === '00:00' ? '24:00' : f.horaFin) - h(f.horaInicio) - f.partidos * hpp)
    return { ...f, partidos: n, horaFin: hhmm(h(f.horaInicio) + n * hpp + (n > 0 ? margen : 0)) }
  })
  const antes = costoDelCalendario(filas).horas
  const despues = costoDelCalendario(nuevas.filter(f => f.partidos > 0)).horas
  const sinLugar = etapasReales
    .filter(e => (quedan[e.etapa] || 0) > 0)
    .map(e => ({ nombre: e.nombre, partidos: quedan[e.etapa] }))
  return { filas: nuevas, horasSueltas: antes - despues, sinLugar }
}

/**
 * Cuántas horas de cancha ocupa un partido, para proponer al crear el torneo.
 * El fútbol de cancha grande (8 o más por equipo) dura 90 minutos: 2 horas.
 * El fútbol 5, el básquet (4 cuartos de 10), el vóley, el wally, el pádel y
 * el tenis entran en una. El organizador lo puede cambiar.
 */
export const horasSugeridasPorPartido = (deporte, titulares) =>
  String(deporte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'Futbol' && Number(titulares) >= 8 ? 2 : 1

/** Horas de una fila que no usan sus partidos: el margen para descansos o atrasos. */
export const margenDeFila = (f, horasPorPartido = 1) =>
  Math.max(0, h(f.horaFin === '00:00' ? '24:00' : f.horaFin) - h(f.horaInicio) - f.partidos * Math.max(1, Number(horasPorPartido) || 1))
