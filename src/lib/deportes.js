// ─────────────────────────────────────────────────────────────────────────────
// COMO SE JUEGA CADA DEPORTE
//
// Cuantos entran a la cancha, que formatos tienen sentido, si se cuentan goles
// o puntos, si hay tarjetas, y las reglas con las que casi siempre se arranca.
//
// Vive aca y no dentro de una pantalla porque lo necesitan los dos formularios
// de creacion: el del cliente que arma su torneo en un complejo, y el del
// complejo que arma el suyo. Antes solo lo tenia el del cliente, y por eso el
// complejo elegia el deporte de una lista fija de cinco —incluso deportes que
// no ofrece— y no se le precargaba nada.
// ─────────────────────────────────────────────────────────────────────────────

export const DEPORTE_CONFIG = {
  'Fútbol': {
    // Se cuentan goles o puntos y gana el que tiene mas al final
    porSets: false,
    emoji: '⚽',
    jugadoresTitulares: 11,
    suplentes: 3,
    tieneMinutos: true,
    tieneAmarillas: true,
    tieneRojas: true,
    tieneGoles: true,
    tienePuntos: false,
    formatoTiempo: 'tiempos',
    duracionDefault: 45,
    formatos: ['Liga (todos contra todos)', 'Eliminación directa', 'Grupos + Eliminación'],
    reglasBase: [
      'Partidos de 90 minutos (2 tiempos de 45 min)',
      'Empate en eliminatoria: penales directo o tiempo extra (2 tiempos de 15 min), según se decida',
      'Tarjeta roja = suspensión del siguiente partido',
      'Todos los jugadores deben ser mayores de 16 años',
    ],
  },
  'Básquetbol': {
    // Se cuentan goles o puntos y gana el que tiene mas al final
    porSets: false,
    emoji: '🏀',
    jugadoresTitulares: 5,
    suplentes: 3,
    tieneMinutos: false,
    tieneAmarillas: false,
    tieneRojas: false,
    tieneGoles: false,
    tienePuntos: true,
    formatoTiempo: 'cuartos',
    duracionDefault: 10,
    formatos: ['Liga (todos contra todos)', 'Eliminación directa'],
    reglasBase: [
      'Partidos de 4 cuartos de 10 minutos',
      'En caso de empate: prórroga de 5 minutos, las que hagan falta (no hay penales)',
      'Mínimo 5 jugadores por equipo en cancha',
    ],
  },
  'Voleibol': {
    // Sugerencias: cambian segun quien organice, por eso se eligen
    // al crear el torneo y no quedan fijas aca.
    porSets: true,
    puntosPorSet: 25,
    setsParaGanar: 3,
    emoji: '🏐',
    jugadoresTitulares: 6,
    suplentes: 2,
    tieneMinutos: false,
    tieneAmarillas: false,   // la amarilla del vóley no suspende: sin tarjetas
    tieneRojas: false,
    tieneGoles: false,
    tienePuntos: true,
    formatoTiempo: 'sets',
    duracionDefault: 25,
    formatos: ['Liga (todos contra todos)', 'Eliminación directa', 'Grupos + Eliminación'],
    reglasBase: [
      'Sets a 25 puntos con ventaja de 2',
      'Set decisivo a 15 puntos',
      'Mínimo 3 mujeres en cancha (mixto)',
    ],
  },
  'Wally': {
    // Sugerencias: cambian segun quien organice, por eso se eligen
    // al crear el torneo y no quedan fijas aca.
    porSets: true,
    puntosPorSet: 15,
    setsParaGanar: 2,
    emoji: '🎾',
    // Sugerencia, no regla: el wally se juega de a dos, de a cuatro y de a mas
    // segun el lugar. Quien organiza lo cambia al crear el torneo.
    jugadoresTitulares: 4,
    suplentes: 2,
    tieneMinutos: false,
    tieneAmarillas: false,
    tieneRojas: false,
    tieneGoles: false,
    tienePuntos: true,
    formatoTiempo: 'sets',
    duracionDefault: 21,
    formatos: ['Liga (todos contra todos)', 'Eliminación directa'],
    reglasBase: [
      // Antes decía «Modalidad dobles» con equipos de 4 en cancha
      'Equipos de 4 jugadores en cancha',
      'Partidos al mejor de 3 sets',
      'Set ganado a 15 puntos con ventaja de 2',
    ],
  },
  'Pádel': {
    // Sugerencias: cambian segun quien organice, por eso se eligen
    // al crear el torneo y no quedan fijas aca.
    porSets: true,
    puntosPorSet: 6,
    setsParaGanar: 2,
    emoji: '🏓',
    jugadoresTitulares: 2,
    suplentes: 0,
    tieneMinutos: false,
    tieneAmarillas: false,
    tieneRojas: false,
    tieneGoles: false,
    tienePuntos: true,
    formatoTiempo: 'sets',
    duracionDefault: 6,
    formatos: ['Liga (todos contra todos)', 'Eliminación directa'],
    reglasBase: [
      'Modalidad dobles: parejas de 2 jugadores',
      'Partidos al mejor de 3 sets con tie-break',
      'Reglas oficiales de la FIP',
    ],
  },
  'Tenis': {
    // Sugerencias: cambian segun quien organice, por eso se eligen
    // al crear el torneo y no quedan fijas aca.
    porSets: true,
    puntosPorSet: 6,
    setsParaGanar: 2,
    emoji: '🎾',
    jugadoresTitulares: 2,
    suplentes: 0,
    tieneMinutos: false,
    tieneAmarillas: false,
    tieneRojas: false,
    tieneGoles: false,
    tienePuntos: true,
    formatoTiempo: 'sets',
    duracionDefault: 6,
    formatos: ['Eliminación directa'],
    reglasBase: [
      'Partidos al mejor de 3 sets con tie-break',
      'Reglas oficiales de la ITF',
    ],
  },
}

