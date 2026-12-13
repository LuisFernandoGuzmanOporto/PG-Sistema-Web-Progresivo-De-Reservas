import { useState, useMemo, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useActualizarSolo } from '../../lib/useActualizarSolo'
import Layout from '../../components/layout/Layout'
import NoEncontrado from '../../components/NoEncontrado'
import Confirmar from '../../components/Confirmar'
import { sinJugar, etiquetaJugador, calcularTabla, marcarClasificados, generarCuadro,
         gruposFinalizados, estadoTanda, PENALES_SERIE, suspensionesPara,
         amarillasAcumuladas, AMARILLAS_PARA_SUSPENDER,
         partidoTercerPuesto, campeonDelTorneo, resultadosDeLlave, marcadorPorSets, setsGanados,
         FORMATOS, generarCuadroDirecto, puntajePorDeporte,
         tiempoExtraDelDeporte, etiquetaTiempoExtra, minutoDelPartido, relojCorriendo,
         instanteBolivia, etiquetaMinuto, tramoDelBasquet, nombreTramo, inicioDelTramoSiguiente,
         MINUTOS_CUARTO, MINUTOS_PRORROGA, CUARTOS, nombreCanasta, FALTAS_PARA_SALIR, tramoCumplido } from '../../lib/torneo'
import { horarioDeLlave } from '../../lib/calendario'
import { guardarPartidoTorneo, guardarEventoPartido, borrarEventoPartido,
         asegurarPartidoDeLlave, sumarAlMarcador,
         cerrarTorneo, registrarEnBitacora, avisarFinDeTorneo } from '../../lib/guardar'
import { TORNEOS, torneoPorId, equiposPorGrupo, plantillasDe,
         USUARIO_ACTUAL, SESION, EMPLEADO_ACTUAL, puede, mismo } from '../../lib/datos'

// Insignia con el dorsal del jugador
const Dorsal = ({ n, color = '#8B0000' }) => (
  <span style={{
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    minWidth: 30, height: 30, borderRadius: 8, flexShrink: 0,
    background: color, color: '#fff', fontWeight: 800, fontSize: '0.85rem',
    fontVariantNumeric: 'tabular-nums',
  }}>{n}</span>
)

const DEPORTE_CONFIG = {
  'Futbol':     { metricaLabel: 'Goles',  metricaIcon: 'GOL', tieneMinuto: true,  tieneAmarillas: true,  tieneRojas: true  },
  // Por tiempo, en cuartos de 10 (FIBA), y canastas de 1, 2 o 3 puntos
  // Sin tarjetas: en básquet hay faltas personales (con 5 sale del partido)
  'Basquetbol': { metricaLabel: 'Puntos', metricaIcon: 'PTS', tieneMinuto: true, porCuartos: true, valores: [1, 2, 3], tieneFaltas: true, tieneAmarillas: false, tieneRojas: false },
  // Cada «+» es un punto: los sets se cuentan solos a partir de los puntos
  // (antes decía «Sets» y en la mesa parecía que se cargaba el set entero).
  // Sin tarjetas: en vóley la amarilla es solo una advertencia dentro del
  // partido (FIVB) y no se acumula para suspender, como sí en fútbol.
  'Voleibol':   { metricaLabel: 'Puntos', metricaIcon: 'PTS', tieneMinuto: false, tieneAmarillas: false, tieneRojas: false },
  'Wally':      { metricaLabel: 'Puntos', metricaIcon: 'PTS', tieneMinuto: false, tieneAmarillas: false, tieneRojas: false },
  'Tenis':      { metricaLabel: 'Juegos', metricaIcon: 'JUE', tieneMinuto: false, tieneAmarillas: false, tieneRojas: false },
  'Padel':      { metricaLabel: 'Juegos', metricaIcon: 'JUE', tieneMinuto: false, tieneAmarillas: false, tieneRojas: false },
}
// Alias con tilde: el nombre del deporte se muestra acentuado en toda la app
DEPORTE_CONFIG['Fútbol']     = DEPORTE_CONFIG['Futbol']
DEPORTE_CONFIG['Básquetbol'] = DEPORTE_CONFIG['Basquetbol']
DEPORTE_CONFIG['Pádel']      = DEPORTE_CONFIG['Padel']

const ESTADO_LABELS = {
  en_vivo:    { label: 'EN VIVO',    color: '#ef4444' },
  finalizado: { label: 'Finalizado', color: '#22c55e' },
  programado: { label: 'Programado', color: '#666'    },
  // Al cerrar el torneo con partidos abiertos (migraciones/065)
  suspendido: { label: 'Sin terminar', color: '#f59e0b' },
  no_jugado:  { label: 'No se jugó',   color: '#666'    },
}

