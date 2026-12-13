import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useActualizarSolo } from '../../lib/useActualizarSolo'
import Layout from '../../components/layout/Layout'
import NoEncontrado from '../../components/NoEncontrado'
import VisorComprobante from '../../components/VisorComprobante'
import Confirmar from '../../components/Confirmar'
import { urlPublica } from '../../lib/archivos'
import TabInfo from './torneo/TabInfo'
import TabEquipos from './torneo/TabEquipos'
import TabPosiciones from './torneo/TabPosiciones'
import TabEnVivo from './torneo/TabEnVivo'
import TabCalendario from './torneo/TabCalendario'
import { resolverEquipo, guardarSorteo, deshacerSorteo, guardarPartidoTorneo, ajustarJornadasDelTorneo } from '../../lib/guardar'
import { etapasDelTorneo, ajustarCalendario, turnosDelCalendario } from '../../lib/calendario'
import { programarPartidos, instanteBolivia, FORMATOS } from '../../lib/torneo'
import { jornadasDelTorneo } from '../../lib/jornadas'
import { diaConFecha } from '../../lib/fecha'
import { sortearGrupos, gruposSugeridos, nombreRonda, generarFixture,
         suspensionesPara, calcularTabla, sortearCuadro, tamanoCuadro } from '../../lib/torneo'

import { TORNEOS, USUARIO_ACTUAL, SESION, estadoDeTorneo,
         SOLICITUD_BADGE, equiposPorGrupo, solicitudDe,
         ESTADO_SOLICITUD, mismo, empresaPorId,
         miEquipoEn, puedeInscribirseEn, seJuegaAhora, equiposPorAprobar, minutosParaPagar, apartadoVigente } from '../../lib/datos'
import { PagoPendiente } from '../../components/PagoCancha'
import PodioTorneo from '../../components/PodioTorneo'
import LogoTorneo, { revisarLogo } from '../../components/LogoTorneo'
import { subirPublico, borrarPublico } from '../../lib/archivos'
import { guardarLogoTorneo } from '../../lib/guardar'
import { montoBs } from '../../lib/dinero'