/**
 * Cuántos juegan en la cancha elegida y cuántos suplentes se proponen.
 *
 * El fútbol se juega de 5, 6, 7, 8 u 11 según la cancha: con solo el deporte
 * el formulario proponía 11 por equipo también en una «Cancha de Fútbol 5».
 * Se toma el número del nombre de la cancha («Fútbol 5», «Fútbol 7») o, si no
 * lo dice, la mitad de su capacidad. En los demás deportes manda el deporte.
 */
/**
 * Las reglas propuestas, según la cancha: el fútbol de cancha chica (menos de
 * 8 por equipo) no dura 90 minutos, que es el de cancha grande y no entra en
 * la hora de cancha de cada partido.
 */
const NOVENTA = 'Partidos de 90 minutos (2 tiempos de 45 min)'
const CINCUENTA = 'Partidos de 50 minutos (2 tiempos de 25 min)'
export function reglasParaLaCancha(reglas = [], deporte, titulares) {
  if (deporte !== 'Fútbol') return reglas
  const chica = Number(titulares) < 8
  return reglas.map(r => (chica && r === NOVENTA ? CINCUENTA : !chica && r === CINCUENTA ? NOVENTA : r))
}

export function jugadoresDeLaCancha(deporte, cancha) {
  const c = DEPORTE_CONFIG[deporte]
  const base = { titulares: c?.jugadoresTitulares ?? 5, suplentes: c?.suplentes ?? 0 }
  if (deporte !== 'Fútbol' || !cancha) return base
  const n = Number((String(cancha.nombre || '').match(/f[uú]tbol\s*(\d{1,2})\b/i) || [])[1])
  const porNombre = [5, 6, 7, 8, 9, 11].includes(n) ? n : null
  const porCapacidad = Number(cancha.capacidad) >= 2 ? Math.floor(Number(cancha.capacidad) / 2) : null
  const titulares = porNombre || (porCapacidad && porCapacidad < 11 ? porCapacidad : null)
  return titulares ? { titulares, suplentes: 3 } : base
}
