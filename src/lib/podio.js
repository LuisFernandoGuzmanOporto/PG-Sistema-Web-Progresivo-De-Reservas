// ─────────────────────────────────────────────────────────────────────────────
// El podio de un torneo terminado: campeón, subcampeón y tercero, y el camino
// del campeón en la eliminatoria.
//
// Pedido de Fernando (13/12/2026): el campeón solo se veía dentro de
// «Resultados». Ahora la ficha del torneo, las listas y «Mis participaciones»
// dicen quién ganó, para los torneos del complejo y los de clientes.
//   · Liga: los tres primeros de la tabla final.
//   · Eliminación (directa o después de grupos): el que gana la final, el que
//     la pierde, y el ganador del partido por el tercer puesto (o los dos que
//     perdieron las semifinales, si no se jugó).
// ─────────────────────────────────────────────────────────────────────────────

import { FORMATOS, calcularTabla, ganadorDeLlave, perdedorDeLlave, setsGanados } from './torneo.js'
import { equiposPorGrupo } from './datos.js'

/** «Semifinales 2» → «Semifinal»; «Cuartos de final 3» → «Cuartos de final». */
const etapa = (llave = '') => {
  const base = String(llave).replace(/ \d+$/, '')
  return base === 'Semifinales' ? 'Semifinal' : base === 'Octavos de final' ? 'Octavos de final' : base
}

/** El marcador de un partido escrito desde el lado de un equipo: «2-1», «1-1 (4-3 pen.)», «2-1 en sets». */
export function marcadorDesde(p, equipo) {
  const soy1 = p.equipo1 === equipo
  const sets = setsGanados(p)
  if (sets) {
    const [a, b] = soy1 ? sets : [sets[1], sets[0]]
    return a + '-' + b + ' en sets'
  }
  const [g, r] = soy1 ? [p.g1, p.g2] : [p.g2, p.g1]
  const pen = p.pen1 != null && p.pen2 != null
    ? ' (' + (soy1 ? p.pen1 + '-' + p.pen2 : p.pen2 + '-' + p.pen1) + ' pen.)' : ''
  return (g ?? 0) + '-' + (r ?? 0) + pen
}

/**
 * El podio de un torneo finalizado, o null si todavía no terminó o no hay
 * con qué decirlo.
 * @returns {{ campeon, subcampeon, terceros: string[], tabla?, camino: {etapa, rival, marcador}[] }}
 */
export function podioDelTorneo(t) {
  if (!t || t.estado !== 'finalizado') return null
  const partidos = (t.partidos || []).filter(p => p.estado === 'finalizado')

  if (t.formato === FORMATOS.LIGA) {
    const equipos = Object.values(equiposPorGrupo(t) || {}).flat()
    if (!equipos.length) return null
    const tabla = calcularTabla(equipos, partidos.filter(p => p.fase === 'grupos' || !p.llave), t.deporte)
    if (!tabla.length || !tabla[0].pj) return null
    return {
      campeon: tabla[0]?.nombre || null,
      subcampeon: tabla[1]?.nombre || null,
      terceros: tabla[2] ? [tabla[2].nombre] : [],
      // Para decir cómo quedó cada uno: «9 pts · 3 ganados»
      tabla: tabla.slice(0, 3).map(f => ({ nombre: f.nombre, pts: f.pts, pg: f.pg, pe: f.pe, pp: f.pp })),
      camino: [],
    }
  }

  const final = partidos.find(p => p.llave === 'Final')
  const campeon = final ? ganadorDeLlave(final) : null
  if (!campeon) return null
  const subcampeon = perdedorDeLlave(final)

  const porElTercero = partidos.find(p => p.llave === 'Tercer puesto')
  const terceros = porElTercero
    ? [ganadorDeLlave(porElTercero)].filter(Boolean)
    : partidos.filter(p => /^Semifinales/.test(p.llave || '')).map(perdedorDeLlave).filter(Boolean)

  // Cómo llegó: sus partidos de la eliminatoria, en el orden en que se jugaron
  const camino = partidos
    .filter(p => p.llave && p.llave !== 'Tercer puesto' && (p.equipo1 === campeon || p.equipo2 === campeon))
    .sort((a, b) => ((a.fecha || '') + (a.hora || '') + (a.creado || '')).localeCompare((b.fecha || '') + (b.hora || '') + (b.creado || '')))
    .map(p => ({
      etapa: etapa(p.llave),
      rival: p.equipo1 === campeon ? p.equipo2 : p.equipo1,
      marcador: marcadorDesde(p, campeon),
    }))

  return { campeon, subcampeon, terceros, camino }
}

/** Solo el nombre del campeón, o null. */
export const campeonDe = (t) => podioDelTorneo(t)?.campeon || null