export default function TorneoDetalle() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [torneoData, setTorneoData] = useState(TORNEOS.find(t => mismo(t.id, id)))
  // Resultados, equipos y el campeón al día aunque los cargue otra persona
  useActualizarSolo(() => {
    const fresco = TORNEOS.find(t => mismo(t.id, id))
    if (fresco) setTorneoData(fresco)
  }, { alEntrar: true })
  const [tab, setTab] = useState('info')
  const [tabCreador, setTabCreador] = useState('solicitudes')
  const [grupos, setGrupos] = useState(null)
  const [fechaSorteo, setFechaSorteo] = useState(null)
  const [numGrupos, setNumGrupos] = useState(null)
  const [partidoHabilitacion, setPartidoHabilitacion] = useState(null)
  const [modalComprobante, setModalComprobante] = useState(null)
  // Rechazar un equipo y sortear no se deshacen: antes iban con un solo toque
  // (prueba del torneo de cliente, 13/12/2026). Se pregunta antes.
  const [porRechazar, setPorRechazar] = useState(null)
  // Un torneo que cobra inscripción: aprobar a un equipo que no subió su
  // comprobante es posible (pagó en efectivo), pero se pregunta antes
  const [sinPago, setSinPago] = useState(null)
  const faltaPago = (eq) => Number(torneoData.precio) > 0 && !eq.comprobante && !eq.codigoCanje
  const [confirmSorteo, setConfirmSorteo] = useState(false)
  // El logo del torneo (migraciones/081): quien organiza lo sube o lo cambia
  // desde aquí, también en los torneos que ya existían antes del logo
  const [subiendoLogo, setSubiendoLogo] = useState(false)
  const [errorLogo, setErrorLogo] = useState(null)

  if (!torneoData) {
    return <NoEncontrado que="Este torneo" volverA="/app/torneos" textoVolver="Ver los torneos" />
  }

  const soyCreador = torneoData.creador_id === USUARIO_ACTUAL.id
  // Pueden cambiar el logo quien creó el torneo y el administrador del complejo
  // que lo organiza (los mismos que pueden subir su QR)
  const puedeCambiarLogo = soyCreador ||
    (SESION.rol === 'admin_empresa' && torneoData.creador_tipo !== 'cliente' && mismo(SESION.empresaId, torneoData.empresa_id))

  const cambiarLogo = async (archivo) => {
    setErrorLogo(null)
    if (archivo) {
      const aviso = revisarLogo(archivo)
      if (aviso) { setErrorLogo(aviso); return }
    }
    setSubiendoLogo(true)
    const anterior = torneoData.logo
    let ruta = null
    if (archivo) {
      const sub = await subirPublico({ carpeta: 'torneos/' + torneoData.id, archivo })
      if (sub.error) { setSubiendoLogo(false); setErrorLogo(sub.error); return }
      ruta = sub.ruta
    }
    const g = await guardarLogoTorneo({ torneoId: torneoData.id, logo: ruta })
    setSubiendoLogo(false)
    if (g.error) { setErrorLogo(g.error); if (ruta) borrarPublico(ruta); return }
    // El anterior se borra recién cuando el nuevo quedó guardado
    if (anterior && anterior !== ruta) borrarPublico(anterior)
    const real = TORNEOS.find(x => mismo(x.id, torneoData.id))
    if (real) real.logo = ruta
    setTorneoData(prev => ({ ...prev, logo: ruta }))
  }
  const miEquipo   = miEquipoEn(torneoData)
  const enCurso    = torneoData.estado === 'en_curso'
  // Pasada la fecha límite dice «Inscripciones cerradas», no «Abierto»
  const esBadge    = estadoDeTorneo(torneoData)

  const equiposAprobados  = torneoData.equipos.filter(e => e.estado === 'aprobado')
  const equiposPendientes = torneoData.equipos.filter(e => e.estado === 'pendiente')

  // Las tablas nunca se guardan: se calculan desde los partidos finalizados.
  // En un torneo por grupos hay una tabla por grupo, igual que en En Vivo:
  // clasifican los primeros de CADA grupo, no los primeros del torneo entero.
  const porGrupo = equiposPorGrupo(torneoData)
  const tablas = porGrupo
    ? Object.fromEntries(Object.entries(porGrupo).map(([g, eqs]) => [
        g,
        // Con el resultado parcial de los partidos en juego (solo para mostrar)
        calcularTabla(eqs, torneoData.partidos.filter(p => p.grupo === g), torneoData.deporteKey, { enVivo: true }),
      ]))
    // Solo los de grupos: si entraran los de la llave, un equipo sumaria en la
    // tabla los puntos de una semifinal que ya es otra fase.
    : { 'Única': calcularTabla(equiposAprobados,
        torneoData.partidos.filter(p => p.fase === 'grupos'), torneoData.deporteKey, { enVivo: true }) }
  const clasifican = torneoData.clasificanPorGrupo ?? 2

  // Sorteo de la fase de grupos
  const gruposPorDefecto = gruposSugeridos(equiposAprobados.length)
  const gruposElegidos = numGrupos ?? gruposPorDefecto
  const [fixture, setFixture] = useState([])
  const [sinHorario, setSinHorario] = useState(0)
  const esLiga = torneoData.formato === FORMATOS.LIGA
  // Eliminación directa: no hay grupos, el sorteo arma el cuadro
  const esDirecta = torneoData.formato === FORMATOS.ELIMINACION
  const primeraRonda = torneoData.partidos.filter(p => p.fase === 'eliminatoria')
  // Lo que ya esta sorteado en la base. Antes, al recargar, el panel volvia a
  // ofrecer «Sortear grupos» como si no se hubiera hecho, y sortear de nuevo
  // creaba el fixture entero otra vez.
  const yaSorteado   = esDirecta ? primeraRonda.length > 0
    : !!porGrupo && torneoData.partidos.some(p => p.fase === 'grupos')
  const gruposVista  = esDirecta ? null : grupos || (yaSorteado ? porGrupo : null)
  // En la eliminación directa el fixture del sorteo es la primera ronda
  const fixtureVista = fixture.length ? fixture
    : torneoData.partidos.filter(p => p.fase === (esDirecta ? 'eliminatoria' : 'grupos'))
  const sorteoHecho  = esDirecta ? yaSorteado || fixture.length > 0 : !!gruposVista
  const fechaSorteoVista = fechaSorteo || (torneoData.sorteadoEl
    ? new Date(torneoData.sorteadoEl).toLocaleString('es-BO', { timeZone: 'America/La_Paz',
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '')
  const sinHorarioVista = fixture.length ? sinHorario : fixtureVista.filter(p => !p.hora).length
  // Como se agrupan los partidos: por jornada al sortear, por dia al recargar
  const etiquetaDeTanda = (p) => p.jornada ? 'Jornada ' + p.jornada : p.fecha ? diaConFecha(p.fecha) : 'Sin fecha asignada'
  // El sorteo escribe una fila por equipo y una por partido: con ocho grupos
  // son varios segundos. Sin este aviso el boton parecia no hacer nada y se
  // volvia a tocar, lo que duplicaba el fixture entero.
  const [sorteando, setSorteando] = useState(false)
  const [confirmRepetir, setConfirmRepetir] = useState(false)
  const [errorTorneo, setErrorTorneo] = useState(null)

  /**
   * Rehacer el sorteo: se borran los grupos y el fixture de la base.
   *
   * Solo antes de que se juegue el primer partido. La base rechaza el pedido
   * si ya hay resultados cargados, y ese mensaje es el que se muestra.
   */
  const repetirSorteo = async () => {
    setSorteando(true)
    const g = await deshacerSorteo(torneoData.id)
    setSorteando(false)
    setConfirmRepetir(false)
    if (g.error) { setErrorTorneo(g.error); return }

    setGrupos(null); setFechaSorteo(null); setFixture([]); setErrorTorneo(null)
    setTorneoData(t => ({
      ...t, estado: 'inscripciones', partidos: [],
      equipos: t.equipos.map(e => ({ ...e, grupo: null })),
      grupos: null,
    }))
  }

  /**
   * Después del sorteo, con los equipos y grupos reales: la cancha queda
   * reservada solo para lo que de verdad se juega (migraciones/067). Si se
   * eligieron más grupos que los calculados, lo que no entró se avisa.
   */
  const [avisoCalendario, setAvisoCalendario] = useState(null)
  const soltarLoQueSobra = async (ajuste) => {
    if (!ajuste) return
    const r = await ajustarJornadasDelTorneo(torneoData.id, ajuste.filas)
    const partes = []
    if (r.error) partes.push('No se pudieron soltar las horas que sobran: ' + r.error)
    else if (r.horasSueltas > 0) partes.push(`Se soltaron ${r.horasSueltas} hora${r.horasSueltas === 1 ? '' : 's'} de cancha que ya no se van a usar.`)
    if (ajuste.sinLugar.length) partes.push('No tienen horario en el calendario: ' +
      ajuste.sinLugar.map(x => `${x.nombre} (${x.partidos} partido${x.partidos === 1 ? '' : 's'})`).join(', ') +
      '. Coordina con el complejo un día para jugarlos.')
    setAvisoCalendario(partes.join(' ') || null)
    if (!r.error) {
      const real = TORNEOS.find(x => mismo(x.id, torneoData.id))
      if (real) real.calendarioRondas = ajuste.filas
      setTorneoData(t => ({ ...t, calendarioRondas: ajuste.filas }))
    }
  }

  const realizarSorteo = async () => {
    if (sorteando) return
    if (esDirecta) return sortearEliminacion()
    setSorteando(true)
    // En una liga todos juegan contra todos: un solo grupo
    const nuevos = sortearGrupos(equiposAprobados, esLiga ? 1 : gruposElegidos)
    // El fixture de la fase de grupos se genera junto con el sorteo, en las
    // fechas, el horario y la cancha que el torneo tiene reservados
    const sol = torneoData.solicitud || {}
    // Con calendario por rondas: se ajusta a los equipos y grupos reales, y
    // los partidos de grupos (o de la liga) toman las horas de sus fechas
    const ajuste = torneoData.calendarioRondas
      ? ajustarCalendario(torneoData.calendarioRondas,
          etapasDelTorneo({ formato: torneoData.formato, equipos: equiposAprobados.length, grupos: esLiga ? 1 : gruposElegidos,
                            tercerPuesto: torneoData.tercerPuesto }),
          torneoData.horasPorPartido)
      : null
    const programa = programarPartidos(generarFixture(nuevos), ajuste
      ? { turnos: turnosDelCalendario(ajuste.filas.filter(f => f.fase === 'grupos'), torneoData.horasPorPartido), cancha: torneoData.cancha }
      : {
          fechas: jornadasDelTorneo({
            fechaInicio: torneoData.fechaInicioISO, fechaFin: torneoData.fechaFinISO, dias: sol.dias,
          }),
          horaInicio: sol.horaInicio, horaFin: sol.horaFin, cancha: torneoData.cancha,
        })
    const nuevoFixture = programa.partidos

    // El sorteo no se puede repetir: se guarda antes de mostrarlo, para que
    // nadie vea unos grupos en pantalla y otros distintos al recargar.
    const g = await guardarSorteo(
      torneoData.id,
      Object.entries(nuevos).flatMap(([grupo, equipos]) =>
        equipos.map(e => ({ equipoId: e.id, grupo }))),
      nuevoFixture.map(p => ({
        equipoA: p.equipo1_id, equipoB: p.equipo2_id,
        fase: p.fase, grupo: p.grupo,
        canchaId: sol.cancha_id || null,
        fechaHora: instanteBolivia(p.fecha, p.hora),
      })),
    )
    if (g.error) {
      setSorteando(false)
      setErrorTorneo('No se guardó el sorteo. ' + g.error)
      return
    }
    await soltarLoQueSobra(ajuste)
    setSorteando(false)

    setGrupos(nuevos)
    setFixture(nuevoFixture)
    setSinHorario(programa.sinHorario)
    // Al sortear, el torneo deja de recibir inscripciones y pasa a estar en
    // curso. Los partidos entran ya con su id de la base: antes la
    // habilitacion decia «Sin partidos pendientes» hasta recargar.
    const conId = nuevoFixture.map(p => ({ ...p, id: (g.partidos || []).find(x =>
      x.equipo_a_id === p.equipo1_id && x.equipo_b_id === p.equipo2_id)?.id ?? p.id }))
    const grupoDe = Object.fromEntries(Object.entries(nuevos).flatMap(([letra, eqs]) => eqs.map(e => [e.id, letra])))
    const actualizar = (t) => ({
      ...t, estado: 'en_curso', sorteadoEl: new Date().toISOString(),
      partidos: conId,
      grupos: Object.fromEntries(Object.entries(nuevos).map(([letra, eqs]) => [letra, eqs.map(e => e.id)])),
      equipos: t.equipos.map(e => grupoDe[e.id] ? { ...e, grupo: grupoDe[e.id] } : e),
    })
    const real = TORNEOS.find(x => mismo(x.id, torneoData.id))
    if (real) Object.assign(real, actualizar(real))
    setTorneoData(actualizar)
    setErrorTorneo(null)
    setFechaSorteo(new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit' }))
  }

  /**
   * Sorteo de la eliminación directa: arma el cuadro y guarda la primera ronda.
   * Las rondas siguientes nacen en la Mesa Técnica, a medida que hay ganadores.
   */
  const sortearEliminacion = async () => {
    setSorteando(true)
    const sol = torneoData.solicitud || {}
    // Con calendario por rondas: la primera ronda real (con menos equipos
    // puede ser cuartos en vez de octavos) toma las horas de sus días
    const reales = torneoData.calendarioRondas
      ? etapasDelTorneo({ formato: torneoData.formato, equipos: equiposAprobados.length, tercerPuesto: torneoData.tercerPuesto }) : null
    const ajuste = reales ? ajustarCalendario(torneoData.calendarioRondas, reales, torneoData.horasPorPartido) : null
    const programa = programarPartidos(sortearCuadro(equiposAprobados), ajuste
      ? { turnos: turnosDelCalendario(ajuste.filas.filter(f => f.etapa === reales[0]?.etapa), torneoData.horasPorPartido), cancha: torneoData.cancha }
      : {
          fechas: jornadasDelTorneo({
            fechaInicio: torneoData.fechaInicioISO, fechaFin: torneoData.fechaFinISO, dias: sol.dias,
          }),
          horaInicio: sol.horaInicio, horaFin: sol.horaFin, cancha: torneoData.cancha,
        })
    const g = await guardarSorteo(torneoData.id, [], programa.partidos.map(p => ({
      equipoA: p.equipo1_id, equipoB: p.equipo2_id, fase: 'eliminatoria', ronda: p.llave,
      canchaId: sol.cancha_id || null, fechaHora: instanteBolivia(p.fecha, p.hora),
    })))
    if (g.error) { setSorteando(false); setErrorTorneo('No se guardó el sorteo. ' + g.error); return }
    await soltarLoQueSobra(ajuste)
    setSorteando(false)

    const conId = programa.partidos.map(p => ({ ...p, ronda: p.llave, id: (g.partidos || []).find(x =>
      x.equipo_a_id === p.equipo1_id && x.equipo_b_id === p.equipo2_id)?.id ?? p.llave }))
    const actualizar = (t) => ({ ...t, estado: 'en_curso', sorteadoEl: new Date().toISOString(), partidos: conId })
    const real = TORNEOS.find(x => mismo(x.id, torneoData.id))
    if (real) Object.assign(real, actualizar(real))
    setTorneoData(actualizar)
    setFixture(conId)
    setSinHorario(programa.sinHorario)
    setErrorTorneo(null)
    setFechaSorteo(new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz',
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }))
  }

  const goleadores = []
  torneoData.partidos.forEach(p => {
    p.eventos.filter(ev => ev.tipo === 'gol').forEach(ev => {
      const found = goleadores.find(g => g.jugador === ev.jugador)
      if (found) found.goles++
      else goleadores.push({ jugador: ev.jugador, equipo: ev.equipo, goles: 1 })
    })
  })
  goleadores.sort((a, b) => b.goles - a.goles)

  /** Aprobar o rechazar la inscripcion de un equipo, y dejarlo guardado. */
  const resolverInscripcion = async (id, estado) => {
    const g = await resolverEquipo(id, estado)
    if (g.error) { setErrorTorneo('No se guardó el cambio. ' + g.error); return }
    setErrorTorneo(null)
    setTorneoData(p => ({ ...p, equipos: p.equipos.map(e => e.id === id ? { ...e, estado } : e) }))
  }

  const aprobarEquipo  = id => resolverInscripcion(id, 'aprobado')
  const rechazarEquipo = id => resolverInscripcion(id, 'rechazado')

  // Jugadores del equipo suspendidos para el partido que se esta habilitando,
  // con el motivo. El motivo importa: no es lo mismo decirle al capitan que su
  // jugador cumple por la roja de la fecha pasada que decirle que llego a dos
  // amarillas. Antes la pantalla decia siempre «suspendido por roja», aunque
  // fuera por amarillas acumuladas.
  const suspensionesDelEquipo = (equipoId) =>
    partHab ? suspensionesPara(partHab, torneoData.partidos, equipoId) : []

  const suspendidosDelEquipo = (equipoId) =>
    suspensionesDelEquipo(equipoId).map(s => String(s.jugador_id))

  const toggleHabilitado = (equipoId, jugadorId) => {
    // Segunda barrera: aunque se llame por error, no se habilita a un suspendido
    if (suspendidosDelEquipo(equipoId).includes(String(jugadorId))) return
    setTorneoData(p => ({
      ...p,
      equipos: p.equipos.map(eq =>
        eq.id === equipoId
          ? { ...eq, jugadores: eq.jugadores.map(j => j.id === jugadorId ? { ...j, habilitado: !j.habilitado } : j) }
          : eq
      ),
    }))
  }

  // Antes solo cambiaba esta pantalla: no se guardaba, y quienes miraban
  // «En vivo» seguían viendo «No hay partidos en curso». Ahora se guarda y se
  // abre la mesa técnica, que es donde se anotan los puntos.
  const iniciarPartidoDesdeHabilitacion = async (partidoId) => {
    const g = await guardarPartidoTorneo(partidoId, { estado: 'en_vivo', minuto: 0 })
    if (g?.error) { setErrorTorneo('No se pudo iniciar el partido. ' + g.error); return }
    const real = TORNEOS.find(x => mismo(x.id, torneoData.id))
    if (real) real.partidos = real.partidos.map(pt => mismo(pt.id, partidoId) ? { ...pt, estado: 'en_vivo', minuto: 0 } : pt)
    navigate('/app/torneos/' + torneoData.id + '/mesa')
    setTorneoData(p => ({
      ...p,
      partidos: p.partidos.map(pt =>
        pt.id === partidoId ? { ...pt, estado: 'en_vivo', minuto: 0 } : pt
      ),
    }))
    setPartidoHabilitacion(null)
  }

  const partHab = partidoHabilitacion ? torneoData.partidos.find(pt => pt.id === partidoHabilitacion) : null
  const eq1Hab  = partHab ? torneoData.equipos.find(e => e.id === partHab.equipo1_id) : null
  const eq2Hab  = partHab ? torneoData.equipos.find(e => e.id === partHab.equipo2_id) : null
  const equiposPartidoHab = [eq1Hab, eq2Hab].filter(Boolean)

  const tabsBase = [
    { key: 'info',    label: 'Información' },
    { key: 'equipos', label: `Equipos (${equiposAprobados.length})` },
  ]
  // Las posiciones y el resumen siguen estando cuando el torneo termino: es
  // justo cuando se quiere mirar como quedo todo y quien salio campeon.
  if (enCurso || torneoData.estado === 'finalizado') {
    if (!esDirecta) tabsBase.push({ key: 'posiciones', label: '📊 Posiciones' })
    tabsBase.push({ key: 'envivo',     label: seJuegaAhora(torneoData) ? '🔴 En Vivo' : '🏆 Resumen' })
  }
  // El calendario va siempre: antes de sortear dice cuando se juega, y despues
  // muestra el fixture entero con los resultados. Estaba solo en la etapa de
  // inscripciones, que es justo cuando todavia no hay ningun partido.
  tabsBase.push({ key: 'calendario', label: '📅 Calendario' })
  // Con equipos esperando, la pestaña lo dice: el organizador entraba, veía
  // «Equipos (0)» y no sabía que tenía una solicitud adentro
  if (soyCreador) tabsBase.push({ key: 'admin',
    label: '⚙️ Administrar' + (equiposPendientes.length ? ` (${equiposPendientes.length} por aprobar)` : '') })


  return (
    <Layout role="user">

      {errorTorneo && (
        <div style={{ padding: '10px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 10, marginBottom: 14 }}>
          <p style={{ color: '#ef4444', fontSize: '0.82rem' }}>{errorTorneo}</p>
        </div>
      )}
      {avisoCalendario && (
        <div role="status" style={{ padding: '10px 14px', background: 'rgba(0,188,212,0.08)', border: '1px solid rgba(0,188,212,0.3)', borderRadius: 10, marginBottom: 14 }}>
          <p style={{ color: '#9be7f0', fontSize: '0.82rem' }}>📅 {avisoCalendario}</p>
        </div>
      )}

      {/* Breadcrumb */}
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)} style={{ padding: '4px 0', color: '#00BCD4', fontSize: '0.82rem' }}>
            ← Volver
          </button>
          <span style={{ color: '#444', fontSize: '0.82rem', marginLeft: 8 }}>Detalle del Torneo</span>
        </div>
        {enCurso && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => navigate(`/app/torneos/${torneoData.id}/en-vivo`)}
              style={{ padding: '8px 16px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 10, color: '#ef4444', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
              {seJuegaAhora(torneoData) ? '🔴 En Vivo' : '🏆 Resultados'}
            </button>
            {soyCreador && (
              <button onClick={() => navigate(`/app/torneos/${torneoData.id}/mesa`)}
                style={{ padding: '8px 16px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 10, color: '#f59e0b', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                ⚙️ Mesa Técnica
              </button>
            )}
          </div>
        )}
      </div>

      {/* Card principal */}
      <div className="card" style={{ marginBottom: 24, overflow: 'hidden' }}>
        {/* En el celular la imagen va arriba: al costado dejaba el nombre en
            una columna tan angosta que se partía letra por letra */}
        <div className="cabecera-torneo" style={{ display: 'flex', gap: 0 }}>
          <div className="cabecera-torneo-imagen" style={{ width: 160, minHeight: 140, background: 'linear-gradient(135deg,#1a1a1a 0%,#2a2a2a 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 0', flexShrink: 0, borderRight: '1px solid #2a2a2a' }}>
            <LogoTorneo torneo={torneoData} tam={104} tamEmoji={64} redondo={16} />
            {puedeCambiarLogo && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#00BCD4', border: '1px solid rgba(0,188,212,0.4)', background: 'rgba(0,188,212,0.08)', borderRadius: 8, padding: '4px 8px', cursor: subiendoLogo ? 'wait' : 'pointer', fontFamily: 'Outfit' }}>
                  {subiendoLogo ? 'Subiendo…' : torneoData.logo ? '🖼️ Cambiar logo' : '🖼️ Poner logo'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} disabled={subiendoLogo}
                    onChange={e => { const a = e.target.files?.[0]; e.target.value = ''; if (a) cambiarLogo(a) }} />
                </label>
                {torneoData.logo && !subiendoLogo && (
                  <button onClick={() => cambiarLogo(null)} aria-label="Quitar el logo"
                    style={{ fontSize: '0.7rem', color: '#888', border: '1px solid #333', background: 'transparent', borderRadius: 8, padding: '4px 8px', cursor: 'pointer', fontFamily: 'Outfit' }}>
                    Quitar
                  </button>
                )}
              </div>
            )}
            {errorLogo && <p role="alert" style={{ color: '#ef4444', fontSize: '0.7rem', padding: '0 8px', textAlign: 'center' }}>{errorLogo}</p>}
          </div>
          <div style={{ padding: '18px 22px', flex: 1 }}>
            <div className="cabecera-torneo-titulo" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 8 }}>
              <div>
                <h1 style={{ fontFamily: 'Bebas Neue', fontSize: '1.5rem', color: '#f5f5f5', marginBottom: 4 }}>{torneoData.nombre}</h1>
                <p style={{ fontSize: '0.78rem', color: '#666' }}>📅 {torneoData.fechaInicio} — {torneoData.fechaFin} • 📍 {torneoData.empresa}</p>
              </div>
              <div className="cabecera-torneo-estado" style={{ textAlign: 'right', flexShrink: 0 }}>
                <span style={{ display: 'inline-block', padding: '4px 12px', borderRadius: 20, fontSize: '0.73rem', fontWeight: 700, background: esBadge.bg, color: esBadge.color, marginBottom: 6 }}>
                  {esBadge.label}
                </span>
                <p style={{ fontSize: '0.8rem', color: '#888' }}>
                  <span style={{ fontFamily: 'Bebas Neue', fontSize: '1rem', color: '#f5f5f5' }}>{equiposAprobados.length}</span>
                  <span style={{ color: '#555' }}>/{torneoData.maxEquipos} equipos</span>
                </p>
                {/* Los que esperan aprobación ya ocupan su lugar (migraciones/070):
                    decía «0/4 equipos» con los cuatro cupos tomados */}
                {torneoData.estado === 'inscripciones' && equiposPorAprobar(torneoData).length > 0 && (
                  <p style={{ fontSize: '0.72rem', color: '#f59e0b', marginTop: 2 }}>
                    + {equiposPorAprobar(torneoData).length} por aprobar
                  </p>
                )}
                {torneoData.estado === 'inscripciones' && torneoData.equipos.filter(apartadoVigente).length > 0 && (
                  <p style={{ fontSize: '0.72rem', color: '#00BCD4', marginTop: 2 }}>
                    + {torneoData.equipos.filter(apartadoVigente).length} pagando
                  </p>
                )}
              </div>
            </div>
            <p style={{ fontSize: '0.82rem', color: '#888', lineHeight: 1.6, marginBottom: 12 }}>{torneoData.desc}</p>

            {/* Un torneo de un cliente necesita que el complejo apruebe la cancha */}
            {torneoData.creador_tipo === 'cliente' && solicitudDe(torneoData).estado !== 'aprobada' && (
              <div style={{ padding: '12px 16px', borderRadius: 10, marginBottom: 12,
                background: ESTADO_SOLICITUD[solicitudDe(torneoData).estado].bg,
                border: '1px solid ' + ESTADO_SOLICITUD[solicitudDe(torneoData).estado].color + '44' }}>
                <p style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 4,
                  color: ESTADO_SOLICITUD[solicitudDe(torneoData).estado].color }}>
                  {solicitudDe(torneoData).estado === 'pendiente'
                    ? '⏳ Esperando la aprobación de la cancha'
                    : '✕ El complejo rechazó la cancha'}
                </p>
                <p style={{ color: '#888', fontSize: '0.8rem', lineHeight: 1.5 }}>
                  {solicitudDe(torneoData).estado === 'pendiente'
                    ? torneoData.empresa + ' todavía no confirmó la cancha para estas fechas. Hasta que lo haga, los equipos no pueden inscribirse.'
                    : (solicitudDe(torneoData).motivo || 'El complejo no puede ceder la cancha en esas fechas.')}
                </p>
                {/* Si al crearlo no subio el pago de la cancha (o fallo), aqui */}
                {soyCreador && solicitudDe(torneoData).estado === 'pendiente' && (
                  <PagoPendiente torneo={torneoData} empresa={empresaPorId(torneoData.empresa_id)}
                    onEnviado={(ruta) => {
                      const real = TORNEOS.find(t => mismo(t.id, torneoData.id))
                      const solicitud = { ...(torneoData.solicitud || {}), comprobante: ruta }
                      if (real) real.solicitud = solicitud
                      setTorneoData(t => ({ ...t, solicitud }))
                    }} />
                )}
              </div>
            )}
            {/* Su equipo en este torneo, en el estado que esté. Antes la
                inscripción pendiente no aparecía por ningún lado y el botón
                seguía ofreciendo inscribirse otra vez. */}
            {miEquipo && (
              <div style={{ padding: '12px 16px', borderRadius: 10, marginBottom: 12,
                background: SOLICITUD_BADGE[miEquipo.estado].color + '14',
                border: '1px solid ' + SOLICITUD_BADGE[miEquipo.estado].color + '44' }}>
                <p style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 4, color: SOLICITUD_BADGE[miEquipo.estado].color }}>
                  {miEquipo.estado === 'apartado' ? '💳 Tu cupo está apartado: falta pagar'
                    : miEquipo.estado === 'vencido' ? (miEquipo.comprobante ? '💸 Pagaste fuera de tiempo' : '⌛ Se venció el tiempo para pagar')
                    : miEquipo.estado === 'pendiente' ? '⏳ Tu equipo está por aprobar'
                    : miEquipo.estado === 'aprobado' ? '✓ Tu equipo está inscrito'
                    : '✕ El organizador rechazó tu inscripción'}
                </p>
                {miEquipo.estado === 'apartado' ? (
                  <>
                    <p style={{ color: '#b0b0b0', fontSize: '0.8rem', lineHeight: 1.5, marginBottom: 8 }}>
                      <strong style={{ color: '#f5f5f5' }}>{miEquipo.nombre}</strong> tiene su lugar guardado
                      {minutosParaPagar(miEquipo) ? ' ' + minutosParaPagar(miEquipo) + ' min más' : ''}. Paga con el QR y sube el comprobante para quedar inscrito.
                    </p>
                    <button className="btn btn-accent btn-sm" style={{ color: '#000' }}
                      onClick={() => navigate(`/app/torneos/${torneoData.id}/inscribir`)}>💳 Pagar ahora</button>
                  </>
                ) : miEquipo.estado === 'vencido' ? (
                  <p style={{ color: '#b0b0b0', fontSize: '0.8rem', lineHeight: 1.5 }}>
                    <strong style={{ color: '#f5f5f5' }}>{miEquipo.nombre}</strong>
                    {miEquipo.comprobante
                      ? ' · El cupo ya lo tomó otro equipo. El organizador te devolverá la inscripción.'
                      : ' · Pasaron los 15 minutos sin el comprobante y el cupo se liberó. Si quedan lugares, puedes inscribirte de nuevo.'}
                  </p>
                ) : (
                <p style={{ color: '#888', fontSize: '0.8rem', lineHeight: 1.5 }}>
                  <strong style={{ color: '#f5f5f5' }}>{miEquipo.nombre}</strong>
                  {miEquipo.estado === 'pendiente'
                    ? (miEquipo.comprobante || miEquipo.codigoCanje || !(Number(torneoData.precio) > 0)
                        ? ' · El organizador está revisando tu inscripción.'
                        : ' · Falta el comprobante de pago: súbelo para que el organizador pueda aprobarte.')
                    : miEquipo.estado === 'aprobado'
                      ? ' · Ya tienes tu lugar en el torneo.'
                      : ' · Puedes volver a inscribirlo mientras las inscripciones sigan abiertas.'}
                </p>
                )}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {puedeInscribirseEn(torneoData) && (
                <button className="btn btn-primary" onClick={() => navigate(`/app/torneos/${torneoData.id}/inscribir`)}>
                  👥 Inscribir mi Equipo — Bs. {montoBs(torneoData.precio)}
                </button>
              )}
              {enCurso && (
                <button className="btn btn-primary" style={{ background: '#8B0000', border: 'none' }} onClick={() => navigate(`/app/torneos/${torneoData.id}/en-vivo`)}>
                  🔴 Ver En Vivo
                </button>
              )}
              {soyCreador && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', fontSize: '0.78rem', color: '#f59e0b', fontWeight: 600 }}>
                  👑 Tú creaste este torneo
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Terminado: quién ganó, a la vista apenas se entra, a lo ancho (13/12/2026) */}
      {torneoData.estado === 'finalizado' && (
        <PodioTorneo torneo={torneoData} onVerResultados={() => navigate(`/app/torneos/${torneoData.id}/en-vivo`)} />
      )}

      {/* TABS */}
      <div style={{ display: 'flex', borderBottom: '1px solid #2a2a2a', marginBottom: 24, overflowX: 'auto' }}>
        {tabsBase.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            padding: '12px 22px', background: tab === t.key ? '#8B0000' : 'transparent',
            color: tab === t.key ? '#fff' : '#666', border: 'none',
            borderBottom: tab === t.key ? '2px solid #8B0000' : '2px solid transparent',
            cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.88rem',
            transition: 'all 0.2s', whiteSpace: 'nowrap',
          }}>{t.label}</button>
        ))}
      </div>

      {/* ══ TAB: INFO ══ */}
      {tab === 'info' && (
        <TabInfo torneoData={torneoData} />
      )}

      {/* ══ TAB: EQUIPOS ══ */}
      {tab === 'equipos' && (
        <TabEquipos torneoData={torneoData} equipos={equiposAprobados} navigate={navigate} />
      )}

      {/* ══ TAB: POSICIONES ══ */}
      {tab === 'posiciones' && (
        <TabPosiciones tablas={tablas} clasifican={clasifican} goleadores={goleadores}
                       deporte={torneoData.deporteKey || torneoData.deporte} esLiga={esLiga} />
      )}

      {/* ══ TAB: EN VIVO ══ */}
      {tab === 'envivo' && (
        <TabEnVivo torneoData={torneoData} navigate={navigate} />
      )}

      {/* ══ TAB: CALENDARIO ══ */}
      {tab === 'calendario' && (
        <TabCalendario torneoData={torneoData} />
      )}

      {/* ══ TAB: ADMINISTRAR (solo creador) ══ */}
      {tab === 'admin' && soyCreador && (
        <div>
          {/* Sub-tabs del creador */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            {[
              { key: 'solicitudes', label: `📋 Solicitudes (${equiposPendientes.length})` },
              { key: 'sorteo',      label: esLiga ? '🎲 Sorteo del fixture' : esDirecta ? '🎲 Sorteo del cuadro' : '🎲 Sorteo de Grupos' },
              { key: 'habilitacion', label: '✅ Habilitación Pre-Partido' },
            ].map(t => (
              <button key={t.key} onClick={() => setTabCreador(t.key)} style={{
                padding: '9px 18px', borderRadius: 10, cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.82rem',
                background: tabCreador === t.key ? '#8B0000' : '#1a1a1a',
                color: tabCreador === t.key ? '#fff' : '#666',
                border: tabCreador === t.key ? 'none' : '1px solid #2a2a2a',
              }}>{t.label}</button>
            ))}
          </div>

          {/* ── Sorteo de grupos ── */}
          {tabCreador === 'sorteo' && (
            <div>
              <div style={{ padding: '14px 18px', background: 'rgba(0,188,212,0.06)', border: '1px solid rgba(0,188,212,0.2)', borderRadius: 12, marginBottom: 20 }}>
                <p style={{ color: '#00BCD4', fontSize: '0.85rem', fontWeight: 700, marginBottom: 6 }}>
                  {esLiga ? 'Sorteo del fixture de la liga' : esDirecta ? 'Sorteo del cuadro de eliminación' : 'Sorteo de la fase de grupos'}
                </p>
                <p style={{ color: '#888', fontSize: '0.8rem', lineHeight: 1.6 }}>
                  {esLiga
                    ? 'Es una liga: todos juegan contra todos y gana el que más puntos sume. El sorteo decide el orden de los partidos.'
                    : esDirecta
                      ? 'Es eliminación directa: no hay grupos y el que pierde queda afuera. El sorteo arma el cuadro; si los equipos no lo llenan, algunos pasan libres a la segunda ronda.'
                      : 'El sorteo reparte al azar los equipos aprobados entre los grupos.'}
                  {' '}Cada partido queda con su día, hora y cancha, dentro de lo que el torneo tiene
                  reservado. Una vez sorteado ya no se pueden aceptar más inscripciones.
                  Queda registrada la fecha y la hora en que se realizó.
                </p>
              </div>

              {equiposAprobados.length < 4 ? (
                <div className="empty-state" style={{ minHeight: 180 }}>
                  <div className="empty-state-icon">🎲</div>
                  <h3>Aún no se puede sortear</h3>
                  <p>Se necesitan al menos 4 equipos aprobados. Hay {equiposAprobados.length}.</p>
                </div>
              ) : !sorteoHecho ? (
                <div className="card" style={{ padding: 24, textAlign: 'center' }}>
                  <p style={{ fontFamily: 'Bebas Neue', fontSize: '1.6rem', color: '#f5f5f5', marginBottom: 4 }}>
                    {equiposAprobados.length} equipos aprobados
                  </p>
                  {esDirecta ? (
                    <p style={{ color: '#888', fontSize: '0.85rem', marginBottom: 18 }}>
                      Cuadro de <strong style={{ color: '#00BCD4' }}>{tamanoCuadro(equiposAprobados.length)} lugares</strong>
                      {' '}· {nombreRonda(tamanoCuadro(equiposAprobados.length) / 2)}
                      {tamanoCuadro(equiposAprobados.length) > equiposAprobados.length &&
                        <> · {tamanoCuadro(equiposAprobados.length) - equiposAprobados.length} pasan libres a la segunda ronda</>}
                      {/* El tercer puesto también es un partido, si se juega */}
                      . Son <strong style={{ color: '#00BCD4' }}>{equiposAprobados.length - 1 + (torneoData.tercerPuesto !== false && equiposAprobados.length >= 4 ? 1 : 0)} partidos</strong> en total.
                    </p>
                  ) : esLiga ? (
                    <p style={{ color: '#888', fontSize: '0.85rem', marginBottom: 18 }}>
                      Son <strong style={{ color: '#00BCD4' }}>{equiposAprobados.length * (equiposAprobados.length - 1) / 2} partidos</strong>:
                      cada equipo juega una vez contra cada uno de los otros.
                    </p>
                  ) : (
                  <p style={{ color: '#888', fontSize: '0.85rem', marginBottom: 18 }}>
                    Se repartirán en <strong style={{ color: '#00BCD4' }}>{gruposElegidos} grupo{gruposElegidos > 1 ? 's' : ''}</strong> de
                    aproximadamente {Math.ceil(equiposAprobados.length / gruposElegidos)} equipos cada uno.
                  </p>
                  )}

                  {/* Con calendario por rondas: avisar ANTES de sortear si esa
                      cantidad de grupos agrega una ronda que no está reservada
                      (por ejemplo cuartos, si se calculó con semifinales) */}
                  {!esLiga && !esDirecta && torneoData.calendarioRondas && (() => {
                    const a = ajustarCalendario(torneoData.calendarioRondas,
                      etapasDelTorneo({ formato: torneoData.formato, equipos: equiposAprobados.length, grupos: gruposElegidos,
                                        tercerPuesto: torneoData.tercerPuesto }), torneoData.horasPorPartido)
                    return a.sinLugar.length ? (
                      <p role="alert" style={{ color: '#f59e0b', fontSize: '0.78rem', lineHeight: 1.5, marginBottom: 12, padding: '10px 12px',
                        background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 8 }}>
                        ⚠ Con {gruposElegidos} grupo{gruposElegidos > 1 ? 's' : ''} quedarían sin horario en el calendario:{' '}
                        {a.sinLugar.map(x => `${x.nombre} (${x.partidos} partido${x.partidos === 1 ? '' : 's'})`).join(', ')}.
                        Elige otra cantidad de grupos o coordina con el complejo un día más.
                      </p>
                    ) : null
                  })()}
                  {!esLiga && !esDirecta && <div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.8rem', color: '#666' }}>Cantidad de grupos:</span>
                    {[1, 2, 4, 8].filter(n => equiposAprobados.length >= n * 2).map(n => (
                      <button key={n} onClick={() => setNumGrupos(n)} style={{
                        padding: '7px 16px', borderRadius: 8, cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 700,
                        background: gruposElegidos === n ? 'rgba(0,188,212,0.18)' : '#1a1a1a',
                        border: '1px solid ' + (gruposElegidos === n ? '#00BCD4' : '#2a2a2a'),
                        color: gruposElegidos === n ? '#00BCD4' : '#666', fontSize: '0.82rem',
                      }}>{n}</button>
                    ))}
                  </div>}

                  <button onClick={() => setConfirmSorteo(true)} className="btn btn-primary"
                    disabled={sorteando}
                    style={{ padding: '13px 30px', fontSize: '0.92rem', justifyContent: 'center',
                             opacity: sorteando ? 0.6 : 1, cursor: sorteando ? 'wait' : 'pointer' }}>
                    {sorteando ? 'Sorteando…' : esLiga ? '🎲 Sortear el fixture' : esDirecta ? '🎲 Sortear el cuadro' : '🎲 Sortear grupos'}
                  </button>
                  <p style={{ color: '#555', fontSize: '0.73rem', marginTop: 12 }}>
                    {esLiga ? 'No hay fase eliminatoria: el campeón es el primero de la tabla.'
                      : esDirecta ? (torneoData.tercerPuesto !== false
                          ? 'El ganador de la final es el campeón; los perdedores de las semifinales juegan el tercer puesto.'
                          : 'El ganador de la final es el campeón. No se juega el tercer puesto: lo comparten los perdedores de las semifinales.')
                      : 'Clasifican los 2 primeros de cada grupo a la fase eliminatoria.'}
                  </p>
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                    <p style={{ color: '#22c55e', fontSize: '0.82rem', fontWeight: 600 }}>
                      ✓ Sorteo realizado{fechaSorteoVista ? ' el ' + fechaSorteoVista : ''}
                    </p>
                    {/* Repetir borra el fixture en la base. Antes solo limpiaba
                        la pantalla: al recargar volvian los mismos grupos, y un
                        segundo sorteo duplicaba todos los partidos. */}
                    {/* Con partidos ya jugados (o el torneo terminado) repetir
                        borraría resultados reales: antes se ofrecía igual */}
                    {torneoData.estado === 'finalizado' || (torneoData.partidos || []).some(p => p.estado === 'finalizado' || p.estado === 'en_vivo') ? (
                      <span style={{ color: '#666', fontSize: '0.76rem' }}>
                        Ya se jugaron partidos: el sorteo no se puede repetir.
                      </span>
                    ) : (
                    <button onClick={() => setConfirmRepetir(true)} style={{ padding: '7px 14px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, color: '#ef4444', fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                      Repetir sorteo
                    </button>
                    )}
                  </div>

                  {esDirecta && (
                    <p style={{ color: '#888', fontSize: '0.8rem', lineHeight: 1.6, marginBottom: 8 }}>
                      Primera ronda: {nombreRonda(tamanoCuadro(equiposAprobados.length) / 2)}.
                      {tamanoCuadro(equiposAprobados.length) > equiposAprobados.length &&
                        ' ' + (tamanoCuadro(equiposAprobados.length) - equiposAprobados.length) + ' equipos pasan libres a la segunda ronda.'}
                      {' '}El cuadro completo se ve en «En Vivo», en la pestaña Eliminatoria.
                    </p>
                  )}
                  {gruposVista && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                    {Object.entries(gruposVista).map(([letra, equipos]) => (
                      <div key={letra} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                        <div style={{ padding: '10px 14px', background: 'rgba(139,0,0,0.15)', borderBottom: '1px solid #2a2a2a' }}>
                          <p style={{ fontFamily: 'Bebas Neue', fontSize: '1.05rem', color: '#f5f5f5' }}>{esLiga ? 'Equipos de la liga' : 'Grupo ' + letra}</p>
                        </div>
                        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {equipos.map((e, i) => (
                            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', background: '#1a1a1a', borderRadius: 8 }}>
                              <span style={{ width: 20, height: 20, borderRadius: 6, background: '#2a2a2a', color: '#666', fontSize: '0.7rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
                              <span style={{ fontSize: '0.83rem', color: '#f5f5f5' }}>{e.nombre}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>}

                  {/* Fixture generado automaticamente */}
                  {fixtureVista.length > 0 && (
                    <div style={{ marginTop: 20 }}>
                      <p style={{ color: '#f59e0b', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                        Fixture generado · {fixtureVista.length} partidos
                      </p>
                      {sinHorarioVista > 0 && (
                        <p style={{ color: '#f59e0b', fontSize: '0.78rem', lineHeight: 1.5, marginBottom: 12, padding: '10px 12px',
                          background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8 }}>
                          ⚠ {sinHorarioVista === 1 ? 'Un partido quedó' : sinHorarioVista + ' partidos quedaron'} sin día ni hora:
                          las horas reservadas para el torneo no alcanzan (cada partido ocupa {torneoData.horasPorPartido > 1 ? torneoData.horasPorPartido + ' horas' : 'una hora'}).
                          {' '}Habla con el complejo para sumar horas, o juégalos al final de una jornada.
                        </p>
                      )}
                      {[...new Set(fixtureVista.map(etiquetaDeTanda))].map(j => (
                        <div key={j} style={{ marginBottom: 12 }}>
                          <p style={{ fontSize: '0.72rem', color: '#666', fontWeight: 600, marginBottom: 6 }}>{j}</p>
                          {fixtureVista.filter(p => etiquetaDeTanda(p) === j).map(p => (
                            <div key={p.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr auto', gap: 10, alignItems: 'center', padding: '9px 14px', marginBottom: 6, background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 10 }}>
                              <span style={{ fontSize: '0.83rem', color: '#f5f5f5', textAlign: 'right' }}>{p.equipo1}</span>
                              <span style={{ fontSize: '0.7rem', color: '#555' }}>vs</span>
                              <span style={{ fontSize: '0.83rem', color: '#f5f5f5' }}>{p.equipo2}</span>
                              <span style={{ fontSize: '0.7rem', color: '#666', whiteSpace: 'nowrap' }}>
                                {[esDirecta ? p.ronda || p.llave : !esLiga && 'G' + p.grupo, p.fecha && p.jornada ? diaConFecha(p.fecha) : null,
                                  p.hora || 'sin hora', p.cancha].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {!esLiga && !esDirecta && gruposVista && <div style={{ marginTop: 18, padding: '12px 16px', background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.22)', borderRadius: 10 }}>
                    <p style={{ color: '#22c55e', fontSize: '0.8rem', marginBottom: 4, fontWeight: 600 }}>
                      Fase eliminatoria: {nombreRonda(Object.keys(gruposVista).length)}
                    </p>
                    <p style={{ color: '#888', fontSize: '0.78rem', lineHeight: 1.6 }}>
                      Clasifican {Object.keys(gruposVista).length * 2} equipos en total. El cuadro se divide en dos
                      lados: el primero de un grupo enfrenta al segundo del grupo emparejado, de modo que los
                      punteros solo pueden encontrarse en la final.
                    </p>
                  </div>}
                </div>
              )}
            </div>
          )}

          {/* Solicitudes */}
          {tabCreador === 'solicitudes' && (
            <div>
              {torneoData.equipos.length === 0 ? (
                <div className="empty-state" style={{ minHeight: 200 }}>
                  <div className="empty-state-icon">📋</div>
                  <h3>Sin solicitudes aún</h3>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {torneoData.equipos.map(eq => {
                    const badge = SOLICITUD_BADGE[eq.estado]
                    return (
                      <div key={eq.id} className="card" style={{ padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          {eq.escudo ? (
                            <div style={{ width: 44, height: 44, borderRadius: 10, overflow: 'hidden', background: '#0f0f0f', flexShrink: 0 }}>
                              <img src={urlPublica(eq.escudo)} alt={'Escudo de ' + eq.nombre}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            </div>
                          ) : (
                            <div style={{ width: 44, height: 44, borderRadius: 10, background: '#8B0000', flexShrink: 0,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: '#fff', fontWeight: 800, fontSize: '1.1rem' }}>
                              {(eq.nombre || '?').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
                              <p style={{ fontWeight: 700, color: '#f5f5f5', fontSize: '0.95rem' }}>{eq.nombre}</p>
                              <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700, color: badge.color, background: `${badge.color}18` }}>{badge.label}</span>
                            </div>
                            <p style={{ fontSize: '0.75rem', color: '#666' }}>
                              👤 Capitán: {eq.capitan}
                              {/* Solo lo ve quien organiza: el teléfono ya no es público */}
                              {eq.telefono && <> • 📞 <a href={'tel:' + eq.telefono} style={{ color: '#00BCD4' }}>{eq.telefono}</a></>}
                              {' '}• {eq.jugadores.length} jugadores
                            </p>
                            {/* Cubrio la inscripcion con puntos: no va a haber
                                comprobante que revisar, y esta bien */}
                            {eq.codigoCanje && (
                              <p style={{ fontSize: '0.72rem', color: '#22c55e', marginTop: 3 }}>
                                ✓ Inscripción cubierta con puntos · {eq.codigoCanje}
                              </p>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          {eq.comprobante && (
                            <button onClick={() => setModalComprobante(eq)} style={{ padding: '7px 14px', background: 'rgba(0,188,212,0.1)', border: '1px solid rgba(0,188,212,0.3)', borderRadius: 8, color: '#00BCD4', fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 600 }}>
                              🧾 Comprobante
                            </button>
                          )}
                          {eq.estado === 'apartado' && (
                            <span style={{ fontSize: '0.74rem', color: '#00BCD4', alignSelf: 'center' }}>
                              💳 Está pagando{minutosParaPagar(eq) ? ' · le quedan ' + minutosParaPagar(eq) + ' min' : ''}. Cuando suba el comprobante lo puedes aprobar.
                            </span>
                          )}
                          {eq.estado === 'vencido' && (
                            <span style={{ fontSize: '0.74rem', color: eq.comprobante ? '#f59e0b' : '#9a9a9a', alignSelf: 'center' }}>
                              {eq.comprobante
                                ? '💸 Pagó fuera de tiempo y ya no había cupo: devuélvele Bs. ' + montoBs(torneoData.precio)
                                : '⌛ No pagó en los 15 minutos: su cupo se liberó'}
                            </span>
                          )}
                          {eq.estado === 'pendiente' && faltaPago(eq) && (
                            <span style={{ fontSize: '0.74rem', color: '#f59e0b', alignSelf: 'center' }}>⏳ Aún no subió el comprobante</span>
                          )}
                          {eq.estado === 'pendiente' && (
                            <>
                              {/* Con los aprobados ya completos la base no deja aprobar
                                  otro (pasaba con inscripciones anteriores a la 070):
                                  en vez del error, se dice qué hacer */}
                              {equiposAprobados.length >= Number(torneoData.maxEquipos || Infinity) ? (
                                <span style={{ fontSize: '0.74rem', color: '#f59e0b' }}>Cupos completos: recházalo y devuelve la cuota</span>
                              ) : (
                              <button onClick={() => faltaPago(eq) ? setSinPago(eq) : aprobarEquipo(eq.id)} style={{ padding: '7px 14px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)', borderRadius: 8, color: '#22c55e', fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 600 }}>✓ Aprobar</button>
                              )}
                              <button onClick={() => setPorRechazar(eq)} style={{ padding: '7px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, color: '#ef4444', fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 600 }}>✗ Rechazar</button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Habilitación pre-partido */}
          {tabCreador === 'habilitacion' && (
            <div>
              {!partidoHabilitacion ? (
                /* Paso 1: seleccionar partido */
                <div>
                  <p style={{ color: '#666', fontSize: '0.85rem', marginBottom: 16 }}>
                    Selecciona el partido para habilitar los jugadores antes de que inicie.
                  </p>
                  {torneoData.estado === 'finalizado' ? (
                    // Un torneo cerrado no tiene a quién habilitar: antes
                    // listaba partidos que quedaron «En Vivo» o «Programado»
                    <div className="empty-state" style={{ minHeight: 200 }}>
                      <div className="empty-state-icon">🏆</div>
                      <h3>El torneo ya terminó</h3>
                      <p>No quedan partidos por habilitar.</p>
                    </div>
                  ) : torneoData.partidos.filter(p => p.estado === 'programado' || p.estado === 'en_vivo').length === 0 ? (
                    <div className="empty-state" style={{ minHeight: 200 }}>
                      <div className="empty-state-icon">📋</div>
                      <h3>Sin partidos pendientes</h3>
                      <p>No hay partidos programados para habilitar</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {torneoData.partidos.filter(p => p.estado === 'programado' || p.estado === 'en_vivo').map(p => {
                        const eq1 = torneoData.equipos.find(e => e.id === p.equipo1_id)
                        const eq2 = torneoData.equipos.find(e => e.id === p.equipo2_id)
                        // Los suspendidos no cuentan como habilitados: decía 7/7 con
                        // un jugador que cumplía suspensión por 2 amarillas
                        const fuera = (eq) => new Set(eq ? suspensionesPara(p, torneoData.partidos, eq.id).map(x => String(x.jugador_id)) : [])
                        const sus1 = fuera(eq1), sus2 = fuera(eq2)
                        const hab1 = eq1 ? eq1.jugadores.filter(j => j.habilitado && !sus1.has(String(j.id))).length : 0
                        const tot1 = eq1 ? eq1.jugadores.length : 0
                        const hab2 = eq2 ? eq2.jugadores.filter(j => j.habilitado && !sus2.has(String(j.id))).length : 0
                        const tot2 = eq2 ? eq2.jugadores.length : 0
                        return (
                          <div key={p.id} className="card" style={{ padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                                <span style={{ fontFamily: 'Bebas Neue', fontSize: '1rem', color: '#f5f5f5' }}>{p.equipo1} vs {p.equipo2}</span>
                                <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.68rem', fontWeight: 700,
                                  background: p.estado === 'programado' ? 'rgba(100,100,100,0.12)' : 'rgba(239,68,68,0.12)',
                                  color: p.estado === 'programado' ? '#666' : '#ef4444',
                                }}>{p.estado === 'programado' ? '🕐 Programado' : '🔴 En Vivo'}</span>
                              </div>
                              <p style={{ fontSize: '0.75rem', color: '#555' }}>
                                {p.fecha ? '📅 ' + diaConFecha(p.fecha) + ' • ' : ''}🕐 {p.hora || 'sin hora asignada'}{p.cancha && <> • 📍 {p.cancha}</>}
                              </p>
                              <div style={{ display: 'flex', gap: 16, marginTop: 6 }}>
                                <span style={{ fontSize: '0.72rem', color: hab1 === tot1 && tot1 > 0 ? '#22c55e' : '#f59e0b' }}>
                                  {p.equipo1}: {hab1}/{tot1} habilitados{sus1.size > 0 && ` · ${sus1.size} suspendido${sus1.size > 1 ? 's' : ''}`}
                                </span>
                                <span style={{ fontSize: '0.72rem', color: hab2 === tot2 && tot2 > 0 ? '#22c55e' : '#f59e0b' }}>
                                  {p.equipo2}: {hab2}/{tot2} habilitados{sus2.size > 0 && ` · ${sus2.size} suspendido${sus2.size > 1 ? 's' : ''}`}
                                </span>
                              </div>
                            </div>
                            <button onClick={() => setPartidoHabilitacion(p.id)} style={{ padding: '10px 18px', background: 'rgba(139,0,0,0.15)', border: '1px solid rgba(139,0,0,0.4)', borderRadius: 10, color: '#ff6b6b', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'Outfit' }}>
                              ✅ Habilitar jugadores →
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : partHab ? (
                /* Paso 2: habilitar jugadores del partido seleccionado */
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <div>
                      <button onClick={() => setPartidoHabilitacion(null)} style={{ color: '#00BCD4', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', marginBottom: 4 }}>
                        ← Volver a partidos
                      </button>
                      <h3 style={{ fontFamily: 'Bebas Neue', fontSize: '1.2rem', color: '#f5f5f5' }}>
                        {partHab.equipo1} vs {partHab.equipo2} — {partHab.hora}
                      </h3>
                      <p style={{ fontSize: '0.75rem', color: '#555', lineHeight: 1.6 }}>
                        Marca quiénes vinieron. Solo los marcados con ✓ pueden registrar
                        goles y tarjetas. Si alguien llega tarde, entra aquí y márcalo:
                        se puede con el partido ya empezado.
                      </p>
                    </div>
                    {partHab.estado === 'programado' && (
                      <button onClick={() => iniciarPartidoDesdeHabilitacion(partHab.id)} style={{ padding: '12px 22px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: 12, color: '#ef4444', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', fontFamily: 'Outfit', whiteSpace: 'nowrap' }}>
                        🔴 Iniciar Partido
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    {equiposPartidoHab.map(eq => (
                      <div key={eq.id} className="card" style={{ padding: 18 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                          <p style={{ fontFamily: 'Bebas Neue', fontSize: '1.1rem', color: '#f5f5f5' }}>{eq.nombre}</p>
                          <span style={{ fontSize: '0.72rem', color: '#555' }}>
                            {/* El suspendido no cuenta como presente aunque
                                tenga el visto: no puede jugar este partido */}
                            {eq.jugadores.filter(j => j.habilitado &&
                              !suspendidosDelEquipo(eq.id).includes(String(j.id))).length}/{eq.jugadores.length} presentes
                          </span>
                        </div>
                        {eq.jugadores.length === 0 ? (
                          <p style={{ color: '#555', fontSize: '0.82rem' }}>Sin jugadores registrados</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {eq.jugadores.map(j => {
                              // Ni el expulsado en la fecha anterior ni el que
                              // llego a dos amarillas se pueden habilitar
                              const castigo = suspensionesDelEquipo(eq.id)
                                .find(x => String(x.jugador_id) === String(j.id))
                              const suspendido = Boolean(castigo)
                              return (
                              <div key={j.id} style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                padding: '10px 12px', borderRadius: 10, transition: 'all 0.15s',
                                background: suspendido ? 'rgba(239,68,68,0.10)'
                                          : j.habilitado ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.05)',
                                border: suspendido ? '1px solid rgba(239,68,68,0.45)'
                                      : j.habilitado ? '1px solid rgba(34,197,94,0.2)' : '1px solid rgba(239,68,68,0.12)',
                                opacity: suspendido ? 0.75 : 1,
                              }}>
                                <div>
                                  <p style={{ fontSize: '0.88rem', color: suspendido ? '#ef4444' : j.habilitado ? '#f5f5f5' : '#555', fontWeight: 600 }}>
                                    {j.dorsal != null && <span style={{ color: '#666', marginRight: 5 }}>#{j.dorsal}</span>}
                                    {j.nombre}
                                  </p>
                                  <p style={{ fontSize: '0.7rem', color: suspendido ? '#ef4444' : '#555', marginTop: 2 }}>
                                    {castigo
                                      ? (castigo.motivo === 'roja' ? '🟥 ' : '🟨🟨 ') + castigo.detalle
                                      : j.posicion}
                                  </p>
                                </div>
                                <button
                                  onClick={() => { if (!suspendido) toggleHabilitado(eq.id, j.id) }}
                                  disabled={suspendido}
                                  title={castigo ? 'No se puede habilitar: ' + castigo.detalle : undefined}
                                  style={{
                                    width: 40, height: 40, borderRadius: '50%', border: 'none',
                                    cursor: suspendido ? 'not-allowed' : 'pointer',
                                    fontSize: '1.1rem', fontWeight: 700, transition: 'all 0.15s',
                                    background: suspendido ? 'rgba(239,68,68,0.25)'
                                              : j.habilitado ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.15)',
                                    color: suspendido ? '#ef4444' : j.habilitado ? '#22c55e' : '#ef4444',
                                  }}>
                                  {suspendido ? '🔒' : j.habilitado ? '✓' : '✗'}
                                </button>
                              </div>
                            )})}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}

        </div>
      )}


      {/* ══ MODAL: ¿Rechazar este equipo? ══ */}
      {porRechazar && (
        <div className="modal-overlay" onClick={() => setPorRechazar(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <h2 className="modal-title" style={{ marginBottom: 10 }}>¿Rechazar a «{porRechazar.nombre}»?</h2>
            <p style={{ color: '#b0b0b0', fontSize: '0.86rem', lineHeight: 1.6, marginBottom: 6 }}>
              Su lugar queda libre para otro equipo y a su capitán le llega un aviso. No se puede deshacer:
              si fue un error, el equipo tendría que inscribirse de nuevo.
            </p>
            {Number(torneoData.precio) > 0 && porRechazar.comprobante && (
              <p style={{ color: '#f59e0b', fontSize: '0.82rem', lineHeight: 1.6, marginBottom: 6 }}>
                Ya subió su comprobante: la devolución de la inscripción la coordinas con el capitán.
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
              <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setPorRechazar(null)}>Cancelar</button>
              <button className="btn" style={{ flex: 1, justifyContent: 'center', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#ef4444' }}
                onClick={() => { rechazarEquipo(porRechazar.id); setPorRechazar(null) }}>✗ Sí, rechazar</button>
            </div>
          </div>
        </div>
      )}

      {/* ══ MODAL: ¿Aprobar sin comprobante? ══ */}
      {sinPago && (
        <div className="modal-overlay" onClick={() => setSinPago(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <h2 className="modal-title" style={{ marginBottom: 10 }}>¿Aprobar a «{sinPago.nombre}» sin comprobante?</h2>
            <p style={{ color: '#b0b0b0', fontSize: '0.86rem', lineHeight: 1.6 }}>
              La inscripción cuesta Bs. {montoBs(torneoData.precio)} y el equipo todavía no subió la foto del pago.
              Apruébalo solo si ya te pagó por otro medio (por ejemplo, en efectivo en el complejo).
            </p>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setSinPago(null)}>Esperar el comprobante</button>
              <button className="btn" style={{ flex: 1, justifyContent: 'center', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)', color: '#22c55e' }}
                onClick={() => { aprobarEquipo(sinPago.id); setSinPago(null) }}>✓ Ya me pagó, aprobar</button>
            </div>
          </div>
        </div>
      )}

      {/* ══ MODAL: ¿Sortear ahora? ══ */}
      {confirmSorteo && (
        <div className="modal-overlay" onClick={() => setConfirmSorteo(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h2 className="modal-title" style={{ marginBottom: 10 }}>
              ¿Sortear {esLiga ? 'el fixture' : esDirecta ? 'el cuadro' : 'los grupos'} ahora?
            </h2>
            <p style={{ color: '#b0b0b0', fontSize: '0.86rem', lineHeight: 1.6 }}>
              Se arma con los {equiposAprobados.length} equipos aprobados y cada partido queda con su día y hora.
              Desde ese momento <strong style={{ color: '#f5f5f5' }}>ya no se aceptan más inscripciones</strong>
              {equiposPorAprobar(torneoData).length > 0
                ? ' y los ' + equiposPorAprobar(torneoData).length + ' equipos que esperan aprobación quedan afuera'
                : ''}. No se puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setConfirmSorteo(false)}>Cancelar</button>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => { setConfirmSorteo(false); realizarSorteo() }}>🎲 Sí, sortear</button>
            </div>
          </div>
        </div>
      )}

      {/* ══ MODAL: Comprobante ══ */}
      {modalComprobante && (
        <div className="modal-overlay" onClick={() => setModalComprobante(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 className="modal-title">🧾 Comprobante de Pago</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setModalComprobante(null)}>✕</button>
            </div>
            <p style={{ color: '#888', fontSize: '0.82rem', marginBottom: 14 }}>Equipo: <strong style={{ color: '#f5f5f5' }}>{modalComprobante.nombre}</strong></p>
            <VisorComprobante ruta={modalComprobante.comprobante} alto={220} />
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => { setPorRechazar(modalComprobante); setModalComprobante(null) }}
                style={{ flex: 1, padding: '12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, color: '#ef4444', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 700 }}>
                ✗ Rechazar
              </button>
              <button onClick={() => { aprobarEquipo(modalComprobante.id); setModalComprobante(null) }}
                style={{ flex: 1, padding: '12px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)', borderRadius: 10, color: '#22c55e', cursor: 'pointer', fontFamily: 'Outfit', fontWeight: 700 }}>
                ✓ Aprobar Equipo
              </button>
            </div>
          </div>
        </div>
      )}

      <Confirmar
        abierto={confirmRepetir}
        titulo="¿Rehacer el sorteo?"
        detalle="Se borran los grupos y todo el fixture, y el torneo vuelve a quedar en inscripciones. Solo se puede mientras no se haya jugado ningún partido."
        textoSi="Sí, rehacerlo"
        trabajando={sorteando}
        onSi={repetirSorteo}
        onNo={() => setConfirmRepetir(false)} />

    </Layout>
  )
}