export default function TorneoMesa() {
  const { id } = useParams()
  const navigate = useNavigate()

  // Torneo, equipos y partidos salen de la fuente unica (src/lib/datos.js)
  // Antes decia  torneoPorId(id) || TORNEOS[0].  En la mesa tecnica eso era
  // grave: con un enlace viejo se le cargaban los goles al torneo equivocado.
  const TORNEO = torneoPorId(id)
  const EQUIPOS_POR_GRUPO = equiposPorGrupo(TORNEO) || {}
  const EQUIPOS_MOCK = plantillasDe(TORNEO)
  // Todo lo de aca arriba lee el torneo con ?. porque los hooks corren igual
  // aunque no exista: React exige que se llamen siempre y en el mismo orden.
  // El aviso de «ya no está» va despues del ultimo hook.
  const ID_POR_NOMBRE = Object.fromEntries((TORNEO?.equipos || []).map(e => [e.nombre, e.id]))

  // Los de grupos y los de la llave viven en la misma tabla, pero la pantalla
  // los trata distinto: los de grupos salen del calendario, los de la llave se
  // calculan desde las tablas de posiciones. Se separan al cargar.
  const [partidos, setPartidos] = useState(
    () => (TORNEO?.partidos || []).filter(p => p.fase === 'grupos'))

  // Lo que la mesa ya cargo en la llave, recuperado de la base. Sin esto, al
  // recargar la pagina el cuadro volvia a aparecer en blanco.
  const [resultadosLlaves, setResultadosLlaves] =
    useState(() => resultadosDeLlave(TORNEO?.partidos))

  // De que fila de la base es cada llave. Se llena al cargar y cada vez que se
  // crea una nueva, y es lo que permite guardar lo que pasa en el partido.
  const [idsDeLlave, setIdsDeLlave] = useState(() => {
    const out = {}
    for (const p of TORNEO?.partidos || []) {
      if (p.fase !== 'grupos' && p.llave) out[p.llave] = p.id
    }
    return out
  })
  const [partidoSeleccionado, setPartidoSeleccionado] = useState(null)

  // En el teléfono el panel del partido queda debajo de toda la lista: al
  // elegir uno, la página baja hasta él. Antes no bajaba y parecía que el
  // toque no había hecho nada.
  const panelRef = useRef(null)
  useEffect(() => {
    if (partidoSeleccionado === null) return
    if (window.matchMedia('(max-width: 900px)').matches)
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [partidoSeleccionado])
  const [confirmFinalizar, setConfirmFinalizar] = useState(false)
  // Empate en la llave de fútbol: el organizador eligió penales directo
  const [eligioPenales, setEligioPenales] = useState(false)
  // La hora de ahora, para la cuenta regresiva del descanso antes del tiempo extra
  const [ahora, setAhora] = useState(() => Date.now())
  // Cuántos minutos de descanso antes del tiempo extra: lo decide cada
  // organizador (null = lo de siempre para ese deporte)
  const [minutosDescanso, setMinutosDescanso] = useState(null)
  const [ultimaAccion, setUltimaAccion] = useState(null)
  const [modalJugador, setModalJugador] = useState(null)
  const [tanda, setTanda] = useState([])

  const config = DEPORTE_CONFIG[TORNEO?.deporte] || DEPORTE_CONFIG['Futbol']
  // En una liga todos juegan contra todos y gana el primero de la tabla: no hay
  // semifinales ni final. Antes la mesa no miraba el formato y, al jugarse el
  // último partido de la liga, armaba una eliminatoria que no existe.
  const esLiga = TORNEO?.formato === FORMATOS.LIGA
  const reglaSets = TORNEO?.puntosPorSet && TORNEO?.setsParaGanar
    ? { puntosPorSet: TORNEO.puntosPorSet, setsParaGanar: TORNEO.setsParaGanar, deporte: TORNEO.deporte } : null
  // «sáb 20 feb 10:00»: la fecha viene como AAAA-MM-DD, sin hora ni zona
  const cuandoSeJuega = (p) => {
    if (!p?.fecha) return ''
    const dia = new Date(p.fecha + 'T12:00:00')
      .toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
    return dia + (p.hora && p.hora !== 'Por definir' ? ' ' + p.hora : '')
  }
  // Eliminación directa: el cuadro sale del sorteo, no de tablas de grupos
  const esDirecta = TORNEO?.formato === FORMATOS.ELIMINACION
  const aprobados = (TORNEO?.equipos || []).filter(e => e.estado === 'aprobado')
  const [torneoCerrado, setTorneoCerrado] = useState(TORNEO?.estado === 'finalizado')

  // Lo que carga otra persona (el empleado desde su teléfono) se ve aquí sin
  // recargar: antes el administrador seguía viendo «En vivo» un partido que
  // ya había terminado (revisión de Fernando, 13/12/2026). El partido que esta
  // mesa tiene abierto no se pisa, salvo que el otro ya lo haya terminado.
  useActualizarSolo(() => {
    const fresco = torneoPorId(id)
    if (!fresco) return
    const abierto = partidoSeleccionado
    const tomar = (local, remoto, esAbierto) => {
      if (!local) return remoto
      if (!esAbierto || (remoto.estado === 'finalizado' && local.estado !== 'finalizado')) return { ...local, ...remoto }
      return local
    }
    setPartidos(prev => {
      const porId = new Map((fresco.partidos || []).filter(p => p.fase === 'grupos').map(p => [p.id, p]))
      return prev.map(p => porId.has(p.id) ? tomar(p, porId.get(p.id), p.id === abierto) : p)
    })
    setResultadosLlaves(prev => {
      const out = { ...prev }
      for (const [k, r] of Object.entries(resultadosDeLlave(fresco.partidos))) out[k] = tomar(prev[k], r, abierto === 'llave:' + k)
      return out
    })
    setIdsDeLlave(prev => {
      const out = { ...prev }
      for (const p of fresco.partidos || []) if (p.fase !== 'grupos' && p.llave && !out[p.llave]) out[p.llave] = p.id
      return out
    })
    if (fresco.estado === 'finalizado') setTorneoCerrado(true)
  }, { alEntrar: true })
  const [confirmCerrar, setConfirmCerrar] = useState(false)
  const [cerrando, setCerrando] = useState(false)

  // ── Tablas de grupo y cuadro de eliminatoria, calculados desde los partidos ──
  const tablas = useMemo(() => {
    const out = {}
    Object.entries(EQUIPOS_POR_GRUPO).forEach(([g, equipos]) => {
      const ps = partidos.filter(p => p.fase === 'grupos' && p.grupo === g)
      out[g] = marcarClasificados(calcularTabla(equipos, ps, TORNEO?.deporte), 2)
    })
    return out
  }, [partidos])

  const gruposListos = useMemo(() => gruposFinalizados(partidos), [partidos])

  // Cada llave lleva la regla de sets del torneo: así quien avanza es quien
  // ganó los sets, también en las llaves que se crearon en esta pantalla.
  const resultadosConSets = useMemo(() => {
    if (!TORNEO?.puntosPorSet || !TORNEO?.setsParaGanar) return resultadosLlaves
    const sets = { puntosPorSet: TORNEO.puntosPorSet, setsParaGanar: TORNEO.setsParaGanar, deporte: TORNEO.deporte }
    return Object.fromEntries(Object.entries(resultadosLlaves).map(([k, v]) => [k, { ...v, sets }]))
  }, [resultadosLlaves])

  const cuadro = useMemo(
    () => esDirecta ? generarCuadroDirecto(aprobados, TORNEO?.partidos, resultadosConSets)
      : gruposListos && !esLiga ? generarCuadro(tablas, 2, resultadosConSets) : [],
    [esDirecta, gruposListos, esLiga, tablas, resultadosConSets])

  // El partido por el tercer puesto lo juegan los perdedores de las semifinales
  const tercerPuesto = useMemo(() => {
    // El organizador puede no jugarlo (migraciones/068)
    if (TORNEO?.tercerPuesto === false) return null
    const semis = cuadro.find(r => r.length === 2)
    return semis ? partidoTercerPuesto(semis, resultadosConSets) : null
  }, [cuadro, resultadosConSets])

  // Las llaves ya definidas se convierten en partidos jugables por la mesa
  const partidosLlave = useMemo(() => [...cuadro.flat(), ...(tercerPuesto ? [tercerPuesto] : [])]
    .filter(l => l.definido).map(l => ({ l,
      // La final y el tercer puesto todavía no están en la base (nacen al
      // iniciarlos): su día y hora salen del calendario del torneo, como en
      // «En vivo». Antes la lista los mostraba sin fecha.
      turno: l.fecha ? null : horarioDeLlave(TORNEO?.calendarioRondas, l.llave, TORNEO?.horasPorPartido) }))
    .map(({ l, turno }) => ({
    id: 'llave:' + l.llave,
    // El tercer puesto tiene su propia fase en la base: no es una llave mas
    // del cuadro, se juega entre los dos que perdieron las semifinales.
    fase: l.llave === 'Tercer puesto' ? 'tercer_puesto' : 'eliminatoria',
    llave: l.llave, ronda: l.ronda,
    equipo1: l.equipo1, equipo2: l.equipo2,
    equipo1_id: ID_POR_NOMBRE[l.equipo1], equipo2_id: ID_POR_NOMBRE[l.equipo2],
    g1: l.g1 || 0, g2: l.g2 || 0,
    am1: l.am1 || 0, am2: l.am2 || 0, rj1: l.rj1 || 0, rj2: l.rj2 || 0,
    estado: l.estado || 'programado',
    hora: l.hora || turno?.hora || 'Por definir', cancha: l.cancha || (turno && TORNEO?.cancha) || 'Por definir',
    fecha: l.fecha || turno?.fecha || null,
    minuto: l.minuto ?? null, eventos: l.eventos || [],
    tiempoExtra: l.tiempoExtra || 0, descansoHasta: l.descansoHasta || null, relojDesde: l.relojDesde || null,
    pen1: l.pen1, pen2: l.pen2, tanda: l.tanda,
    // Cuando nacio la fila en la base, si ya se jugo. Ordena la llave respecto
    // de los grupos al contar amarillas y rojas para las suspensiones.
    creado: l.creado,
  })), [cuadro, tercerPuesto])

  // La lista de la izquierda, agrupada y en orden de fecha. La base los
  // devuelve como quiere, y con ocho grupos y 48 partidos encontrar el que
  // toca era imposible: salian los grupos mezclados entre si.
  const partidosOrdenados = useMemo(() => [...partidos].sort((a, b) =>
    String(a.grupo || '').localeCompare(String(b.grupo || '')) ||
    String(a.creado || '').localeCompare(String(b.creado || ''))
  ), [partidos])

  const todosLosPartidos = [...partidos, ...partidosLlave]
  const partido = partidoSeleccionado !== null
    ? todosLosPartidos.find(p => p.id === partidoSeleccionado) : null

  // En wally, vóley y pádel el partido lo gana quien llega a los sets que hacen
  // falta. Antes se podía finalizar a mitad del partido (quedó uno cerrado con
  // los sets 1-1) y la tabla le daba la victoria a quien tenía más puntos.
  const setsDelPartido = partido
    ? marcadorPorSets(partido.eventos, partido.equipo1_id,
        { puntosPorSet: TORNEO?.puntosPorSet, setsParaGanar: TORNEO?.setsParaGanar, deporte: TORNEO?.deporte })
    : null
  const faltanSets = Boolean(setsDelPartido && !setsDelPartido.ganador)

  // Fuera de los grupos no puede haber empate: se registra la tanda tiro por
  // tiro. Vale para las llaves y tambien para el tercer puesto, que tiene fase
  // propia y hasta ahora quedaba afuera de esta cuenta. Por sets no hay
  // penales: el partido ya lo define quien gana los sets.
  // En básquetbol no hay empate ni penales: igualado, se juega tiempo extra.
  // Antes se podía finalizar un 60-60 en la liga (ninguno sumaba puntos) y en
  // la llave pedía una tanda de penales.
  const sinEmpate = !puntajePorDeporte(TORNEO?.deporte).admiteEmpate
  const empateSinDefinir = Boolean(partido && !setsDelPartido && sinEmpate && partido.g1 === partido.g2)
  // En 0-0 todavía no se jugó nada: ofrecer la prórroga recién empezado
  // confundía (se veía «Ir a prórroga» apenas se iniciaba un partido de básquet)
  const yaSeJuega = Boolean(partido && (Number(partido.g1) || 0) + (Number(partido.g2) || 0) > 0)
  const requierePenales = Boolean(
    partido && !setsDelPartido && !sinEmpate && partido.fase !== 'grupos' && partido.g1 === partido.g2)
  const tandaEstado = estadoTanda(tanda)
  const penalesInvalidos = requierePenales && !tandaEstado.finalizada

  // ── Tiempo extra ──
  // Fútbol en la llave: al terminar empatados se elige penales directo o
  // tiempo extra (si ya jugaron tiempo extra, van a penales). Básquet: un
  // empate siempre va a prórroga. Antes del tiempo extra, descanso para hidratarse.
  const tiempoExtra = tiempoExtraDelDeporte(TORNEO?.deporte)
  const cartelExtra = partido ? etiquetaTiempoExtra(partido, TORNEO?.deporte, ahora) : null
  const enDescanso = Boolean(cartelExtra?.enDescanso)
  const puedeElegirExtra = Boolean(requierePenales && tiempoExtra?.conPenales && !(partido?.tiempoExtra > 0))
  const eligiendo = puedeElegirExtra && !eligioPenales

  const descansoElegido = minutosDescanso ?? tiempoExtra?.descanso ?? 0
  // El minuto que va el partido: corre solo desde que empieza (fútbol)
  const minutoActual = partido ? minutoDelPartido(partido, ahora, TORNEO?.deporte) : 0
  const corriendo = partido ? relojCorriendo(partido, ahora) : false
  // Básquet: el reloj llegó al final del cuarto y espera a la mesa
  const cumplido = partido ? tramoCumplido(partido, TORNEO?.deporte, ahora) : false

  // La cuenta regresiva del descanso y el reloj avanzan solos, segundo a segundo
  useEffect(() => {
    if (partido?.estado !== 'en_vivo' || (!partido.descansoHasta && !partido.relojDesde)) return
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [partido?.descansoHasta, partido?.relojDesde, partido?.estado])

  const patear = (anoto) => {
    if (tandaEstado.finalizada) return
    setTanda(prev => [...prev, { equipo: tandaEstado.turno, anoto }])
  }
  const deshacerTiro = () => setTanda(prev => prev.slice(0, -1))

  // Actualiza un partido, sea de grupos o una llave de la eliminatoria.
  //
  // Los dos casos aplican el cambio sobre el estado ANTERIOR, nunca sobre la
  // copia que tenia el render. Registrar un gol hace dos cambios seguidos —el
  // evento primero, el marcador cuando contesta la base— y en la llave el
  // segundo se armaba con la copia vieja: borraba el evento que acababa de
  // cargar el primero. En la mesa se veia como que el gol entraba y
  // enseguida desaparecia.
  const actualizarPartido = (id, transformar) => {
    if (typeof id === 'string' && id.startsWith('llave:')) {
      const nombreLlave = id.slice(6)
      const enPantalla = todosLosPartidos.find(p => p.id === id)
      if (!enPantalla) return

      setResultadosLlaves(prev => {
        // Lo ya guardado pisa a la copia del render: ahi esta lo ultimo
        const base = { ...enPantalla, ...(prev[nombreLlave] || {}) }
        const nuevo = transformar(base)
        return {
          ...prev,
          [nombreLlave]: {
            g1: nuevo.g1, g2: nuevo.g2, am1: nuevo.am1, am2: nuevo.am2,
            rj1: nuevo.rj1, rj2: nuevo.rj2, estado: nuevo.estado,
            minuto: nuevo.minuto, eventos: nuevo.eventos,
            tiempoExtra: nuevo.tiempoExtra, descansoHasta: nuevo.descansoHasta, relojDesde: nuevo.relojDesde,
            // Sin estos campos el ganador por penales se perdia y el cuadro no avanzaba
            pen1: nuevo.pen1, pen2: nuevo.pen2, tanda: nuevo.tanda,
            creado: nuevo.creado,
            hora: nuevo.hora, fecha: nuevo.fecha, cancha: nuevo.cancha,
          },
        }
      })
    } else {
      setPartidos(prev => prev.map(x => x.id === id ? transformar(x) : x))
    }
  }

  const esUuid = (id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)

  /**
   * A que fila de la base corresponde un partido de la pantalla.
   *
   * Los de grupos ya nacen con su identificador. Los de la llave se crean
   * recién cuando quedan definidos los dos equipos —antes no hay a quien
   * enfrentar— asi que la primera vez que la mesa toca uno, se crea aqui.
   */
  const filaEnLaBase = async (p) => {
    if (!p) return null
    if (esUuid(p.id)) return p.id
    if (idsDeLlave[p.llave]) return idsDeLlave[p.llave]
    if (!p.equipo1_id || !p.equipo2_id) return null

    // Con calendario por rondas, la llave nace con el día y la hora que le
    // tocan («Cuartos de final 3» → el tercer turno de los cuartos)
    const turno = horarioDeLlave(TORNEO.calendarioRondas, p.llave, TORNEO.horasPorPartido)
    const r = await asegurarPartidoDeLlave({
      torneoId: TORNEO.id, llave: p.llave, fase: p.fase,
      equipoAId: p.equipo1_id, equipoBId: p.equipo2_id,
      canchaId: turno ? (TORNEO.solicitud?.cancha_id || null) : null,
      fechaHora: turno ? instanteBolivia(turno.fecha, turno.hora) : null,
    })
    if (r.error) { registrarAccion('No se guardó el cambio. ' + r.error); return null }

    setIdsDeLlave(prev => ({ ...prev, [p.llave]: r.partido.id }))
    return r.partido.id
  }

  const registrarAccion = (desc) =>
    setUltimaAccion({ texto: desc, tiempo: new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })

  const abrirModalJugador = (tipo, equipoId, campoMetrica, valor = 1) => {
    const eq = EQUIPOS_MOCK[equipoId]
    if (!eq) return

    // No puede jugar el que vio la roja en el partido anterior, ni el que
    // llego a dos amarillas en el torneo
    const suspensiones = suspensionesPara(partido, todosLosPartidos, equipoId)
    const idsSuspendidos = suspensiones.map(x => String(x.jugador_id))
    const motivoDe = Object.fromEntries(suspensiones.map(x => [String(x.jugador_id), x.detalle]))

    // Expulsados EN ESTE partido: el que vio la roja, o dos amarillas en el
    // mismo partido, ya no hace goles ni recibe más tarjetas (Fernando,
    // 13/12/2026: antes seguía apareciendo en la lista)
    const delPartido = (partido?.eventos || []).filter(ev => ev.jugador_id != null)
    const expulsion = {}
    const amarillasHoy = {}
    const faltasHoy = {}
    for (const ev of delPartido) {
      const k = String(ev.jugador_id)
      // Básquet: con 5 faltas personales sale del partido (FIBA)
      if (ev.tipo === 'falta') {
        faltasHoy[k] = (faltasHoy[k] || 0) + 1
        if (faltasHoy[k] >= FALTAS_PARA_SALIR && !expulsion[k]) expulsion[k] = FALTAS_PARA_SALIR + ' faltas' + (ev.minuto != null ? ' (la última en ' + etiquetaMinuto(TORNEO?.deporte, ev.minuto) + ')' : '')
      }
      if (ev.tipo === 'roja' && !expulsion[k]) expulsion[k] = 'Roja' + (ev.minuto != null ? ' a los ' + ev.minuto + "'" : '')
      if (ev.tipo === 'amarilla') {
        amarillasHoy[k] = (amarillasHoy[k] || 0) + 1
        if (amarillasHoy[k] >= 2 && !expulsion[k]) expulsion[k] = 'Dos amarillas' + (ev.minuto != null ? ' (la segunda a los ' + ev.minuto + "')" : '')
      }
    }

    const jugadores = eq.jugadores.filter(j =>
      j.habilitado && !idsSuspendidos.includes(String(j.id)) && !expulsion[String(j.id)])
    const expulsados = eq.jugadores
      .filter(j => expulsion[String(j.id)])
      .map(j => ({ ...j, motivo: expulsion[String(j.id)] }))
    // Con una amarilla en este partido, otra lo expulsa: se avisa antes
    const conUnaAmarillaHoy = jugadores.filter(j => amarillasHoy[String(j.id)] === 1)
    // A una falta de salir
    const aUnaFalta = jugadores.filter(j => faltasHoy[String(j.id)] === FALTAS_PARA_SALIR - 1)

    // Los que estan a una amarilla de perderse el proximo: al que lleva la
    // planilla le sirve saberlo ANTES de sacar la tarjeta
    const amarillas = amarillasAcumuladas(todosLosPartidos, equipoId)
    const enRiesgo = jugadores
      .map(j => ({ ...j, amarillas: amarillas[j.id] || 0 }))
      .filter(j => j.amarillas > 0 && (j.amarillas + 1) % AMARILLAS_PARA_SUSPENDER === 0)

    setModalJugador({
      tipo, equipoId, campoMetrica, valor, jugadores, equipoNombre: eq.nombre, expulsados, conUnaAmarillaHoy, aUnaFalta,
      suspendidos: eq.jugadores
        .filter(j => idsSuspendidos.includes(String(j.id)))
        .map(j => ({ ...j, motivo: motivoDe[String(j.id)] })),
      enRiesgo,
    })
  }

  const confirmarJugador = async (jugador) => {
    if (!modalJugador || !partido) return
    const { tipo, equipoId, campoMetrica } = modalJugador
    // Una canasta de básquet es UN evento que vale 1, 2 o 3 (migraciones/080):
    // en la lista se lee «Triple», no tres renglones de «Punto»
    const n = tipo === 'gol' ? Math.max(1, Number(modalJugador.valor) || 1) : 1
    const p = partido
    const esEq1 = equipoId === p.equipo1_id
    // El minuto del reloj en el momento en que se carga
    const minuto = minutoDelPartido(p, Date.now(), TORNEO?.deporte)
    const nuevo = (x) => ({
      tipo,
      jugador_id: jugador.id,
      jugador: jugador.nombre,
      dorsal: jugador.dorsal,
      equipo_id: equipoId,
      equipo: esEq1 ? x.equipo1 : x.equipo2,
      minuto,
      valor: n,
    })

    actualizarPartido(p.id, x => ({
            ...x,
            ...(campoMetrica ? { [campoMetrica]: Math.max(0, (x[campoMetrica] || 0) + n) } : {}),
            eventos: [...(x.eventos || []), nuevo(x)],
    }))

    // Vale igual para grupos que para la llave: si es de la llave y todavia no
    // tenia fila, se crea aqui. Asi los goles de cuartos en adelante tambien
    // llegan a la tabla de goleadores, que se arma desde los eventos.
    const filaId = await filaEnLaBase(p)
    if (filaId) {
      // Se guarda el id que devuelve la base: es lo que permite deshacer el
      // gol despues. Sin el, corregir el marcador dejaba el gol anotado y el
      // jugador quedaba con un gol fantasma en la tabla de goleadores.
      const res = await guardarEventoPartido({
        partidoId: filaId, equipoId, jugadorEquipoId: jugador.id, tipo, minuto, valor: n,
      })
      if (res.evento) {
        // Le pone el id al primero de los suyos que todavía no lo tiene
        actualizarPartido(p.id, x => {
          let puesto = false
          return {
            ...x,
            eventos: (x.eventos || []).map(ev => {
              if (!puesto && ev.jugador_id === jugador.id && ev.tipo === tipo && ev.minuto === minuto && !ev.id) {
                puesto = true
                return { ...ev, id: res.evento.id }
              }
              return ev
            }),
          }
        })
      }
      // El marcador se guarda aparte del evento: la tabla de posiciones se arma
      // con el, sin tener que recorrer todos los eventos.
      //
      // El numero lo calcula la base, no esta pantalla. Antes se mandaba
      // (p[campoMetrica] || 0) + 1, y si la copia local iba atrasada —cosa que
      // pasaba en los partidos de la llave— cada gol volvia a escribir el
      // mismo valor. Ahora se lee la fila y se acomoda la pantalla al
      // resultado, no al reves.
      // La falta no cambia el marcador
      if (campoMetrica) {
        const r = await sumarAlMarcador(filaId, campoMetrica, +n)
        if (r.error) registrarAccion('No se guardó el marcador. ' + r.error)
        else actualizarPartido(p.id, x => ({ ...x, [campoMetrica]: r.valor }))
      }
    }

    // En singular: «Gol 10'», «Punto», «Juego» (decía «Goles 10'»). Sin reloj
    // no hay minuto que mostrar.
    const tipoLabel = tipo === 'gol' ? (config.valores ? nombreCanasta(n) + ' (+' + n + ')' : ({ Goles: 'Gol', Juegos: 'Juego' }[config.metricaLabel] || 'Punto'))
      : tipo === 'falta' ? 'Falta' : tipo === 'amarilla' ? 'Amarilla' : 'Roja'
    registrarAccion(etiquetaJugador(jugador) + ' - ' + tipoLabel
      + (config.tieneMinuto ? ' ' + etiquetaMinuto(TORNEO?.deporte, minuto) : ''))
    setModalJugador(null)
  }

  /**
   * Corrige el marcador hacia abajo.
   *
   * No alcanza con restar uno: hay que borrar el evento que lo genero. Si
   * quedara, el jugador seguiria figurando con ese gol en la tabla de
   * goleadores, que se arma desde los eventos y no desde el marcador.
   */
  const quitarMetrica = async (campo) => {
    if (!partido) return

    const tipo = campo.startsWith('g') ? 'gol' : campo.startsWith('am') ? 'amarilla' : 'roja'
    const equipoId = campo.endsWith('1') ? partido.equipo1_id : partido.equipo2_id

    // El ultimo evento de ese tipo y ese equipo: es el que se deshace
    const suyos = (partido.eventos || []).filter(ev =>
      ev.tipo === tipo && String(ev.equipo_id) === String(equipoId))
    const ultimo = suyos[suyos.length - 1]

    if (ultimo?.id) await borrarEventoPartido(ultimo.id)

    // Se saca primero el evento de la pantalla; el numero lo decide la base
    actualizarPartido(partido.id, x => ({
      ...x,
      eventos: ultimo ? (x.eventos || []).filter(ev => ev !== ultimo) : x.eventos,
    }))

    const filaId = await filaEnLaBase(partido)
    if (filaId) {
      // Lo que valía la jugada que se deshace (un triple resta 3)
      const r = await sumarAlMarcador(filaId, campo, -(ultimo?.valor || 1))
      if (r.error) registrarAccion('No se corrigió el marcador. ' + r.error)
      else actualizarPartido(partido.id, x => ({ ...x, [campo]: r.valor }))
    }

    registrarAccion(ultimo
      ? 'Deshizo ' + (tipo === 'gol' ? (config.valores ? 'un ' + nombreCanasta(ultimo.valor || 1).toLowerCase() : 'un gol') : 'una ' + tipo) + ' de ' + (ultimo.jugador || '')
      : 'Correccion realizada')
  }

  /** Básquet: deshacer la última falta de un equipo (la mesa se equivocó). */
  const quitarFalta = async (equipoId) => {
    if (!partido) return
    const suyas = (partido.eventos || []).filter(ev => ev.tipo === 'falta' && String(ev.equipo_id) === String(equipoId))
    const ultima = suyas[suyas.length - 1]
    if (!ultima) return
    if (ultima.id) await borrarEventoPartido(ultima.id)
    actualizarPartido(partido.id, x => ({ ...x, eventos: (x.eventos || []).filter(ev => ev !== ultima) }))
    registrarAccion('Deshizo una falta de ' + (ultima.jugador || ''))
  }

  // La bitácora del complejo: lo que hace su personal en la mesa queda con su
  // nombre y la hora, como las reservas o la asistencia. Antes la mesa no
  // anotaba nada y «Mi turno» del empleado salía vacío (revisión del 13/12/2026).
  // En el torneo de un cliente no hay personal del complejo de por medio.
  const anotarEnBitacora = (accion, detalle) => {
    if (SESION.rol !== 'admin_empresa' && SESION.rol !== 'empleado') return
    registrarEnBitacora({ tipo: 'torneo', accion, detalle: TORNEO.nombre + ' · ' + detalle })
  }

  const iniciarPartido = async () => {
    // En fútbol el reloj arranca con el partido; en los demás no hay reloj
    const reloj = config.tieneMinuto ? new Date().toISOString() : null
    const filaId = await filaEnLaBase(partido)
    if (filaId) {
      await guardarPartidoTorneo(filaId, { estado: 'en_vivo', minuto: 0, relojDesde: reloj })
    }
    actualizarPartido(partidoSeleccionado, p => ({ ...p, estado: 'en_vivo', minuto: 0, relojDesde: reloj }))
    setAhora(Date.now())
    registrarAccion('Partido iniciado')
    anotarEnBitacora('Inició un partido', partido.equipo1 + ' vs ' + partido.equipo2)
  }

  /** Empate: descanso para hidratarse y después el tiempo extra (o la prórroga). */
  const iniciarTiempoExtra = async () => {
    if (!tiempoExtra || !partido) return
    const numero = (Number(partido.tiempoExtra) || 0) + 1
    const hasta = new Date(Date.now() + descansoElegido * 60000).toISOString()
    // Fútbol: el reloj sigue desde donde terminó el tiempo normal (no salta
    // al 90: en una cancha de 5 se juegan 2 de 25) y arranca solo cuando
    // termina el descanso
    const cambios = {
      tiempoExtra: numero,
      descansoHasta: descansoElegido > 0 ? hasta : null,
      ...(config.tieneMinuto ? {
        // En básquet cada prórroga empieza en su minuto (40, 45, 50...), aunque
        // el reloj de la mesa se haya adelantado o atrasado
        minuto: config.porCuartos ? CUARTOS * MINUTOS_CUARTO + (numero - 1) * MINUTOS_PRORROGA
          : minutoDelPartido(partido, Date.now(), TORNEO?.deporte),
        relojDesde: hasta } : {}),
    }
    const filaId = await filaEnLaBase(partido)
    if (filaId) await guardarPartidoTorneo(filaId, cambios)
    actualizarPartido(partidoSeleccionado, p => ({ ...p, ...cambios }))
    setAhora(Date.now())
    setConfirmFinalizar(false)
    setEligioPenales(false)
    setTanda([])
    registrarAccion(`Empate ${partido.g1}-${partido.g2}: ` +
      (descansoElegido > 0 ? `descanso de ${descansoElegido} min y ` : 'sin descanso, ') +
      (tiempoExtra.repetible ? `${tiempoExtra.nombre.toLowerCase()} ${numero}` : tiempoExtra.nombre.toLowerCase()))
  }

  /** Terminar el descanso antes de tiempo: los equipos ya están listos. */
  const empezarTiempoExtraYa = async () => {
    if (!partido) return
    const filaId = await filaEnLaBase(partido)
    // El reloj del tiempo extra arranca ahora, no cuando iba a terminar el descanso
    const cambios = { descansoHasta: null, ...(config.tieneMinuto ? { relojDesde: new Date().toISOString() } : {}) }
    if (filaId) await guardarPartidoTorneo(filaId, cambios)
    actualizarPartido(partidoSeleccionado, p => ({ ...p, ...cambios }))
    setAhora(Date.now())
    registrarAccion('Empezó el ' + (cartelExtra?.nombre || 'tiempo extra').toLowerCase())
  }

  /**
   * El minuto del partido (fútbol). Antes no había cómo moverlo: quedaba en 0
   * y todos los goles cargados en la mesa salían en el minuto 0.
   */
  const cambiarMinuto = async (delta) => {
    if (!partido) return
    const ya = Date.now()
    const minuto = Math.min(150, Math.max(0, minutoDelPartido(partido, ya, TORNEO?.deporte) + delta))
    // Si el reloj corre, sigue corriendo desde el minuto corregido
    const cambios = { minuto, ...(relojCorriendo(partido, ya) ? { relojDesde: new Date(ya).toISOString() } : {}) }
    actualizarPartido(partidoSeleccionado, p => ({ ...p, ...cambios }))
    setAhora(ya)
    const filaId = await filaEnLaBase(partido)
    if (filaId) await guardarPartidoTorneo(filaId, cambios)
  }

  /**
   * Básquet: terminó el cuarto. El reloj de la mesa corre con el tiempo de
   * verdad y en básquet se para en cada falta, así que al terminar un cuarto
   * se lo pone al comienzo del siguiente y queda en pausa hasta que se largue.
   */
  const finDelCuarto = async () => {
    if (!partido) return
    const ya = Date.now()
    const minuto = minutoDelPartido(partido, ya, TORNEO?.deporte)
    const actual = tramoDelBasquet(minuto)
    // Después del 4º cuarto (o de una prórroga) no empieza otro tramo solo: si
    // van empatados la prórroga la abre «Finalizar»; si no, se termina el partido.
    const ultimo = !actual.cuarto || actual.cuarto === CUARTOS
    const cambios = { minuto: ultimo ? inicioDelTramoSiguiente(minuto) - 1 : inicioDelTramoSiguiente(minuto), relojDesde: null }
    actualizarPartido(partidoSeleccionado, p => ({ ...p, ...cambios }))
    setAhora(ya)
    registrarAccion('Terminó ' + (actual.cuarto ? 'el ' + actual.cuarto + 'º cuarto' : 'la prórroga') +
      ` (${partido.g1}-${partido.g2}). ` +
      (!ultimo ? 'Descanso: larga el reloj para seguir.'
        : partido.g1 === partido.g2 ? 'Van empatados: toca «Finalizar» para ir a la prórroga.'
        : 'Toca «Finalizar partido» para cerrar el resultado.'))
    const filaId = await filaEnLaBase(partido)
    if (filaId) await guardarPartidoTorneo(filaId, cambios)
  }

  /** Pausa el reloj (medio tiempo, una lesión) o lo vuelve a largar. */
  const alternarReloj = async () => {
    if (!partido) return
    const ya = Date.now()
    const cambios = relojCorriendo(partido, ya)
      ? { minuto: minutoDelPartido(partido, ya, TORNEO?.deporte), relojDesde: null }
      : { relojDesde: new Date(ya).toISOString() }
    actualizarPartido(partidoSeleccionado, p => ({ ...p, ...cambios }))
    setAhora(ya)
    registrarAccion(cambios.relojDesde ? 'Reloj en marcha' : 'Reloj en pausa en el minuto ' + cambios.minuto)
    const filaId = await filaEnLaBase(partido)
    if (filaId) await guardarPartidoTorneo(filaId, cambios)
  }

  const finalizarPartido = async () => {
    if (faltanSets || empateSinDefinir || eligiendo) return
    const p = todosLosPartidos.find(x => x.id === partidoSeleccionado)
    const conPenales = requierePenales
      ? { pen1: tandaEstado.a, pen2: tandaEstado.b, tanda: [...tanda] } : {}

    const filaId = await filaEnLaBase(p)
    if (filaId) {
      // Se guarda el marcador completo: si la mesa corrigio algo a mano, el
      // resultado de la base tiene que ser el que se ve en pantalla. En la
      // llave va tambien la tanda tiro por tiro, no solo cuantos convirtio
      // cada uno: es lo que se muestra despues al revisar como se definio.
      await guardarPartidoTorneo(filaId, {
        estado: 'finalizado',
        // El reloj queda quieto en el minuto en que terminó
        ...(config.tieneMinuto ? { minuto: minutoDelPartido(p, Date.now(), TORNEO?.deporte), relojDesde: null } : {}),
        golesA: p.g1, golesB: p.g2,
        amarillasA: p.am1, amarillasB: p.am2,
        rojasA: p.rj1, rojasB: p.rj2,
        penalesA: requierePenales ? tandaEstado.a : undefined,
        penalesB: requierePenales ? tandaEstado.b : undefined,
        tanda: requierePenales ? tanda : undefined,
      })
    }

    actualizarPartido(partidoSeleccionado, x => ({ ...x, estado: 'finalizado', ...conPenales,
      ...(config.tieneMinuto ? { minuto: minutoDelPartido(x, Date.now(), TORNEO?.deporte), relojDesde: null } : {}) }))
    setTanda([])
    setEligioPenales(false)
    registrarAccion('Partido finalizado: ' + p.equipo1 + ' ' + p.g1 + ' - ' + p.g2 + ' ' + p.equipo2)
    anotarEnBitacora('Finalizó un partido', p.equipo1 + ' ' + p.g1 + ' - ' + p.g2 + ' ' + p.equipo2
      + (requierePenales ? ` (${tandaEstado.a}-${tandaEstado.b} pen.)` : '')
      + (setsDelPartido?.ganador ? ` · sets ${setsDelPartido.ganados1}-${setsDelPartido.ganados2}` : ''))
    setConfirmFinalizar(false)

    // Si la que termino es la final, el torneo termino: hay campeon y no queda
    // nada por jugar. Sin esto quedaba «en curso» para siempre.
    //
    // Si hay partido por el tercer puesto y todavía no se jugó, el torneo
    // espera a ese partido: antes se cerraba con la final y el tercer puesto
    // quedaba sin jugar (pasó en la Copa Básquet Carnaval, 13/12/2026).
    const tercerPendiente = tercerPuesto?.definido && resultadosLlaves['Tercer puesto']?.estado !== 'finalizado'
    if (p.llave === 'Final') {
      const campeon = setsDelPartido?.ganador ? (setsDelPartido.ganador === 1 ? p.equipo1 : p.equipo2)
        : p.g1 > p.g2 ? p.equipo1 : p.g2 > p.g1 ? p.equipo2
        : tandaEstado.a > tandaEstado.b ? p.equipo1 : p.equipo2
      if (tercerPendiente) {
        registrarAccion('Campeón: ' + campeon + '. Falta el partido por el tercer puesto: el torneo se cierra cuando termine.')
        return
      }
      await darPorTerminado(campeon)
      return
    }
    // Se jugó el tercer puesto después de la final: ahora sí termina el torneo
    if (p.llave === 'Tercer puesto' && resultadosLlaves['Final']?.estado === 'finalizado') {
      await darPorTerminado(campeonDelTorneo(cuadro) || '')
      return
    }

    // En la liga no hay final: termina cuando se juega el último partido, y el
    // campeón es el primero de la tabla. Antes una liga nunca se cerraba sola.
    if (esLiga) {
      const jugados = partidos.map(x => x.id === p.id ? { ...p, estado: 'finalizado' } : x)
      if (jugados.length && jugados.every(x => x.estado === 'finalizado')) {
        const todos = Object.values(EQUIPOS_POR_GRUPO).flat()
        const tabla = calcularTabla(todos, jugados, TORNEO?.deporte)
        await darPorTerminado(tabla[0]?.nombre || '')
      }
    }
  }

  /** Cierra el torneo en la base y lo deja anotado en la mesa. */
  const darPorTerminado = async (campeon) => {
    const c = await cerrarTorneo(TORNEO.id)
    if (c.error) { registrarAccion('No se cerró el torneo. ' + c.error); return false }
    TORNEO.estado = 'finalizado'
    setTorneoCerrado(true)
    registrarAccion(campeon ? 'Torneo finalizado. Campeón: ' + campeon : 'Torneo cerrado por el organizador')
    // A los equipos les llega quién salió campeón (si falla, el torneo ya
    // quedó cerrado igual: es solo el aviso)
    avisarFinDeTorneo(TORNEO.id, campeon)
    return true
  }

  // A mano: el torneo se suspendió o no se van a jugar los partidos que faltan
  const cerrarAMano = async () => {
    setCerrando(true)
    await darPorTerminado('')
    setCerrando(false)
    setConfirmCerrar(false)
  }

  // Cuánto descanso antes del tiempo extra: cada organizador decide
  const selectorDescanso = () => (
    <div style={{ marginBottom: 12 }}>
      <p style={{ fontSize: '0.74rem', color: '#888', marginBottom: 6 }}>Descanso para hidratarse antes de empezar:</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
        {[0, 1, 2, 3, 5].map(m => (
          <button key={m} type="button" onClick={() => setMinutosDescanso(m)}
            aria-pressed={descansoElegido === m}
            style={{ padding: '6px 12px', borderRadius: 20, fontFamily: 'Outfit', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer',
              border: '1px solid ' + (descansoElegido === m ? 'rgba(0,188,212,0.6)' : '#333'),
              background: descansoElegido === m ? 'rgba(0,188,212,0.15)' : 'transparent',
              color: descansoElegido === m ? '#00BCD4' : '#888' }}>
            {m === 0 ? 'Sin descanso' : m + ' min'}
          </button>
        ))}
      </div>
    </div>
  )

  const compartirWhatsApp = () => {
    if (!partido) return
    const texto = TORNEO.nombre + '\n\n' + partido.equipo1 + ' ' + partido.g1 + ' - ' + partido.g2 + ' ' + partido.equipo2 +
      '\n\n📱 Síguelo en vivo en Sportika:\n' + window.location.origin + '/app/torneos/' + TORNEO.id + '/en-vivo'
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank')
  }

  // Quien puede operar la mesa: el cliente que creo el torneo, o el personal
  // del complejo cuando el torneo lo organiza el propio complejo.
  // Aca y no antes: es el primer punto despues del ultimo hook.
  if (!TORNEO) {
    return <NoEncontrado que="Este torneo" volverA="/app/torneos" textoVolver="Ver los torneos" />
  }

  /**
   * Quien puede operar la mesa.
   *
   * Antes decia:  TORNEO.creador_tipo === 'complejo' || creador_id === yo
   *
   * La primera condicion no miraba QUE complejo. Con un torneo organizado por
   * un complejo, cualquiera que hubiera iniciado sesion entraba a la mesa. La
   * base rechazaba el guardado, asi que no se corrompia nada, pero la pantalla
   * mostraba el gol igual: el que entraba veia un marcador que no existia.
   *
   * Ahora se mira de quien es el torneo:
   *   lo organiza un cliente  -> solo el
   *   lo organiza el complejo -> su administrador, o un empleado con el
   *                              permiso de mesa tecnica
   */
  const soyElOrganizador = mismo(TORNEO.creador_id, USUARIO_ACTUAL.id)
  const soyDelComplejo   = TORNEO.creador_tipo === 'complejo' && (
       (SESION.rol === 'admin_empresa' && mismo(SESION.empresaId, TORNEO.empresa_id))
    || (SESION.rol === 'empleado' && mismo(EMPLEADO_ACTUAL.empresa_id, TORNEO.empresa_id)
        && puede(EMPLEADO_ACTUAL, 'torneos_mesa'))
  )
  const mesaPermitida = soyElOrganizador || soyDelComplejo
  // Cerrar el torneo a mano lo decide quien lo organiza, no un empleado
  const puedeCerrar = soyElOrganizador || (TORNEO.creador_tipo === 'complejo' &&
    SESION.rol === 'admin_empresa' && mismo(SESION.empresaId, TORNEO.empresa_id))
  const quedanPorJugar = todosLosPartidos.filter(x => x.estado !== 'finalizado').length

  if (!mesaPermitida) {
    return (
      <Layout role="user">
        <div className="empty-state">
          <div className="empty-state-icon">🔒</div>
          <h3>Mesa reservada al organizador</h3>
          <p>
            {TORNEO.nombre} lo organiza {TORNEO.creador}. Solo quien organiza el
            torneo registra los resultados. Puedes seguirlo en vivo desde la
            pantalla del torneo.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16, flexWrap: 'wrap' }}>
            <button className="btn btn-primary"
              onClick={() => navigate('/app/torneos/' + TORNEO.id + '/en-vivo')}>🔴 Verlo en vivo</button>
            <button className="btn btn-outline"
              onClick={() => navigate('/app/torneos/' + TORNEO.id)}>Ver el torneo</button>
          </div>
        </div>
      </Layout>
    )
  }

  return (
    <Layout role="user">
      <div style={{ marginBottom: 24 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)} style={{ padding: '4px 0', color: '#00BCD4', fontSize: '0.82rem', marginBottom: 8 }}>
          Volver al torneo
        </button>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontFamily: 'Bebas Neue', fontSize: '1.8rem', color: '#f5f5f5' }}>Mesa Técnica</h1>
            <p style={{ color: '#666', fontSize: '0.82rem' }}>{TORNEO.nombre} - {TORNEO.empresa}</p>
            {/* Como se gana en este torneo. El que lleva la planilla tiene que
                tenerlo a la vista: no es el mismo numero en todos lados. */}
            {TORNEO.puntosPorSet && TORNEO.setsParaGanar && (
              <p style={{ color: '#f59e0b', fontSize: '0.76rem', marginTop: 4 }}>
                Set a {TORNEO.puntosPorSet} con 2 de ventaja · gana el que llegue a {TORNEO.setsParaGanar} sets
              </p>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap' }}>
            <div style={{ padding: '8px 14px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 10 }}>
              <p style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: 700 }}>SOLO ORGANIZADORES</p>
              <p style={{ fontSize: '0.68rem', color: '#888', marginTop: 2 }}>Solo aparecen jugadores habilitados</p>
            </div>
            {torneoCerrado ? (
              <div style={{ padding: '8px 14px', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 10, display: 'flex', alignItems: 'center' }}>
                <p style={{ fontSize: '0.78rem', color: '#22c55e', fontWeight: 700 }}>🏆 Torneo finalizado</p>
              </div>
            ) : puedeCerrar && TORNEO.estado === 'en_curso' && (
              <button data-escribe className="btn btn-outline btn-sm" onClick={() => setConfirmCerrar(true)}
                style={{ borderColor: 'rgba(239,68,68,0.4)', color: '#ef4444' }}>
                🏁 Cerrar torneo
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 20, alignItems: 'start' }}>

        <div>
          <p style={{ fontSize: '0.72rem', color: '#555', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Seleccionar partido</p>

          {[{ titulo: esLiga ? 'Partidos de la liga' : 'Fase de grupos', lista: partidosOrdenados, color: '#00BCD4' },
            { titulo: esDirecta ? 'Cuadro de eliminación' : 'Fase eliminatoria', lista: partidosLlave, color: '#f59e0b' }]
            .filter(b => !(esDirecta && b.lista === partidosOrdenados) && !(esLiga && b.lista === partidosLlave)).map(({ titulo, lista, color }) => (
            <div key={titulo} style={{ marginBottom: 14 }}>
              <p style={{ fontSize: '0.66rem', color, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                {titulo}
              </p>
              {lista.length === 0 ? (
                <p style={{ fontSize: '0.72rem', color: '#555', padding: '8px 0' }}>
                  Se habilita al terminar la fase de grupos
                </p>
              ) : lista.map(p => {
                const cfg = ESTADO_LABELS[p.estado]
                const activo = p.id === partidoSeleccionado
                return (
                  <div key={p.id} onClick={() => { setPartidoSeleccionado(p.id); setTanda([]) }} style={{
                    padding: '12px 14px', marginBottom: 8,
                    background: activo ? 'rgba(139,0,0,0.2)' : '#1a1a1a',
                    border: '1px solid ' + (activo ? 'rgba(139,0,0,0.5)' : '#2a2a2a'),
                    borderRadius: 10, cursor: 'pointer', transition: 'all 0.15s',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: '0.65rem', color: cfg.color, fontWeight: 700 }}>{cfg.label}</span>
                      <span style={{ fontSize: '0.65rem', color: '#555' }}>
                        {/* En los grupos, la letra; en todo lo demas, el nombre de
                            la llave. Se decide por si HAY grupo y no por la fase:
                            el tercer puesto tiene fase propia y salia como
                            «Grupo undefined». */}
                        {/* En la liga no hay grupos (decía «Grupo A»): va el día y la
                            hora, que tampoco se veían en ningún lado de la mesa */}
                        {[esLiga ? '' : p.grupo ? 'Grupo ' + p.grupo : (p.llave || p.ronda || ''),
                          cuandoSeJuega(p)].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.82rem', color: '#f5f5f5', fontWeight: 600, flex: 1 }}>{p.equipo1}</span>
                      {/* Un partido que no empezó no tiene marcador: «0 - 0» parecía jugado */}
                      <span style={{ fontFamily: 'Bebas Neue', fontSize: '1.1rem', color: sinJugar(p) ? '#666' : '#f5f5f5', margin: '0 8px' }}>
                        {/* Por sets, lo que decide son los sets: «40 - 39» con el
                            ganador a la derecha parecía un error */}
                        {sinJugar(p) ? 'vs' : (() => {
                          const s = reglaSets && setsGanados({ ...p, sets: reglaSets })
                          if (s) return s[0] + ' - ' + s[1] + ' sets'
                          // Empate definido por penales: decía solo «1 - 1»
                          const pen = p.pen1 != null && p.pen2 != null ? ' (' + p.pen1 + '-' + p.pen2 + ' pen.)' : ''
                          return p.g1 + ' - ' + p.g2 + pen
                        })()}
                      </span>
                      <span style={{ fontSize: '0.82rem', color: '#f5f5f5', fontWeight: 600, flex: 1, textAlign: 'right' }}>{p.equipo2}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        <div ref={panelRef} style={{ scrollMarginTop: 'calc(80px + env(safe-area-inset-top))', minWidth: 0 }}>
          {!partido ? (
            <div className="empty-state" style={{ minHeight: 300 }}>
              <div className="empty-state-icon">-</div>
              <h3>Selecciona un partido</h3>
              <p>Elige un partido de la lista para registrar resultados</p>
            </div>
          ) : (
            <>
              <div style={{
                background: partido.estado === 'en_vivo' ? 'linear-gradient(135deg, rgba(139,0,0,0.25) 0%, #1a1a1a 60%)' : '#1a1a1a',
                border: '1px solid ' + (partido.estado === 'en_vivo' ? 'rgba(239,68,68,0.4)' : '#2a2a2a'),
                borderRadius: 16, padding: 24, marginBottom: 16,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: ESTADO_LABELS[partido.estado].color, background: ESTADO_LABELS[partido.estado].color + '18', padding: '4px 12px', borderRadius: 20 }}>
                    {ESTADO_LABELS[partido.estado].label}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {cartelExtra && !sinJugar(partido) && (
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f59e0b', background: 'rgba(245,158,11,0.12)', padding: '4px 10px', borderRadius: 20 }}>
                        ⏱ {cartelExtra.texto}
                      </span>
                    )}
                    {config.tieneMinuto && partido.estado === 'en_vivo' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <button onClick={alternarReloj} disabled={enDescanso}
                          title={corriendo ? 'Pausar el reloj (medio tiempo)' : 'Largar el reloj'}
                          aria-label={corriendo ? 'Pausar el reloj' : 'Largar el reloj'}
                          style={{ height: 26, padding: '0 8px', borderRadius: 8, border: '1px solid ' + (corriendo ? 'rgba(245,158,11,0.45)' : 'rgba(34,197,94,0.45)'), background: corriendo ? 'rgba(245,158,11,0.12)' : 'rgba(34,197,94,0.12)', color: corriendo ? '#f59e0b' : '#22c55e', cursor: enDescanso ? 'not-allowed' : 'pointer', fontWeight: 700, fontSize: '0.72rem', fontFamily: 'Outfit' }}>
                          {corriendo ? '⏸ Pausar' : '▶ Largar'}
                        </button>
                        <button onClick={() => cambiarMinuto(-1)} aria-label="Restar un minuto" style={{ width: 26, height: 26, borderRadius: 8, border: '1px solid #333', background: '#222', color: '#aaa', cursor: 'pointer', fontWeight: 700 }}>−</button>
                        <span style={{ fontFamily: 'Bebas Neue', fontSize: '1.1rem', color: corriendo ? '#ef4444' : '#888', minWidth: 52, textAlign: 'center' }}
                          title={corriendo ? 'El reloj está corriendo' : 'Reloj en pausa'}>{etiquetaMinuto(TORNEO?.deporte, minutoActual)}{!corriendo && !enDescanso ? ' ⏸' : ''}</span>
                        <button onClick={() => cambiarMinuto(1)} aria-label="Sumar un minuto" style={{ width: 26, height: 26, borderRadius: 8, border: '1px solid #333', background: '#222', color: '#aaa', cursor: 'pointer', fontWeight: 700 }}>+</button>
                        <button onClick={() => cambiarMinuto(5)} aria-label="Sumar cinco minutos" style={{ height: 26, padding: '0 8px', borderRadius: 8, border: '1px solid #333', background: '#222', color: '#aaa', cursor: 'pointer', fontWeight: 700, fontSize: '0.72rem' }}>+5</button>
                        {config.porCuartos && (
                          <button onClick={finDelCuarto} aria-label="Terminó el cuarto"
                            title="Para el reloj: el cuarto terminó. Se larga de nuevo al empezar el siguiente"
                            style={{ height: 26, padding: '0 8px', borderRadius: 8, border: '1px solid rgba(0,188,212,0.4)', background: cumplido ? 'rgba(0,188,212,0.3)' : 'rgba(0,188,212,0.1)', color: '#00BCD4', cursor: 'pointer', fontWeight: 700, fontSize: '0.72rem', fontFamily: 'Outfit' }}>
                            ⏭ Fin {tramoDelBasquet(minutoActual).cuarto ? 'del ' + tramoDelBasquet(minutoActual).cuarto + 'º cuarto' : 'de la prórroga'}
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                </div>
                {cumplido && (
                  <p role="status" style={{ fontSize: '0.78rem', color: '#00BCD4', background: 'rgba(0,188,212,0.08)', border: '1px solid rgba(0,188,212,0.3)', borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
                    ⏱ Se cumplió el tiempo {tramoDelBasquet(minutoActual).cuarto ? 'del ' + tramoDelBasquet(minutoActual).cuarto + 'º cuarto' : 'de la prórroga'}: el reloj quedó parado.
                    Toca «⏭ Fin {tramoDelBasquet(minutoActual).cuarto ? 'del cuarto' : 'de la prórroga'}» cuando suene la bocina.
                  </p>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 12, alignItems: 'center' }}>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontFamily: 'Bebas Neue', fontSize: '1rem', color: '#f5f5f5', marginBottom: 4 }}>{partido.equipo1}</p>
                    <p style={{ fontFamily: 'Bebas Neue', fontSize: '4rem', color: '#f5f5f5', lineHeight: 1 }}>{partido.g1}</p>
                    {config.tieneAmarillas && partido.am1 > 0 && <p style={{ fontSize: '0.72rem', color: '#f59e0b', marginTop: 4 }}>Amarillas: {partido.am1}</p>}
                    {config.tieneRojas && partido.rj1 > 0 && <p style={{ fontSize: '0.72rem', color: '#ef4444', marginTop: 2 }}>Rojas: {partido.rj1}</p>}
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontFamily: 'Bebas Neue', fontSize: '2.5rem', color: '#333' }}>VS</p>
                    <p style={{ fontSize: '0.7rem', color: '#444', marginTop: 4 }}>{partido.cancha}</p>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontFamily: 'Bebas Neue', fontSize: '1rem', color: '#f5f5f5', marginBottom: 4 }}>{partido.equipo2}</p>
                    <p style={{ fontFamily: 'Bebas Neue', fontSize: '4rem', color: '#f5f5f5', lineHeight: 1 }}>{partido.g2}</p>
                    {config.tieneAmarillas && partido.am2 > 0 && <p style={{ fontSize: '0.72rem', color: '#f59e0b', marginTop: 4 }}>Amarillas: {partido.am2}</p>}
                    {config.tieneRojas && partido.rj2 > 0 && <p style={{ fontSize: '0.72rem', color: '#ef4444', marginTop: 2 }}>Rojas: {partido.rj2}</p>}
                  </div>
                </div>
              </div>

              {/* Cómo van los sets: se cuentan desde los puntos anotados */}
              {(() => {
                const ms = setsDelPartido
                if (!ms || sinJugar(partido)) return null
                return (
                  <div className="card" style={{ padding: '12px 16px', marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.8rem', color: '#888' }}>
                        Sets: <strong style={{ color: '#f5f5f5', fontSize: '1rem' }}>{ms.ganados1} - {ms.ganados2}</strong>
                      </span>
                      {!ms.ganador && (
                        <span style={{ fontSize: '0.8rem', color: '#00BCD4' }}>
                          Set {ms.setEnJuego}{ms.decisivo ? ' (decisivo, a ' + ms.metaActual + ')' : ''}: <strong>{ms.actual.a} - {ms.actual.b}</strong>
                        </span>
                      )}
                    </div>
                    {/* Terminó un set y el siguiente no empezó: descanso */}
                    {!ms.ganador && ms.sets.length > 0 && ms.actual.a === 0 && ms.actual.b === 0 && partido.estado === 'en_vivo' && (
                      <p style={{ fontSize: '0.8rem', color: '#f59e0b', fontWeight: 700, marginTop: 8 }}>
                        ☕ Terminó el set {ms.sets.length} ({ms.sets[ms.sets.length - 1].a}-{ms.sets[ms.sets.length - 1].b}). Descanso: el set {ms.setEnJuego} empieza con el primer punto que cargues.
                      </p>
                    )}
                    {ms.sets.length > 0 && (
                      <p style={{ fontSize: '0.74rem', color: '#666', marginTop: 6 }}>
                        {ms.sets.map((x, i) => 'Set ' + (i + 1) + ': ' + x.a + '-' + x.b + (x.tieBreak ? ' (tie-break)' : '')).join(' · ')}
                      </p>
                    )}
                    {ms.enTieBreak && partido.estado === 'en_vivo' && (
                      <p style={{ fontSize: '0.8rem', color: '#f59e0b', fontWeight: 700, marginTop: 8 }}>
                        {ms.actual.a}-{ms.actual.b}: se juega el tie-break. Carga el juego a quien lo gane y el set termina {ms.metaActual + 1}-{ms.metaActual}.
                      </p>
                    )}
                    {ms.ganador && partido.estado === 'en_vivo' && (
                      <p style={{ fontSize: '0.8rem', color: '#22c55e', fontWeight: 700, marginTop: 8 }}>
                        ✓ {ms.ganador === 1 ? partido.equipo1 : partido.equipo2} ganó {Math.max(ms.ganados1, ms.ganados2)}-{Math.min(ms.ganados1, ms.ganados2)} en sets. Ya puedes finalizar el partido.
                      </p>
                    )}
                  </div>
                )
              })()}

              {partido.estado === 'programado' && (
                <button onClick={iniciarPartido} style={{ width: '100%', padding: '14px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 12, color: '#ef4444', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', fontFamily: 'Outfit', marginBottom: 12 }}>
                  Iniciar Partido
                </button>
              )}

              {partido.estado === 'en_vivo' && enDescanso && (
                <div className="card" style={{ padding: 24, marginBottom: 12, textAlign: 'center', border: '1px solid rgba(0,188,212,0.35)', background: 'rgba(0,188,212,0.06)' }}>
                  <p style={{ fontSize: '2rem', marginBottom: 6 }} aria-hidden="true">💧</p>
                  <p style={{ fontWeight: 700, color: '#00BCD4', marginBottom: 4 }}>Descanso para hidratarse</p>
                  <p style={{ fontFamily: 'Bebas Neue', fontSize: '2.6rem', color: '#f5f5f5', lineHeight: 1.1 }}>
                    {cartelExtra.texto.split(' en ').pop()}
                  </p>
                  <p style={{ fontSize: '0.8rem', color: '#888', margin: '6px 0 16px', lineHeight: 1.5 }}>
                    Empataron {partido.g1}-{partido.g2}. Después del descanso se juega el {cartelExtra.nombre.toLowerCase()}
                    {' '}({tiempoExtra.duracion}).
                    {tiempoExtra.conPenales && ' Si siguen empatados, se define por penales.'}
                  </p>
                  <button onClick={empezarTiempoExtraYa} style={{ padding: '10px 20px', background: 'rgba(0,188,212,0.12)', border: '1px solid rgba(0,188,212,0.4)', borderRadius: 10, color: '#00BCD4', fontWeight: 700, cursor: 'pointer', fontFamily: 'Outfit' }}>
                    Empezar ya
                  </button>
                </div>
              )}

              {partido.estado === 'en_vivo' && !enDescanso && (
                <>
                  <div className="card" style={{ padding: 20, marginBottom: 12 }}>
                    <p style={{ fontSize: '0.75rem', color: '#555', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 16 }}>
                      {config.metricaLabel} - selecciona el jugador
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                      {[
                        { equipoId: partido.equipo1_id, nombre: partido.equipo1, campo: 'g1', am: 'am1', rj: 'rj1' },
                        { equipoId: partido.equipo2_id, nombre: partido.equipo2, campo: 'g2', am: 'am2', rj: 'rj2' },
                      ].map(({ equipoId, nombre, campo, am, rj }) => (
                        <div key={equipoId} style={{ textAlign: 'center' }}>
                          <p style={{ fontSize: '0.78rem', color: '#888', marginBottom: 12, fontWeight: 600 }}>{nombre}</p>

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10 }}>
                            <button onClick={() => quitarMetrica(campo)} disabled={partido[campo] <= 0} style={{
                              width: 36, height: 36, borderRadius: '50%', border: 'none', cursor: partido[campo] <= 0 ? 'not-allowed' : 'pointer',
                              background: partido[campo] <= 0 ? '#2a2a2a' : 'rgba(239,68,68,0.15)', color: partido[campo] <= 0 ? '#444' : '#ef4444',
                              fontSize: '1.3rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>-</button>
                            <span style={{ fontFamily: 'Bebas Neue', fontSize: '2rem', color: '#f5f5f5', minWidth: 32, textAlign: 'center' }}>{partido[campo]}</span>
                            <button onClick={() => abrirModalJugador('gol', equipoId, campo)} style={{
                              width: 36, height: 36, borderRadius: '50%', border: 'none', cursor: 'pointer',
                              background: 'rgba(34,197,94,0.15)', color: '#22c55e',
                              fontSize: '1.3rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>+</button>
                          </div>
                          {/* Básquet: tiro libre, doble o triple de un toque */}
                          {config.valores && (
                            <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 10 }}>
                              {config.valores.map(v => (
                                <button key={v} onClick={() => abrirModalJugador('gol', equipoId, campo, v)}
                                  aria-label={'Sumar ' + v + ' puntos a ' + nombre}
                                  style={{ padding: '5px 12px', borderRadius: 20, border: '1px solid rgba(34,197,94,0.35)',
                                    background: 'rgba(34,197,94,0.1)', color: '#22c55e', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                                  +{v} {nombreCanasta(v).toLowerCase()}
                                </button>
                              ))}
                            </div>
                          )}
                          <p style={{ fontSize: '0.68rem', color: '#555', marginBottom: 10 }}>{config.metricaLabel}</p>

                          {config.tieneAmarillas && (
                            <button onClick={() => abrirModalJugador('amarilla', equipoId, am)} style={{
                              width: '100%', padding: '7px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8,
                              color: '#f59e0b', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Outfit', marginBottom: 6,
                            }}>Amarilla</button>
                          )}
                          {config.tieneFaltas && (() => {
                            const faltas = (partido.eventos || []).filter(ev => ev.tipo === 'falta' && String(ev.equipo_id) === String(equipoId)).length
                            return (
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <button onClick={() => quitarFalta(equipoId)} disabled={!faltas} aria-label={'Deshacer la última falta de ' + nombre}
                                  style={{ width: 30, padding: '7px 0', borderRadius: 8, border: '1px solid #333', background: '#222', color: faltas ? '#aaa' : '#444', cursor: faltas ? 'pointer' : 'not-allowed', fontWeight: 700 }}>−</button>
                                <button onClick={() => abrirModalJugador('falta', equipoId, null)} style={{
                                  flex: 1, padding: '7px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8,
                                  color: '#f59e0b', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Outfit',
                                }}>Falta{faltas ? ' · ' + faltas : ''}</button>
                              </div>
                            )
                          })()}
                          {config.tieneRojas && (
                            <button onClick={() => abrirModalJugador('roja', equipoId, rj)} style={{
                              width: '100%', padding: '7px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8,
                              color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Outfit',
                            }}>Roja</button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {partido.eventos.length > 0 && (
                    <div className="card" style={{ padding: 16, marginBottom: 12 }}>
                      <p style={{ fontSize: '0.72rem', color: '#555', fontWeight: 700, textTransform: 'uppercase', marginBottom: 10 }}>Eventos del partido</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {partido.eventos.map((ev, i) => {
                          const col = ev.tipo === 'gol' ? '#22c55e'
                                    : ev.tipo === 'amarilla' || ev.tipo === 'falta' ? '#f59e0b' : '#ef4444'
                          return (
                            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '6px 10px', background: '#1a1a1a', borderRadius: 8 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                {ev.dorsal != null && <Dorsal n={ev.dorsal} color={col} />}
                                <span style={{ fontSize: '0.8rem', color: '#bbb' }}>
                                  <strong style={{ color: '#f5f5f5' }}>{ev.jugador}</strong>{' — '}
                                  <span style={{ color: col, fontWeight: 700 }}>
                                    {ev.tipo === 'gol'
                                      ? (config.valores ? nombreCanasta(ev.valor || 1).toUpperCase() + ' (+' + (ev.valor || 1) + ')' : ({ Goles: 'GOL', Juegos: 'JUEGO' }[config.metricaLabel] || 'PUNTO'))
                                      : ev.tipo === 'falta' ? 'FALTA' : ev.tipo === 'amarilla' ? 'AMARILLA' : 'ROJA'}
                                  </span>
                                </span>
                              </div>
                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <span style={{ fontSize: '0.7rem', color: '#555' }}>{ev.equipo}</span>
                                {config.tieneMinuto && ev.minuto != null && <span style={{ fontSize: '0.7rem', color: '#ef4444', marginLeft: 8 }}>{etiquetaMinuto(TORNEO?.deporte, ev.minuto)}</span>}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <button onClick={compartirWhatsApp} style={{ padding: '12px', background: 'rgba(37,211,102,0.1)', border: '1px solid rgba(37,211,102,0.3)', borderRadius: 12, color: '#25d366', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                      Compartir por WA
                    </button>
                    {empateSinDefinir && yaSeJuega && !faltanSets && tiempoExtra ? (
                      <button onClick={iniciarTiempoExtra}
                        style={{ padding: '12px', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: 12, color: '#f59e0b', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                        ⏱ Ir a {tiempoExtra.nombre.toLowerCase()}
                      </button>
                    ) : (
                      <button onClick={() => { setTanda([]); setEligioPenales(false); setConfirmFinalizar(true) }} disabled={faltanSets || empateSinDefinir}
                        style={{ padding: '12px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)', borderRadius: 12, color: '#22c55e', fontWeight: 700, fontSize: '0.85rem', cursor: faltanSets || empateSinDefinir ? 'not-allowed' : 'pointer', fontFamily: 'Outfit', opacity: faltanSets || empateSinDefinir ? 0.45 : 1 }}>
                        Finalizar Partido
                      </button>
                    )}
                  </div>
                  {faltanSets && (
                    <p style={{ fontSize: '0.76rem', color: '#888', textAlign: 'center', marginTop: 8 }}>
                      Para finalizar, un equipo tiene que ganar {TORNEO.setsParaGanar} {Number(TORNEO.setsParaGanar) === 1 ? 'set' : 'sets'}.
                    </p>
                  )}
                  {empateSinDefinir && yaSeJuega && !faltanSets && tiempoExtra && (
                    <div style={{ marginTop: 12, textAlign: 'center' }}>{selectorDescanso()}</div>
                  )}
                  {empateSinDefinir && yaSeJuega && !faltanSets && (
                    <p style={{ fontSize: '0.76rem', color: '#888', textAlign: 'center', marginTop: 8 }}>
                      En {TORNEO.deporte} no hay empate: {tiempoExtra
                        ? `se juega ${tiempoExtra.nombre.toLowerCase()} de ${tiempoExtra.duracion}${descansoElegido > 0 ? `, con ${descansoElegido} min de descanso antes` : ''}. Si vuelven a empatar, otra más.`
                        : 'sigan jugando hasta que un equipo pase adelante.'}
                    </p>
                  )}
                </>
              )}

              {partido.estado === 'finalizado' && (
                <div style={{ textAlign: 'center', padding: '24px', background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)', borderRadius: 12 }}>
                  <p style={{ fontSize: '2rem', marginBottom: 8 }} aria-hidden="true">✅</p>
                  <p style={{ fontWeight: 700, color: '#22c55e', marginBottom: 4 }}>Partido Finalizado</p>
                  <p style={{ fontSize: '0.82rem', color: '#666', marginBottom: 16 }}>
                    {partido.equipo1} {partido.g1} - {partido.g2} {partido.equipo2}
                    {partido.pen1 != null && partido.pen2 != null && ` (${partido.pen1}-${partido.pen2} pen.)`}
                    {setsDelPartido?.ganador && ` · sets ${setsDelPartido.ganados1}-${setsDelPartido.ganados2}`}
                  </p>
                  <button onClick={compartirWhatsApp} style={{ padding: '10px 20px', background: 'rgba(37,211,102,0.1)', border: '1px solid rgba(37,211,102,0.3)', borderRadius: 10, color: '#25d366', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                    Compartir resultado
                  </button>
                </div>
              )}

              {ultimaAccion && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(0,188,212,0.06)', border: '1px solid rgba(0,188,212,0.15)', borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: '#00BCD4' }}>{ultimaAccion.texto}</span>
                  <span style={{ fontSize: '0.68rem', color: '#444' }}>{ultimaAccion.tiempo}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {modalJugador && (
        <div className="modal-overlay" onClick={() => setModalJugador(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 className="modal-title">
                {modalJugador.tipo === 'gol' ? (config.metricaLabel === 'Goles' ? '¿Quién marcó?' : config.metricaLabel === 'Juegos' ? '¿Quién ganó el juego?'
                  : config.valores ? (modalJugador.valor > 1 ? `¿Quién hizo el ${modalJugador.valor === 3 ? 'triple' : 'doble'} (+${modalJugador.valor})?` : '¿Quién anotó? (+1)')
                  : '¿Quién anotó el punto?') : modalJugador.tipo === 'falta' ? '¿Quién hizo la falta?' : modalJugador.tipo === 'amarilla' ? '¿A quién la amarilla?' : '¿A quién la roja?'}
              </h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setModalJugador(null)}>X</button>
            </div>
            <p style={{ color: '#666', fontSize: '0.82rem', marginBottom: 14 }}>
              {modalJugador.equipoNombre} — {modalJugador.jugadores.length} jugador
              {modalJugador.jugadores.length === 1 ? '' : 'es'} habilitado
              {modalJugador.jugadores.length === 1 ? '' : 's'} para este partido
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
              {modalJugador.jugadores.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px', color: '#555' }}>
                  <p>Sin jugadores habilitados</p>
                </div>
              ) : (
                modalJugador.jugadores.map(j => (
                  <button key={j.id} onClick={() => confirmarJugador(j)} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 14px', background: '#1a1a1a', border: '1px solid #2a2a2a',
                    borderRadius: 10, cursor: 'pointer', fontFamily: 'Outfit', textAlign: 'left',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Dorsal n={j.dorsal} />
                      <div>
                        <p style={{ fontSize: '0.88rem', color: '#f5f5f5', fontWeight: 600 }}>{j.nombre}</p>
                        <p style={{ fontSize: '0.7rem', color: '#555', marginTop: 2 }}>{j.posicion}</p>
                      </div>
                    </div>
                    <span style={{ fontSize: '1.2rem', color: '#8B0000' }}>-&gt;</span>
                  </button>
                ))
              )}
            </div>
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #222' }}>
              {modalJugador.suspendidos?.length > 0 && (
                <div style={{ marginBottom: 10, padding: '8px 10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8 }}>
                  <p style={{ color: '#ef4444', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    No pueden jugar este partido
                  </p>
                  {modalJugador.suspendidos.map(j => (
                    <p key={j.id} style={{ color: '#888', fontSize: '0.73rem' }}>
                      #{j.dorsal} {j.nombre} — {j.motivo}
                    </p>
                  ))}
                </div>
              )}

              {modalJugador.expulsados?.length > 0 && (
                <div style={{ marginBottom: 10, padding: '8px 10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8 }}>
                  <p style={{ color: '#ef4444', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    🟥 Fuera de este partido
                  </p>
                  {modalJugador.expulsados.map(j => (
                    <p key={j.id} style={{ color: '#9a9a9a', fontSize: '0.73rem' }}>
                      #{j.dorsal} {j.nombre} — {j.motivo}
                    </p>
                  ))}
                </div>
              )}
              {modalJugador.tipo === 'falta' && modalJugador.aUnaFalta?.length > 0 && (
                <div style={{ marginBottom: 10, padding: '8px 10px', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8 }}>
                  <p style={{ color: '#f87171', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    Con otra falta salen del partido ({FALTAS_PARA_SALIR} faltas)
                  </p>
                  {modalJugador.aUnaFalta.map(j => (
                    <p key={j.id} style={{ color: '#9a9a9a', fontSize: '0.73rem' }}>#{j.dorsal} {j.nombre}</p>
                  ))}
                </div>
              )}
              {modalJugador.tipo === 'amarilla' && modalJugador.conUnaAmarillaHoy?.length > 0 && (
                <div style={{ marginBottom: 10, padding: '8px 10px', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8 }}>
                  <p style={{ color: '#f87171', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    Con otra amarilla hoy quedan expulsados
                  </p>
                  {modalJugador.conUnaAmarillaHoy.map(j => (
                    <p key={j.id} style={{ color: '#9a9a9a', fontSize: '0.73rem' }}>#{j.dorsal} {j.nombre}</p>
                  ))}
                </div>
              )}

              {/* Aviso antes de sacar la tarjeta, no despues */}
              {modalJugador.tipo === 'amarilla' && modalJugador.enRiesgo?.length > 0 && (
                <div style={{ marginBottom: 10, padding: '8px 10px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.28)', borderRadius: 8 }}>
                  <p style={{ color: '#f59e0b', fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>
                    Si les sacas amarilla, se pierden el próximo
                  </p>
                  {modalJugador.enRiesgo.map(j => (
                    <p key={j.id} style={{ color: '#888', fontSize: '0.73rem' }}>
                      #{j.dorsal} {j.nombre} — lleva {j.amarillas}
                    </p>
                  ))}
                </div>
              )}
              <p style={{ color: '#555', fontSize: '0.74rem' }}>
                Los jugadores no habilitados, suspendidos o expulsados no aparecen en esta lista.
              </p>
            </div>
          </div>
        </div>
      )}

      <Confirmar
        abierto={confirmCerrar}
        titulo="¿Cerrar el torneo?"
        detalle={(quedanPorJugar || !esLiga
          ? 'Los partidos que falten ya no se van a poder registrar. ' : '') +
          'El torneo pasa a «Finalizado» y sus resultados quedan como están. No se puede deshacer.'}
        textoSi="Sí, cerrarlo"
        trabajando={cerrando}
        onSi={cerrarAMano}
        onNo={() => setConfirmCerrar(false)}
      />

      {confirmFinalizar && partido && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20, paddingTop: 'calc(20px + env(safe-area-inset-top))', paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}>
          <div style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 16, padding: 28, maxWidth: requierePenales ? 440 : 360, width: '100%', textAlign: 'center' }}>
            <p style={{ fontSize: '2.5rem', marginBottom: 12 }}>{eligiendo ? '⏱' : requierePenales ? '⚽' : '!'}</p>
            <h3 style={{ fontFamily: 'Bebas Neue', fontSize: '1.4rem', color: '#f5f5f5', marginBottom: 8 }}>
              {eligiendo ? 'Terminó empatado' : requierePenales ? 'Tanda de penales' : '¿Finalizar partido?'}
            </h3>
            <p style={{ color: '#666', fontSize: '0.85rem', marginBottom: 20 }}>
              {partido.equipo1} {partido.g1} - {partido.g2} {partido.equipo2}
              {/* Por sets, lo que decide es cuántos sets ganó cada uno */}
              {setsDelPartido?.ganador && (
                <><br />Sets {setsDelPartido.ganados1} - {setsDelPartido.ganados2}</>
              )}
            </p>

            {/* Empate en la llave: lo que diga el reglamento del torneo */}
            {eligiendo ? (
              <div style={{ marginBottom: 18 }}>
                <p style={{ color: '#aaa', fontSize: '0.82rem', lineHeight: 1.5, marginBottom: 14 }}>
                  En la llave alguien tiene que pasar. ¿Cómo se define, según el reglamento del torneo?
                </p>
                {selectorDescanso()}
                <div style={{ display: 'grid', gap: 10 }}>
                  <button onClick={iniciarTiempoExtra} style={{ padding: '14px', background: 'rgba(0,188,212,0.1)', border: '1px solid rgba(0,188,212,0.4)', borderRadius: 12, color: '#00BCD4', cursor: 'pointer', fontFamily: 'Outfit', textAlign: 'left' }}>
                    <strong style={{ display: 'block', fontSize: '0.9rem' }}>⏱ Tiempo extra</strong>
                    <span style={{ fontSize: '0.75rem', color: '#888' }}>
                      {descansoElegido > 0 ? descansoElegido + ' min de descanso y ' : 'Sin descanso, '}{tiempoExtra.duracion}. Si siguen iguales, penales.
                    </span>
                  </button>
                  <button onClick={() => setEligioPenales(true)} style={{ padding: '14px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: 12, color: '#f59e0b', cursor: 'pointer', fontFamily: 'Outfit', textAlign: 'left' }}>
                    <strong style={{ display: 'block', fontSize: '0.9rem' }}>⚽ Penales directo</strong>
                    <span style={{ fontSize: '0.75rem', color: '#888' }}>Se patea ahora la tanda, tiro por tiro.</span>
                  </button>
                </div>
              </div>
            ) : requierePenales ? (
              <div style={{ marginBottom: 18, padding: '16px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.28)', borderRadius: 12 }}>
                <p style={{ color: '#f59e0b', fontSize: '0.78rem', marginBottom: 14 }}>
                  {/* En el tercer puesto no avanza nadie: se define el podio */}
                  Empataron en {(partido.ronda || 'la eliminatoria').toLowerCase()}. Registra cada tiro
                  para definir {partido.fase === 'tercer_puesto' ? 'quién se queda con el tercer puesto'
                              : partido.llave === 'Final' ? 'quién es el campeón'
                              : 'quién avanza'}.
                </p>

                {/* Marcador de la tanda */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 10, alignItems: 'center', marginBottom: 14 }}>
                  {[[partido.equipo1, tandaEstado.a, 1], ['', null, null], [partido.equipo2, tandaEstado.b, 2]].map(([nom, val, eq], i) =>
                    eq === null ? (
                      <span key={i} style={{ fontFamily: 'Bebas Neue', fontSize: '1.4rem', color: '#444' }}>-</span>
                    ) : (
                      <div key={i} style={{
                        padding: '8px 6px', borderRadius: 10,
                        background: tandaEstado.turno === eq && !tandaEstado.finalizada ? 'rgba(245,158,11,0.15)' : 'transparent',
                        border: '1px solid ' + (tandaEstado.turno === eq && !tandaEstado.finalizada ? 'rgba(245,158,11,0.4)' : 'transparent'),
                      }}>
                        <p style={{ fontSize: '0.72rem', color: '#aaa', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nom}</p>
                        <p style={{ fontFamily: 'Bebas Neue', fontSize: '2rem', color: '#f5f5f5', lineHeight: 1 }}>{val}</p>
                      </div>
                    ))}
                </div>

                {/* Secuencia de tiros de cada equipo */}
                {[1, 2].map(eq => (
                  <div key={eq} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <span style={{ fontSize: '0.68rem', color: '#666', width: 96, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {eq === 1 ? partido.equipo1 : partido.equipo2}
                    </span>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {tanda.filter(t => t.equipo === eq).map((t, i) => (
                        <span key={i} style={{
                          width: 22, height: 22, borderRadius: '50%', display: 'inline-flex',
                          alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 700,
                          background: t.anoto ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.18)',
                          border: '1px solid ' + (t.anoto ? 'rgba(34,197,94,0.55)' : 'rgba(239,68,68,0.5)'),
                          color: t.anoto ? '#22c55e' : '#ef4444',
                        }}>{t.anoto ? '●' : '✕'}</span>
                      ))}
                      {Array.from({ length: Math.max(0, PENALES_SERIE - tanda.filter(t => t.equipo === eq).length) }).map((_, i) => (
                        <span key={'v' + i} style={{ width: 22, height: 22, borderRadius: '50%', border: '1px dashed #333' }} />
                      ))}
                    </div>
                  </div>
                ))}

                {/* Botones de tiro */}
                {!tandaEstado.finalizada ? (
                  <div style={{ marginTop: 14 }}>
                    <p style={{ fontSize: '0.74rem', color: '#f59e0b', fontWeight: 600, marginBottom: 8 }}>
                      {tandaEstado.muerteSubita ? 'Muerte súbita · ' : ''}
                      Patea {tandaEstado.turno === 1 ? partido.equipo1 : partido.equipo2}
                      {' '}(tiro {tandaEstado.numeroTiro})
                    </p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => patear(true)} style={{ flex: 1, padding: '12px', background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.45)', borderRadius: 10, color: '#22c55e', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.85rem' }}>
                        ● Anotó
                      </button>
                      <button onClick={() => patear(false)} style={{ flex: 1, padding: '12px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 10, color: '#ef4444', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.85rem' }}>
                        ✕ Falló
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 14, padding: '10px 12px', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.35)', borderRadius: 10 }}>
                    <p style={{ color: '#22c55e', fontSize: '0.85rem', fontWeight: 700 }}>
                      Avanza {tandaEstado.ganador === 1 ? partido.equipo1 : partido.equipo2}
                    </p>
                    <p style={{ color: '#888', fontSize: '0.72rem', marginTop: 2 }}>{tandaEstado.motivo}</p>
                  </div>
                )}

                {tanda.length > 0 && (
                  <button onClick={deshacerTiro} style={{ marginTop: 10, background: 'none', border: 'none', color: '#666', fontSize: '0.74rem', cursor: 'pointer', fontFamily: 'Outfit', textDecoration: 'underline' }}>
                    Deshacer último tiro
                  </button>
                )}
              </div>
            ) : (
              <p style={{ color: '#888', fontSize: '0.78rem', marginBottom: 20 }}>Esta acción no se puede deshacer.</p>
            )}
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => { setConfirmFinalizar(false); setTanda([]); setEligioPenales(false) }} style={{ flex: 1, padding: '12px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: 10, color: '#666', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 600 }}>
                Cancelar
              </button>
              {!eligiendo && <button onClick={finalizarPartido} disabled={penalesInvalidos}
                style={{ flex: 1, padding: '12px', background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.4)', borderRadius: 10, color: '#22c55e', cursor: penalesInvalidos ? 'not-allowed' : 'pointer', fontFamily: 'Outfit', fontWeight: 700, opacity: penalesInvalidos ? 0.45 : 1 }}>
                Finalizar
              </button>}
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
