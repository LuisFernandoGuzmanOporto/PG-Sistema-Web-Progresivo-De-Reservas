// ─────────────────────────────────────────────────────────────────────────────
// La hora de un partido espontáneo (migraciones/040).
//
// La base guarda la fecha y hora real del partido. Lo que se muestra se
// calcula con el reloj de ese momento: «Ahora», «En 20 min», «Hoy 19:00»,
// «Mañana 08:00» o «Sáb 4 oct, 18:30». Antes se guardaba el texto que eligió
// quien lo creó («Ahora mismo») y días después el partido seguía diciendo
// «Ahora». Una hora después de empezar, el partido ya se jugó y deja de
// aparecer en las listas.
// ─────────────────────────────────────────────────────────────────────────────

import { fechaDeBolivia, horaDeBolivia } from './fecha.js'
import { horarioDeJuego, DIA_INDICE } from './jornadas.js'

const MINUTO = 60 * 1000
const UNA_HORA = 60 * MINUTO

const DIAS  = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const hhmm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
const mismoDia = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** Si empezó hace más de una hora (o no tiene hora): para la aplicación ya se jugó. */
export function yaSeJugo(fechaHora, ahora = new Date()) {
  if (!fechaHora) return true
  return new Date(fechaHora).getTime() < ahora.getTime() - UNA_HORA
}

/** Cuándo se juega, dicho como lo diría una persona. */
export function horaDelPartido(fechaHora, ahora = new Date()) {
  if (!fechaHora) return ''
  const f = new Date(fechaHora)
  const minutos = Math.round((f.getTime() - ahora.getTime()) / MINUTO)
  if (minutos <= 5) return 'Ahora'
  if (minutos < 60) return `En ${minutos} min`
  if (mismoDia(f, ahora)) return 'Hoy ' + hhmm(f)
  const manana = new Date(ahora)
  manana.setDate(ahora.getDate() + 1)
  if (mismoDia(f, manana)) return 'Mañana ' + hhmm(f)
  return `${DIAS[f.getDay()]} ${f.getDate()} ${MESES[f.getMonth()]}, ${hhmm(f)}`
}

/**
 * La fecha y hora que eligió quien organiza el partido, en el formato que
 * guarda la base. «Ahora mismo» devuelve null: la pone la base con su reloj.
 * Si falta la fecha de «Otro día», devuelve undefined.
 */
export function fechaHoraElegida(opcion, { fecha, hora } = {}, ahora = new Date()) {
  if (opcion === 'Ahora mismo') return null
  if (opcion === 'En 30 min') return new Date(ahora.getTime() + 30 * MINUTO).toISOString()
  if (opcion === 'En 1 hora') return new Date(ahora.getTime() + UNA_HORA).toISOString()

  let dia
  if (opcion === 'Mañana') {
    dia = new Date(ahora)
    dia.setDate(ahora.getDate() + 1)
  } else {
    if (!fecha) return undefined
    const [a, m, d] = fecha.split('-').map(Number)
    dia = new Date(a, m - 1, d)
  }
  const [h, min] = String(hora || '00:00').split(':').map(Number)
  dia.setHours(h || 0, min || 0, 0, 0)
  return dia.toISOString()
}

/**
 * Las horas que se ofrecen para un partido de «Mañana» u «Otro día»: las del
 * horario que registró el complejo (o el de la cancha, si es más corto). Van de
 * hora en hora, como las reservas, y la última termina al cierre: si cierra a
 * las 22:00, se puede empezar hasta las 21:00. Si el partido es hoy, las que
 * ya pasaron no se ofrecen. Sin horario cargado se ofrece todo el día.
 */
export function horasParaJugar({ empresa, cancha, fecha = '', ahora = new Date() }) {
  const horario = horarioDeJuego(empresa, cancha)
  const desde = horario?.desde || '00:00'
  const hasta = !horario || horario.hasta === '00:00' ? '24:00' : horario.hasta
  const yaPaso = fecha && fecha === fechaDeBolivia(ahora) ? horaDeBolivia(ahora) : null
  const horas = []
  for (let h = 0; h < 24; h++) {
    const inicio = String(h).padStart(2, '0') + ':00'
    const fin = String(h + 1).padStart(2, '0') + ':00'
    if (inicio >= desde && fin <= hasta && (!yaPaso || inicio > yaPaso)) horas.push(inicio)
  }
  return horas
}

/**
 * Qué impide armar un partido en esa cancha a esa hora, o null si se puede.
 *
 * Antes no se revisaba nada: se podía publicar un partido a las 3 de la
 * mañana con el complejo cerrado, o a una hora que otra persona ya tenía
 * reservada. Si la reserva es de quien arma el partido, vale: lo normal es
 * reservar la cancha y después buscar jugadores.
 *
 * reservas: las que ocupan la cancha (ya filtradas con ocupaLaCancha).
 */
export function problemaConLaHora({ fechaHora, empresa, cancha, reservas = [], entrenamientos = [], yo = null, ahora = new Date() }) {
  if (!cancha) return null
  const instante = fechaHora ? new Date(fechaHora) : ahora
  const fecha = fechaDeBolivia(instante)
  const hora = horaDeBolivia(instante)

  const horario = horarioDeJuego(empresa, cancha)
  if (horario) {
    const hasta = horario.hasta === '00:00' ? '24:00' : horario.hasta
    if (hora < horario.desde || hora >= hasta) {
      return `${horario.texto} Elige una hora dentro de ese horario.`
    }
  }

  const [a, m, d] = fecha.split('-').map(Number)
  const dia = new Date(a, m - 1, d).getDay()
  const ent = entrenamientos.find(e =>
    String(e.cancha_id) === String(cancha.id) &&
    (e.dias || []).some(x => DIA_INDICE[x] === dia) &&
    e.horaInicio <= hora && hora < e.horaFin)
  if (ent) return `A esa hora la cancha tiene el entrenamiento «${ent.nombre}». Elige otra hora u otra cancha.`

  const r = reservas.find(x =>
    x.cancha === cancha.nombre && x.fechaISO === fecha &&
    x.horaInicio <= hora && hora < (x.horaFin || x.horaInicio))
  if (r && !(yo && String(r.cliente_id) === String(yo))) {
    return r.torneo_id
      ? `A esa hora la cancha está tomada por el torneo «${r.torneo || 'Torneo'}». Elige otra hora u otra cancha.`
      : 'A esa hora la cancha ya está reservada por otra persona. Elige otra hora u otra cancha.'
  }
  return null
}
