import { errorEnNombreDeAlgo, esMonto } from '../../lib/validaciones'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useActualizarSolo } from '../../lib/useActualizarSolo'
import Layout from '../../components/layout/Layout'
import AvisoFaltantes from '../../components/AvisoFaltantes'
import VisorComprobante from '../../components/VisorComprobante'
import LogoTorneo, { CampoLogoTorneo, revisarLogo } from '../../components/LogoTorneo'
import { propsCampo, MensajeCampo, irAlPrimerError } from '../../components/Validacion'
import {
  torneosDelComplejo, solicitudesDeCancha, conteoEquipos, solicitudesPendientes,
  ESTADO_TORNEO, estadoDeTorneo, ESTADO_SOLICITUD, equiposAprobados, canchasDeEmpresa, torneoPorId,
  TORNEOS, EMPRESAS, SESION, USUARIO_ACTUAL, yaTermino, seJuegaAhora,
  deportesConCancha,
} from '../../lib/datos'
import { guardarLogoTorneo } from '../../lib/guardar'
import { resolverSolicitudCancha, registrarEnBitacora, guardarTorneo,
         guardarQRTorneo } from '../../lib/guardar'
import { jornadasDelTorneo, horarioDeJuego } from '../../lib/jornadas'
import CalendarioPorRondas, { problemasDelCalendario, VerCalendario } from '../../components/CalendarioPorRondas'
import { horasSugeridasPorPartido } from '../../lib/calendario'
import CampoFecha from '../../components/CampoFecha'
import { hoyBolivia, fechaCorta, nombreDia, diasLegibles, noAntesDe } from '../../lib/fecha'
import { subirPublico, revisarArchivo, TIPOS_IMAGEN, urlPublica } from '../../lib/archivos'
import { DEPORTE_CONFIG, jugadoresDeLaCancha, reglasParaLaCancha } from '../../lib/deportes'
import { campeonDe } from '../../lib/podio'
import { notaDeSets } from '../../lib/torneo'
import { montoBs } from '../../lib/dinero'


export default function GestionTorneos() {
  const navigate = useNavigate()

  const [showModal, setShowModal] = useState(false)
  const [tab, setTab]             = useState('mios')
  const [solicitudes, setSolic]   = useState(solicitudesDeCancha(SESION.empresaId))
  const [rechazando, setRechaz]   = useState(null)
  const [motivo, setMotivo]       = useState('')
  const [aviso, setAviso]         = useState(null)

  const canchas = canchasDeEmpresa(SESION.empresaId)

  // Solo los deportes que este complejo ofrece. Antes la lista tenia los cinco
  // fijos, asi que un complejo de wally podia crear un torneo de basquet sin
  // tener donde jugarlo.
  const empresa  = EMPRESAS.find(e => e.id === SESION.empresaId)
  // Y de esos, los que tienen una cancha habilitada donde jugarse.
  const conCancha = empresa ? deportesConCancha(empresa.id) : []
  const deportes = (conCancha.length ? conCancha : empresa?.deportes?.length ? empresa.deportes : ['Fútbol'])
    .filter(d => DEPORTE_CONFIG[d])

  const avisar = (txt) => { setAviso(txt); setTimeout(() => setAviso(null), 3500) }

  /**
   * Elegir el deporte precarga como se juega: cuantos entran a la cancha,
   * cuantos se pueden anotar, que formatos tienen sentido.
   *
   * Es la misma configuracion que usa el formulario del cliente, para que un
   * torneo de futbol salga igual lo arme quien lo arme.
   */
  const elegirDeporte = (dep) => {
    const c = DEPORTE_CONFIG[dep]
    setForm(f => {
      // La cancha elegida tiene que ser de ese deporte; si hay una sola, va esa
      const deEse = canchas.filter(x => x.deporte === dep)
      const cancha = deEse.some(x => x.nombre === f.cancha) ? f.cancha : (deEse.length === 1 ? deEse[0].nombre : '')
      const j = jugadoresDeLaCancha(dep, deEse.find(x => x.nombre === cancha))
      return {
        ...f,
        deporte: dep,
        formato: c?.formatos?.includes(f.formato) ? f.formato : (c?.formatos?.[0] || f.formato),
        jugadores:    String(j.titulares),
        jugadoresMin: String(j.titulares),
        jugadoresMax: String(j.titulares + j.suplentes),
        puntosPorSet:  String(c?.puntosPorSet  ?? ''),
        setsParaGanar: String(c?.setsParaGanar ?? ''),
        cancha,
        reglas: reglasParaLaCancha([...(c?.reglasBase || [])], dep, j.titulares),
      }
    })
  }

  const hoy = () => fechaCorta(hoyBolivia())

  /**
   * Escribe en el torneo real: recién ahi los equipos pueden inscribirse.
   * Se guarda primero en la base; si falla, la pantalla no miente.
   */
  const resolverSolicitud = async (t, cambio) => {
    // Se conserva lo que se pidio (cancha, horario, costo, comprobante): antes
    // se reemplazaba todo y al aprobar la tarjeta quedaba con «—».
    const solicitud = { ...(t.solicitud || {}), ...cambio }
    const g = await resolverSolicitudCancha(t.id, solicitud.estado, solicitud.motivo)
    if (g.error) { avisar('No se guardó el cambio. ' + g.error); return false }

    const real = torneoPorId(t.id)
    if (real) real.solicitud = solicitud
    setSolic(prev => prev.map(x => x.id === t.id ? { ...x, solicitud } : x))
    registrarEnBitacora({
      tipo: 'torneo',
      accion: solicitud.estado === 'aprobada' ? 'Aprobó la cancha de un torneo' : 'Rechazó la cancha de un torneo',
      detalle: t.nombre + (solicitud.motivo ? ' · ' + solicitud.motivo : ''),
    })
    return true
  }

  const aprobar = async (t) => {
    const ok = await resolverSolicitud(t, { estado: 'aprobada', fecha: hoy(), resueltaPor: USUARIO_ACTUAL.nombre, motivo: null })
    if (ok) avisar('Cancha aprobada para "' + t.nombre + '". Los equipos ya pueden inscribirse.')
  }

  const rechazar = async () => {
    const ok = await resolverSolicitud(rechazando, { estado: 'rechazada', fecha: hoy(), resueltaPor: USUARIO_ACTUAL.nombre, motivo })
    if (!ok) return
    avisar('Solicitud de "' + rechazando.nombre + '" rechazada. El organizador verá el motivo.')
    setRechaz(null)
    setMotivo('')
  }

  // Una solicitud cuyas fechas ya pasaron no está «por revisar»: ya no se
  // puede jugar. Antes contaba y seguía ofreciendo «Aprobar la cancha».
  const vencida = (t) => (t.solicitud?.estado || 'pendiente') === 'pendiente' && yaTermino(t)
  const pendientes = solicitudes.filter(s => s.solicitud?.estado === 'pendiente' && !vencida(s))
  // Las que esperan respuesta van primero; después, la más reciente arriba
  // (la que se acababa de aprobar se iba al final, debajo de las de noviembre)
  const solicitudesEnOrden = [...solicitudes].sort((a, b) =>
    ((pendientes.includes(b) ? 1 : 0) - (pendientes.includes(a) ? 1 : 0)) ||
    String(b.creadoEl || '').localeCompare(String(a.creadoEl || '')))

  // ── Formulario de torneo propio del complejo ──────────────────────────
  const EMOJI = { 'Fútbol': '⚽', 'Wally': '🏐', 'Básquetbol': '🏀', 'Voleibol': '🏐', 'Pádel': '🏓' }
  // Se empieza por un deporte que tenga cancha, y con esa cancha elegida
  const primerDeporte = deportes.find(d => canchas.some(c => c.deporte === d)) || deportes[0] || 'Fútbol'
  const cfgPrimero    = DEPORTE_CONFIG[primerDeporte]
  const jugPrimero    = jugadoresDeLaCancha(primerDeporte, canchas.find(c => c.deporte === primerDeporte))

  const FORM_VACIO = {
    nombre: '', deporte: primerDeporte, cancha: canchas.find(c => c.deporte === primerDeporte)?.nombre || '',
    formato: cfgPrimero?.formatos?.[0] || 'Grupos + Eliminación',
    inicio: '', limite: '',
    maxEquipos: '8',
    jugadores: String(jugPrimero.titulares),
    // Cuantos hay que anotar para que la inscripcion valga, y cuantos como
    // tope. No es lo mismo que cuantos juegan en cancha: se anotan suplentes.
    jugadoresMin: String(jugPrimero.titulares),
    jugadoresMax: String(jugPrimero.titulares + jugPrimero.suplentes),
    puntosPorSet:  String(cfgPrimero?.puntosPorSet  ?? ''),
    setsParaGanar: String(cfgPrimero?.setsParaGanar ?? ''),
    precio: '', descripcion: '',
    premio1: '', premio2: '', premio3: '',
    // Las reglas, como en el torneo de un cliente: antes el complejo no podía
    // escribirlas y su torneo decía «el organizador no cargó reglas» (13/12/2026)
    reglas: reglasParaLaCancha([...(cfgPrimero?.reglasBase || [])], primerDeporte, jugPrimero.titulares),
    nuevaRegla: '',
    // Calendario por rondas (src/lib/calendario.js): qué días de la semana,
    // a qué hora empiezan y cuánto dura cada partido. Las fechas de cada
    // etapa y la de fin salen del calendario.
    dias: [], horaInicio: '09:00', horaFin: '13:00',
    horasPorPartido: horasSugeridasPorPartido(primerDeporte, jugPrimero.titulares),
    // Si se juega el partido por el tercer puesto (migraciones/068)
    tercerPuesto: true,
  }
  const [form, setForm]       = useState(FORM_VACIO)
  const [errores, setErrores] = useState({})
  const [qr, setQr]           = useState(null)        // el archivo elegido
  const [errorQR, setErrorQR] = useState(null)
  // El logo del torneo (opcional, migraciones/081)
  const [logo, setLogo]       = useState(null)
  const [errorLogo, setErrorLogo] = useState(null)
  const [creando, setCreando] = useState(false)
  const [errorCrear, setErrorCrear] = useState(null)
  const [misTorneos, setMis]  = useState(torneosDelComplejo(SESION.empresaId))
  const [viendoPago, setViendoPago] = useState(null)  // solicitud con el comprobante abierto
  // Lo que cambia otra persona (el empleado termina un partido o el torneo
  // desde su teléfono) se ve sin recargar: antes quedaba «En curso» hasta F5
  useActualizarSolo(() => {
    setMis(torneosDelComplejo(SESION.empresaId))
    setSolic(solicitudesDeCancha(SESION.empresaId))
  }, { alEntrar: true })

  const set = (campo) => (e) => {
    const valor = e.target.value
    // Al elegir la cancha se proponen los jugadores de esa cancha (Fútbol 5 ≠ 11)
    if (campo === 'cancha') {
      const j = jugadoresDeLaCancha(form.deporte, canchas.find(c => c.nombre === valor))
      setForm(f => ({ ...f, cancha: valor, jugadores: String(j.titulares),
        jugadoresMin: String(j.titulares), jugadoresMax: String(j.titulares + j.suplentes),
        reglas: reglasParaLaCancha(f.reglas || [], f.deporte, j.titulares),
        horasPorPartido: horasSugeridasPorPartido(f.deporte, j.titulares) }))
      setErrores(er => ({ ...er, cancha: null }))
      return
    }
    setForm(f => ({ ...f, [campo]: valor }))
    setErrores(er => ({ ...er, [campo]: null }))
  }

  // Los días de juego de cada etapa con sus horas (CalendarioPorRondas)
  const [calendario, setCalendario] = useState([])
  const cambiarCampo = (campo, valor) => {
    setForm(f => ({ ...f, [campo]: valor }))
    setErrores(er => ({ ...er, [campo]: null, calendario: null }))
  }
  const atiende = horarioDeJuego(empresa, canchas.find(c => c.nombre === form.cancha))

  const abrirCrear = () => {
    setForm(FORM_VACIO); setErrores({}); setQr(null); setLogo(null); setErrorLogo(null)
    setErrorQR(null); setErrorCrear(null); setShowModal(true)
  }


  const elegirQR = (archivo) => {
    if (!archivo) return
    const aviso = revisarArchivo(archivo, { tipos: TIPOS_IMAGEN, limite: 5 * 1024 * 1024 })
    if (aviso) { setErrorQR(aviso); return }
    setErrorQR(null); setQr(archivo)
  }

  const fechaLegible = (iso) => {
    if (!iso) return ''
    const [a, m, d] = iso.split('-')
    return d + ' ' + ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][Number(m) - 1]
  }

  /** Fechas coherentes, cupo par y mayor a 3, precio no negativo. */
  const validarTorneo = () => {
    const e = {}
    const hoy = hoyBolivia()
    if (!form.nombre.trim()) e.nombre = 'Escribe el nombre del torneo, por ejemplo «Copa Sport Center 2026».'
    else if (errorEnNombreDeAlgo(form.nombre, { minimo: 4 })) e.nombre = errorEnNombreDeAlgo(form.nombre, { minimo: 4 })
    else if (TORNEOS.some(t => t.nombre.toLowerCase() === form.nombre.trim().toLowerCase()))
      e.nombre = `Ya existe un torneo llamado «${form.nombre.trim()}». Usa otro nombre.`

    if (!form.cancha) e.cancha = 'Elige la cancha donde se jugará el torneo.'
    if (!form.limite) e.limite = 'Elige la fecha límite para inscribir equipos.'
    else if (form.limite < hoy) e.limite = 'La fecha límite de inscripción ya pasó. Elige una fecha desde hoy.'
    else if (form.inicio && form.limite > form.inicio) e.limite = 'La inscripción debe cerrar antes de que empiece el torneo.'
    if (!form.inicio) e.inicio = 'Elige la fecha en que empieza el torneo.'
    else if (form.inicio < hoy) e.inicio = 'La fecha de inicio ya pasó. Elige una fecha desde hoy.'

    const max = Number(form.maxEquipos)
    if (!form.maxEquipos) e.maxEquipos = 'Escribe cuántos equipos pueden participar.'
    else if (!Number.isInteger(max) || max < 4) e.maxEquipos = 'Se necesitan al menos 4 equipos para jugar grupos y eliminatoria.'
    else if (max % 2 !== 0) e.maxEquipos = `Usa un número par de equipos (${max - 1} o ${max + 1}) para poder armar los cruces.`
    else if (max > 64) e.maxEquipos = 'El máximo es 64 equipos por torneo.'

    const jug = Number(form.jugadores)
    if (!form.jugadores || jug < 1) e.jugadores = 'Escribe cuántos jugadores de cada equipo juegan en la cancha.'

    if (form.precio !== '' && !esMonto(form.precio)) e.precio = 'La inscripción debe ser un número desde 0, con dos decimales como máximo. Usa 0 si es gratis.'

    const minJ = Number(form.jugadoresMin)
    const maxJ = Number(form.jugadoresMax)
    if (!form.jugadoresMin || minJ < 1) e.jugadoresMin = 'Escribe el mínimo de jugadores que debe inscribir cada equipo.'
    else if (jug && minJ < jug) e.jugadoresMin = `El mínimo no puede ser menor que los que juegan en la cancha (${jug}).`
    if (!form.jugadoresMax || maxJ < 1) e.jugadoresMax = 'Escribe el máximo de jugadores que puede inscribir cada equipo.'
    else if (minJ && maxJ < minJ)       e.jugadoresMax = `El máximo no puede ser menor que el mínimo (${minJ}).`

    if (form.inicio && !e.inicio) {
      if (!calendario.length) e.calendario = 'Con ese horario no entra ningún partido. Amplía el horario de juego (desde y hasta).'
      else {
        const { primero } = problemasDelCalendario({ filas: calendario, empresaId: SESION.empresaId,
          cancha: canchas.find(c => c.nombre === form.cancha), atiende, inscripcionHasta: form.limite })
        if (primero) e.calendario = 'Revisa el calendario: ' + primero
      }
    }
    if (!form.premio1.trim()) e.premio1 = 'Escribe al menos el premio del primer lugar, por ejemplo «Trofeo + Bs. 500».'
    return e
  }

  /**
   * Antes esto solo empujaba el torneo a la lista en memoria con
   * id: Date.now(). Se veia publicado hasta que se recargaba la pagina y
   * desaparecia: nunca habia llegado a la base.
   */
  const crearTorneo = async () => {
    const e = validarTorneo()
    setErrores(e)
    if (Object.keys(e).length > 0) { irAlPrimerError(e); return }

    const empresa = EMPRESAS.find(x => x.id === SESION.empresaId)
    const cancha  = canchas.find(c => c.nombre === form.cancha)

    setCreando(true); setErrorCrear(null); setErrorQR(null)
    const g = await guardarTorneo({
      empresaId: SESION.empresaId, canchaId: cancha?.id, creadorTipo: 'complejo',
      nombre: form.nombre.trim(), emoji: EMOJI[form.deporte] || '🏆',
      deporte: form.deporte,
      descripcion: form.descripcion.trim() || null,
      formato: form.formato,
      maxEquipos: form.maxEquipos, jugadoresPorEquipo: form.jugadores,
      jugadoresMin: form.jugadoresMin, jugadoresMax: form.jugadoresMax,
      puntosPorSet: form.puntosPorSet, setsParaGanar: form.setsParaGanar,
      suplentes: 2, precio: form.precio,
      premios: { primero: form.premio1.trim(), segundo: form.premio2.trim(), tercero: form.premio3.trim() },
      reglas: form.reglas,
      dias: form.dias, horaInicio: form.horaInicio,
      precioHora: cancha?.precio,
      calendario, horasPorPartido: form.horasPorPartido, tercerPuesto: form.tercerPuesto,
      fechaInicio: form.inicio, inscripcionHasta: form.limite,
    })
    if (g.error) { setCreando(false); setErrorCrear(g.error); return }

    // El QR va despues porque su ruta lleva el id del torneo.
    //
    // Si el complejo no subio uno para este torneo, se usa el que ya tiene
    // cargado en Mi cuenta: es el mismo con el que cobra las reservas y no
    // tiene por que volver a subirlo.
    let rutaQR = null
    if (qr) {
      const sub = await subirPublico({ carpeta: 'torneos/' + g.torneo.id, archivo: qr })
      if (sub.error) setErrorQR('El torneo quedó creado, pero el QR no se subió: ' + sub.error)
      else {
        rutaQR = sub.ruta
        await guardarQRTorneo({ torneoId: g.torneo.id, qrPago: rutaQR })
      }
    } else if (empresa?.qrPago) {
      rutaQR = empresa.qrPago
      await guardarQRTorneo({ torneoId: g.torneo.id, qrPago: rutaQR })
    }
    // El logo, igual que el QR: su carpeta lleva el id del torneo
    let rutaLogo = null
    let faltoLogo = null
    if (logo) {
      const sub = await subirPublico({ carpeta: 'torneos/' + g.torneo.id, archivo: logo })
      if (sub.error) faltoLogo = sub.error
      else {
        rutaLogo = sub.ruta
        await guardarLogoTorneo({ torneoId: g.torneo.id, logo: rutaLogo })
      }
    }
    setCreando(false)

    const nuevo = {
      id: g.torneo.id, qrPago: rutaQR, logo: rutaLogo,
      creador_id: SESION.usuarioId, creador: empresa.nombre, creador_tipo: 'complejo',
      nombre: form.nombre.trim(), emoji: EMOJI[form.deporte] || '🏆',
      deporte: form.deporte, deporteKey: form.deporte,
      empresa_id: SESION.empresaId, empresa: empresa.nombre, cancha: form.cancha,
      fechaInicio: fechaLegible(calendario[0]?.fecha || form.inicio),
      fechaFin: fechaLegible(calendario[calendario.length - 1]?.fecha || form.inicio),
      fechaInicioISO: calendario[0]?.fecha || form.inicio,
      fechaFinISO: calendario[calendario.length - 1]?.fecha || form.inicio,
      calendarioRondas: calendario, horasPorPartido: form.horasPorPartido, tercerPuesto: form.tercerPuesto,
      inscripcionHasta: fechaLegible(form.limite),
      precio: Number(form.precio) || 0, estado: 'inscripciones',
      premios: { primero: form.premio1.trim(), segundo: form.premio2.trim(), tercero: form.premio3.trim() },
      desc: form.descripcion.trim() || 'Torneo organizado por ' + empresa.nombre + '.',
      formato: form.formato, jugadoresPorEquipo: Number(form.jugadores), suplentes: 2,
      maxEquipos: Number(form.maxEquipos), clasificanPorGrupo: 2,
      jugadoresMin: Number(form.jugadoresMin), jugadoresMax: Number(form.jugadoresMax),
      puntosPorSet: Number(form.puntosPorSet) || null,
      setsParaGanar: Number(form.setsParaGanar) || null,
      tieneAmarillas: form.deporte === 'Fútbol', tieneRojas: form.deporte === 'Fútbol',
      tieneGoles: form.deporte === 'Fútbol',
      reglas: form.reglas, calendario: [],
      horarios: g.torneo?.horarios || '',
      // Lo organiza el complejo, asi que no hay a quien pedirle la cancha:
      // la solicitud nace aprobada y las jornadas ya quedan ocupadas
      solicitud: { estado: 'aprobada', fecha: fechaLegible(hoyBolivia()),
                   resueltaPor: USUARIO_ACTUAL.nombre, motivo: null,
                   cancha: form.cancha, cancha_id: cancha?.id, dias: form.dias,
                   horaInicio: form.horaInicio,
                   horaFin: calendario.reduce((m, f) => f.horaFin > m ? f.horaFin : m, form.horaInicio),
                   costoTotal: g.costo?.total ?? 0 },
      grupos: null, equipos: [], partidos: [],
    }
    nuevo.creadoEl = new Date().toISOString()
    TORNEOS.push(nuevo)
    setMis(torneosDelComplejo(SESION.empresaId))
    setShowModal(false)
    avisar('«' + nuevo.nombre + '» ya está publicado. La cancha quedó tomada ' +
           (g.jornadas?.length || 0) + ' ' + ((g.jornadas?.length === 1) ? 'jornada' : 'jornadas') + '.' +
           (faltoLogo ? ' El logo no se subió (' + faltoLogo + '): ponlo desde la ficha del torneo.' : ''))
  }

  return (
    <Layout role="admin">
      <div className="section-header">
        <div>
          <h1 style={{ fontFamily: 'Bebas Neue', fontSize: '2rem', color: '#f5f5f5' }}>🏆 Gestión de Torneos</h1>
          <p style={{ color: '#666', fontSize: '0.85rem' }}>
            Los torneos que organizas y las solicitudes de cancha de los clientes
          </p>
        </div>
        <button data-escribe className="btn btn-primary" onClick={abrirCrear}>+ Crear Torneo</button>
      </div>

      {aviso && (
        <div style={{ padding: '10px 14px', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.35)', borderRadius: 10, marginBottom: 16 }}>
          <p style={{ color: '#22c55e', fontSize: '0.82rem', fontWeight: 600 }}>✓ {aviso}</p>
        </div>
      )}

      <div className="tabs" style={{ marginBottom: 20 }}>
        <button className={`tab ${tab === 'mios' ? 'active' : ''}`} onClick={() => setTab('mios')}>
          Mis torneos ({misTorneos.length})
        </button>
        <button className={`tab ${tab === 'solicitudes' ? 'active' : ''}`} onClick={() => setTab('solicitudes')}>
          📩 Solicitudes de cancha ({pendientes.length} por revisar)
        </button>
      </div>

      {/* ══ TORNEOS QUE ORGANIZA EL COMPLEJO ══ */}
      {tab === 'mios' && (
        misTorneos.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🏆</div>
            <h3>No organizas torneos aún</h3>
            <p>Crea tu primer torneo y empieza a recibir inscripciones</p>
            <button data-escribe className="btn btn-primary" style={{ marginTop: 16 }} onClick={abrirCrear}>+ Crear Torneo</button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
            {misTorneos.map(t => {
              const pend = solicitudesPendientes(t).length
              const est  = estadoDeTorneo(t)
              return (
                <div key={t.id} className="card" style={{ padding: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                    <div>
                      <p style={{ color: '#f5f5f5', fontWeight: 700, fontSize: '0.95rem' }}><LogoTorneo torneo={t} enLinea /> {t.nombre}</p>
                      <p style={{ color: '#666', fontSize: '0.78rem' }}>{t.deporte} · {t.formato}</p>
                    </div>
                    <span className="badge" style={{ background: est.bg, color: est.color, flexShrink: 0 }}>{est.corto}</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 12 }}>
                    <p style={{ color: '#666', fontSize: '0.78rem' }}>📅 {t.fechaInicio} — {t.fechaFin}</p>
                    <p style={{ color: '#666', fontSize: '0.78rem' }}>👥 {conteoEquipos(t)} equipos aprobados</p>
                    {t.cancha && <p style={{ color: '#666', fontSize: '0.78rem' }}>📍 {t.cancha}</p>}
                    {campeonDe(t) && <p style={{ color: '#f59e0b', fontSize: '0.82rem', fontWeight: 700 }}>🏆 Campeón: {campeonDe(t)}</p>}
                  </div>

                  {pend > 0 && (
                    <p style={{ color: '#f59e0b', fontSize: '0.78rem', fontWeight: 600, marginBottom: 10 }}>
                      ⏳ {pend} equipo{pend > 1 ? 's' : ''} esperando aprobación
                    </p>
                  )}

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-outline btn-sm" onClick={() => navigate('/app/torneos/' + t.id)}>Gestionar</button>
                    {t.estado === 'en_curso' && (
                      <>
                        <button className="btn btn-outline btn-sm" onClick={() => navigate('/app/torneos/' + t.id + '/en-vivo')}>
                          {seJuegaAhora(t) ? '🔴 En vivo' : '🏆 Resultados'}
                        </button>
                        <button data-escribe className="btn btn-primary btn-sm" onClick={() => navigate('/app/torneos/' + t.id + '/mesa')}>⚙️ Mesa</button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}

      {/* ══ SOLICITUDES DE CANCHA ══ */}
      {tab === 'solicitudes' && (
        <>
          <div style={{ padding: '10px 14px', background: 'rgba(0,188,212,0.06)', border: '1px solid rgba(0,188,212,0.15)', borderRadius: 10, marginBottom: 20 }}>
            <p style={{ color: '#00BCD4', fontSize: '0.82rem' }}>
              📩 Cuando un cliente organiza su torneo en tu complejo, te pide la cancha.
              Hasta que la apruebes, no puede abrir inscripciones.
            </p>
          </div>

          {solicitudes.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📩</div>
              <h3>Sin solicitudes</h3>
              <p>Ningún cliente pidió una cancha para organizar su torneo</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {solicitudesEnOrden.map(t => {
                const sol = t.solicitud || { estado: 'pendiente' }
                const es  = vencida(t)
                  ? { label: 'Venció sin respuesta', color: '#888', bg: 'rgba(255,255,255,0.06)' }
                  : ESTADO_SOLICITUD[sol.estado]
                return (
                  <div key={t.id} className="card" style={{ padding: 20, borderLeft: '3px solid ' + es.color }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                      <div>
                        <p style={{ color: '#f5f5f5', fontWeight: 700, fontSize: '0.95rem' }}><LogoTorneo torneo={t} enLinea /> {t.nombre}</p>
                        <p style={{ color: '#666', fontSize: '0.8rem' }}>
                          Lo organiza <strong style={{ color: '#00BCD4' }}>{t.creador}</strong> · solicitado el {sol.fecha}
                        </p>
                      </div>
                      <span className="badge" style={{ background: es.bg, color: es.color, flexShrink: 0 }}>{es.label}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
                      {[
                        ['Cancha pedida', sol.cancha || t.cancha || '—'],
                        ['Fechas', t.fechaInicio + ' — ' + t.fechaFin],
                        ...(t.calendarioRondas ? [
                          ['Días de juego', new Set(t.calendarioRondas.filter(f => f.partidos > 0).map(f => f.fecha)).size + ' (por rondas)'],
                          ['Horas de cancha', t.calendarioRondas.reduce((s, f) => s + (Number(f.horaFin.slice(0, 2)) - Number(f.horaInicio.slice(0, 2))), 0) + ' h'],
                        ] : [
                          ['Días que se juega', sol.dias?.length ? diasLegibles(sol.dias) : 'Todos los del rango'],
                          ['Horario', sol.horaInicio ? sol.horaInicio + ' a ' + sol.horaFin : '—'],
                          ['Jornadas', jornadasDelTorneo({
                            fechaInicio: t.fechaInicioISO || t.fechaInicio,
                            fechaFin: t.fechaFinISO || t.fechaFin,
                            dias: sol.dias,
                          }).length || '—'],
                        ]),
                        ['Costo de la cancha', sol.costoTotal != null ? 'Bs. ' + montoBs(sol.costoTotal) : '—'],
                        ['Equipos', t.maxEquipos + ' máximo'],
                      ].map(([k, v]) => (
                        <div key={k} style={{ padding: '10px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
                          <p style={{ fontSize: '0.7rem', color: '#666', marginBottom: 2 }}>{k}</p>
                          <p style={{ fontSize: '0.82rem', color: '#f5f5f5', fontWeight: 600 }}>{v}</p>
                        </div>
                      ))}
                    </div>

                    {/* Qué días y horas pide, etapa por etapa */}
                    {t.calendarioRondas && (
                      <div style={{ padding: '10px 12px', background: 'rgba(0,188,212,0.05)', border: '1px solid rgba(0,188,212,0.18)', borderRadius: 8, marginBottom: 14 }}>
                        <p style={{ fontSize: '0.74rem', color: '#00BCD4', fontWeight: 600, marginBottom: 4 }}>📅 Calendario por rondas</p>
                        <VerCalendario filas={t.calendarioRondas} compacto />
                      </div>
                    )}

                    {/* El pago de la cancha: el cliente sube el comprobante
                        al pedirla, y se revisa antes de aprobar */}
                    {Number(sol.costoTotal) > 0 && (
                      sol.comprobante ? (
                        <div style={{ marginBottom: 12 }}>
                          <button className="btn btn-outline btn-sm"
                            onClick={() => setViendoPago(viendoPago === t.id ? null : t.id)}>
                            {viendoPago === t.id ? 'Ocultar comprobante' : '📎 Ver comprobante del pago'}
                          </button>
                          {viendoPago === t.id && (
                            <div style={{ marginTop: 10, maxWidth: 420 }}>
                              <VisorComprobante ruta={sol.comprobante} alto={320} />
                            </div>
                          )}
                        </div>
                      ) : sol.estado === 'pendiente' && !yaTermino(t) && (
                        <p style={{ color: '#f59e0b', fontSize: '0.8rem', marginBottom: 12 }}>
                          ⚠ {t.creador} todavía no subió el comprobante del pago de la cancha.
                          {empresa?.qrPago ? '' : ' Tu complejo no tiene QR cargado: coordina el pago directamente con el organizador.'}
                        </p>
                      )
                    )}

                    {vencida(t) ? (
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <p style={{ color: '#888', fontSize: '0.8rem' }}>
                          Las fechas del torneo ya pasaron sin que se aprobara la cancha, así que ya no se puede jugar.
                        </p>
                        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/app/torneos/' + t.id)}>Ver el torneo</button>
                      </div>
                    ) : sol.estado === 'pendiente' ? (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button data-escribe className="btn btn-primary btn-sm" onClick={() => aprobar(t)}>✓ Aprobar la cancha</button>
                        <button data-escribe className="btn btn-outline btn-sm" onClick={() => { setRechaz(t); setMotivo('') }}>Rechazar</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/app/torneos/' + t.id)}>Ver el torneo</button>
                      </div>
                    ) : (
                      <div>
                        <p style={{ color: '#555', fontSize: '0.78rem' }}>
                          {es.label} el {sol.fecha}{sol.resueltaPor ? ' por ' + sol.resueltaPor : ''}
                        </p>
                        {/* Ya aprobada: en vez de solo decirlo, mostrar como va
                            el torneo y llevar a verlo */}
                        {sol.estado === 'aprobada' && (() => {
                          const est = estadoDeTorneo(t)
                          const equipos = equiposAprobados(t).length
                          const porAprobar = solicitudesPendientes(t).length
                          const partidos = t.partidos || []
                          const jugados = partidos.filter(p => p.estado === 'finalizado').length
                          return (
                            <div style={{ marginTop: 10, padding: '12px 14px', background: 'rgba(34,197,94,0.05)',
                              border: '1px solid rgba(34,197,94,0.2)', borderRadius: 10 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                                <span style={{ fontSize: '0.78rem', color: '#888' }}>Cómo va el torneo:</span>
                                <span className="badge" style={{ background: est.bg, color: est.color }}>{est.corto}</span>
                              </div>
                              <p style={{ fontSize: '0.8rem', color: '#bbb', lineHeight: 1.6 }}>
                                👥 {equipos} de {t.maxEquipos} equipos inscritos
                                {porAprobar > 0 && <span style={{ color: '#f59e0b' }}> · {porAprobar} esperando que el organizador los apruebe</span>}
                                <br />
                                {partidos.length
                                  ? <>⚽ {jugados} de {partidos.length} partidos jugados</>
                                  : yaTermino(t)
                                    ? <>📅 Las fechas ya pasaron ({t.fechaInicio} — {t.fechaFin}) y no se jugó ningún partido</>
                                    : <>📅 Empieza el {t.fechaInicio} · el fixture se arma al cerrar las inscripciones</>}
                              </p>
                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                                <button className="btn btn-outline btn-sm" onClick={() => navigate('/app/torneos/' + t.id)}>Ver el torneo</button>
                                {t.estado === 'en_curso' && (
                                  <button className="btn btn-outline btn-sm" onClick={() => navigate('/app/torneos/' + t.id + '/en-vivo')}>
                                    {seJuegaAhora(t) ? '🔴 En vivo' : '🏆 Resultados'}
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })()}
                        {sol.motivo && (
                          <p style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: 4 }}>Motivo: {sol.motivo}</p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* ══ MODAL: RECHAZAR SOLICITUD ══ */}
      {rechazando && (
        <div className="modal-overlay" onClick={() => setRechaz(null)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Rechazar solicitud</h2>
                <p style={{ color: '#666', fontSize: '0.8rem' }}>{rechazando.nombre} · {rechazando.creador}</p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setRechaz(null)}>✕</button>
            </div>
            <div className="form-group">
              <label className="form-label">Motivo del rechazo *</label>
              <textarea className="input" rows={3} style={{ resize: 'none' }} value={motivo}
                onChange={e => setMotivo(e.target.value)}
                placeholder="Ej: La cancha ya está comprometida esas fechas por mantenimiento" />
              <p style={{ color: '#555', fontSize: '0.75rem', marginTop: 4 }}>
                El organizador verá este mensaje para poder proponer otra fecha.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline w-full" style={{ justifyContent: 'center' }} onClick={() => setRechaz(null)}>Cancelar</button>
              <button className="btn btn-primary w-full" style={{ justifyContent: 'center' }} disabled={!motivo.trim()} onClick={rechazar}>
                Rechazar solicitud
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ MODAL: CREAR TORNEO ══ */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Crear Torneo</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowModal(false)}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-group">
                <label className="form-label">Nombre del torneo *</label>
                <input className="input" placeholder="Ej: Copa Sport Center 2026"
                  value={form.nombre} onChange={set('nombre')}
                  {...propsCampo('nombre', errores.nombre)} />
                <MensajeCampo nombre="nombre" error={errores.nombre} />
              </div>

              <CampoLogoTorneo archivo={logo} error={errorLogo} emoji={EMOJI[form.deporte] || '🏆'}
                onElegir={a => {
                  if (!a) { setLogo(null); setErrorLogo(null); return }
                  const aviso = revisarLogo(a)
                  if (aviso) { setErrorLogo(aviso); return }
                  setErrorLogo(null); setLogo(a)
                }} />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Deporte *</label>
                  <select className="input" value={form.deporte}
                    onChange={e => elegirDeporte(e.target.value)}>
                    {deportes.map(d => (
                      <option key={d} value={d}>{DEPORTE_CONFIG[d]?.emoji} {d}</option>
                    ))}
                  </select>
                  <p style={{ color: '#555', fontSize: '0.72rem', marginTop: 4 }}>
                    Son los deportes que ofrece tu complejo.
                  </p>
                </div>
                <div className="form-group">
                  <label className="form-label">Formato *</label>
                  <select className="input" value={form.formato} onChange={set('formato')}>
                    {(DEPORTE_CONFIG[form.deporte]?.formatos
                      || ['Grupos + Eliminación', 'Eliminación directa', 'Liga (todos contra todos)'])
                      .map(f => <option key={f}>{f}</option>)}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Cancha *</label>
                <select className="input" value={form.cancha} onChange={set('cancha')}
                  {...propsCampo('cancha', errores.cancha)}>
                  <option value="">Selecciona la cancha</option>
                  {/* Solo las de ese deporte: se podia armar un torneo de futbol en la cancha de wally */}
                  {canchas.filter(c => c.deporte === form.deporte)
                    .map(c => <option key={c.id} value={c.nombre}>{c.nombre}</option>)}
                </select>
                {!canchas.some(c => c.deporte === form.deporte) && (
                  <p style={{ color: '#f59e0b', fontSize: '0.74rem', marginTop: 4 }}>
                    Tu complejo no tiene canchas de {form.deporte}. Elige otro deporte o crea la cancha en «Mis Canchas».
                  </p>
                )}
                <MensajeCampo nombre="cancha" error={errores.cancha} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[
                  ['limite', 'Límite de inscripciones *'],
                  ['inicio', 'Empieza el *'],
                ].map(([campo, label]) => (
                  <div className="form-group" key={campo}>
                    <label className="form-label">{label}</label>
                    {/* No deja un día que ya pasó; el torneo, tampoco antes del cierre de inscripciones */}
                    <CampoFecha value={form[campo]}
                      min={campo === 'inicio' ? (form.limite || hoyBolivia()) : hoyBolivia()}
                      onChange={e => {
                        const minimo = campo === 'inicio' ? (form.limite || hoyBolivia()) : hoyBolivia()
                        set(campo)({ target: { value: noAntesDe(e.target.value, minimo) } })
                      }}
                      {...propsCampo(campo, errores[campo])} />
                    <MensajeCampo nombre={campo} error={errores[campo]} />
                  </div>
                ))}
                <div className="form-group">
                  <label className="form-label">Máx. equipos *</label>
                  <input className="input" type="number" min="4" step="2" placeholder="8"
                    value={form.maxEquipos} onChange={set('maxEquipos')}
                    {...propsCampo('maxEquipos', errores.maxEquipos)} />
                  <MensajeCampo nombre="maxEquipos" error={errores.maxEquipos} />
                </div>
                <div className="form-group">
                  <label className="form-label">Juegan en cancha *</label>
                  <input className="input" type="number" min="1" placeholder="5"
                    value={form.jugadores} onChange={set('jugadores')}
                    {...propsCampo('jugadores', errores.jugadores)} />
                  <MensajeCampo nombre="jugadores" error={errores.jugadores} />
                </div>
                <div className="form-group">
                  <label className="form-label">Inscripción (Bs.)</label>
                  <input className="input" type="number" min="0" placeholder="0 = gratis"
                    value={form.precio} onChange={set('precio')}
                    {...propsCampo('precio', errores.precio)} />
                  <MensajeCampo nombre="precio" error={errores.precio} />
                </div>
              </div>

              {/* Cuantos jugadores se anotan.
                  Es otra cosa que «juegan en cancha»: un equipo de fútbol 11
                  anota más de once porque lleva suplentes, y no puede
                  inscribirse con nueve porque no completa. */}
              <div style={{ padding: '12px 14px', background: 'rgba(0,188,212,0.05)',
                border: '1px solid rgba(0,188,212,0.18)', borderRadius: 10, marginBottom: 14 }}>
                <p style={{ color: '#00BCD4', fontSize: '0.8rem', fontWeight: 600, marginBottom: 10 }}>
                  Jugadores que puede anotar cada equipo
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Mínimo *</label>
                    <input className="input" type="number" min="1"
                      value={form.jugadoresMin} onChange={set('jugadoresMin')}
                      {...propsCampo('jugadoresMin', errores.jugadoresMin)} />
                    <MensajeCampo nombre="jugadoresMin" error={errores.jugadoresMin} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Máximo *</label>
                    <input className="input" type="number" min="1"
                      value={form.jugadoresMax} onChange={set('jugadoresMax')}
                      {...propsCampo('jugadoresMax', errores.jugadoresMax)} />
                    <MensajeCampo nombre="jugadoresMax" error={errores.jugadoresMax} />
                  </div>
                </div>
                <p style={{ color: '#666', fontSize: '0.74rem', marginTop: 8, lineHeight: 1.5 }}>
                  Con menos del mínimo no se puede inscribir un equipo, y más del
                  máximo no se puede anotar.
                </p>
              </div>

              {/* Como se gana un partido.
                  No hay un numero universal: el wally se juega a 15, a 21 o a
                  25 segun quien organice, y el voley oficial va a 25 al mejor
                  de cinco pero en un torneo de barrio se juega al mejor de
                  tres. Por eso se elige, con una sugerencia por deporte. */}
              {DEPORTE_CONFIG[form.deporte]?.porSets && (
                <div style={{ padding: '12px 14px', background: 'rgba(245,158,11,0.05)',
                  border: '1px solid rgba(245,158,11,0.2)', borderRadius: 10, marginBottom: 14 }}>
                  <p style={{ color: '#f59e0b', fontSize: '0.8rem', fontWeight: 600, marginBottom: 10 }}>
                    Cómo se gana un partido de {form.deporte}
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Puntos por set</label>
                      <input className="input" type="number" min="1" max="99"
                        value={form.puntosPorSet} onChange={set('puntosPorSet')} />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Sets para ganar</label>
                      <input className="input" type="number" min="1" max="5"
                        value={form.setsParaGanar} onChange={set('setsParaGanar')} />
                    </div>
                  </div>
                  <p style={{ color: '#666', fontSize: '0.74rem', marginTop: 8, lineHeight: 1.5 }}>
                    Gana el que llegue primero a {form.setsParaGanar || '?'} set(s). Es al mejor
                    de {form.setsParaGanar ? (Number(form.setsParaGanar) * 2 - 1) : '?'}.
                    <br />
                    El set se gana a {form.puntosPorSet || '?'} <strong style={{ color: '#888' }}>con dos
                    de diferencia</strong>: si quedan {form.puntosPorSet ? Number(form.puntosPorSet) - 1 : '?'} iguales,
                    sigue hasta que alguno saque dos.
                    {notaDeSets(form.deporte) && <><br />{notaDeSets(form.deporte)}</>}
                  </p>
                </div>
              )}

              {/* Calendario por rondas: cada etapa en un día, con las horas
                  justas de sus partidos. Con esto la cancha queda tomada y
                  nadie puede reservarla encima del torneo. */}
              <div style={{ marginBottom: 14 }}>
                <CalendarioPorRondas
                  empresaId={SESION.empresaId} cancha={canchas.find(c => c.nombre === form.cancha)} atiende={atiende}
                  formato={form.formato} equipos={Number(form.maxEquipos) || 0}
                  fechaInicio={form.inicio} inscripcionHasta={form.limite}
                  dias={form.dias} horaInicio={form.horaInicio} horaFin={form.horaFin} horasPorPartido={form.horasPorPartido}
                  tercerPuesto={form.tercerPuesto}
                  onCambiar={cambiarCampo} filas={calendario} onFilas={setCalendario}
                  mostrarErrores={!!errores.calendario} delComplejo />
                <MensajeCampo nombre="calendario" error={errores.calendario} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">🥇 1er lugar *</label>
                  <input className="input" placeholder="Trofeo + Bs. 500" value={form.premio1} onChange={set('premio1')}
                    {...propsCampo('premio1', errores.premio1)} />
                  <MensajeCampo nombre="premio1" error={errores.premio1} />
                </div>
                <div className="form-group">
                  <label className="form-label">🥈 2do lugar</label>
                  <input className="input" placeholder="Medalla + Bs. 200" value={form.premio2} onChange={set('premio2')} />
                </div>
                <div className="form-group">
                  <label className="form-label">🥉 3er lugar</label>
                  <input className="input" placeholder="Medalla" value={form.premio3} onChange={set('premio3')} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Descripción</label>
                <textarea className="input" rows={3} style={{ resize: 'none' }}
                  placeholder="Para quién es el torneo, nivel, condiciones..."
                  value={form.descripcion} onChange={set('descripcion')} />
              </div>

              <div className="form-group">
                <label className="form-label">Reglas del torneo ({form.reglas.length})</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
                  {form.reglas.map((r, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                      padding: '8px 12px', background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 8 }}>
                      <span style={{ fontSize: '0.82rem', color: '#bbb', flex: 1 }}>• {r}</span>
                      <button type="button" aria-label="Quitar esta regla"
                        onClick={() => setForm(f => ({ ...f, reglas: f.reglas.filter((_, k) => k !== i) }))}
                        style={{ background: 'none', border: 'none', color: '#777', cursor: 'pointer', marginLeft: 8 }}>✕</button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="input" placeholder="Agregar una regla..." value={form.nuevaRegla}
                    onChange={set('nuevaRegla')} style={{ flex: 1 }}
                    onKeyDown={e => { if (e.key === 'Enter' && form.nuevaRegla.trim()) { e.preventDefault(); setForm(f => ({ ...f, reglas: [...f.reglas, f.nuevaRegla.trim()], nuevaRegla: '' })) } }} />
                  <button type="button" className="btn btn-outline" style={{ flexShrink: 0 }}
                    onClick={() => form.nuevaRegla.trim() && setForm(f => ({ ...f, reglas: [...f.reglas, f.nuevaRegla.trim()], nuevaRegla: '' }))}>+ Agregar</button>
                </div>
              </div>

                            <div className="form-group">
                <label className="form-label">🔲 Código QR de pago de inscripción</label>

                {/* El complejo ya tiene su QR cargado en Mi cuenta, el mismo con
                    el que cobra las reservas. Lo normal es usar ese; subir otro
                    sirve cuando el torneo cobra en otra cuenta. */}
                {empresa?.qrPago && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
                    background: qr ? 'transparent' : 'rgba(34,197,94,0.06)',
                    border: '1px solid ' + (qr ? '#2a2a2a' : 'rgba(34,197,94,0.3)'),
                    borderRadius: 10, marginBottom: 10 }}>
                    <div style={{ width: 48, height: 48, borderRadius: 8, background: '#fff',
                      padding: 3, flexShrink: 0 }}>
                      <img src={urlPublica(empresa.qrPago)} alt="QR del complejo"
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: '0.82rem', color: qr ? '#666' : '#22c55e', fontWeight: 600 }}>
                        {qr ? 'El QR de tu complejo' : '✓ Se va a usar el QR de tu complejo'}
                      </p>
                      <p style={{ fontSize: '0.72rem', color: '#555' }}>
                        El mismo con el que cobras las reservas
                      </p>
                    </div>
                    {qr && (
                      <button onClick={() => setQr(null)}
                        style={{ padding: '6px 12px', background: 'transparent', border: '1px solid #333',
                          borderRadius: 8, color: '#888', fontSize: '0.75rem', cursor: 'pointer',
                          fontFamily: 'Outfit', whiteSpace: 'nowrap' }}>
                        Usar este
                      </button>
                    )}
                  </div>
                )}

                <div style={{ border: '2px dashed ' + (qr ? '#22c55e' : '#2a2a2a'), borderRadius: 10, padding: 20, textAlign: 'center' }}>
                  <p style={{ color: qr ? '#22c55e' : '#555', fontSize: '0.85rem' }}>
                    {qr ? '✓ ' + qr.name
                        : empresa?.qrPago ? 'O sube otro QR solo para este torneo'
                        : 'Sube el QR para recibir los pagos de inscripción'}
                  </p>
                  <label className="btn btn-outline btn-sm" style={{ marginTop: 8, cursor: 'pointer', display: 'inline-flex' }}>
                    {qr ? 'Cambiar imagen' : 'Subir otro QR'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                      onChange={e => { elegirQR(e.target.files?.[0]); e.target.value = '' }} />
                  </label>
                </div>
                {errorQR && <p style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: 6 }}>{errorQR}</p>}
              </div>
              <AvisoFaltantes faltantes={Object.entries(errores).filter(([, v]) => v).map(([campo, texto]) => ({ campo, texto }))} error={errorCrear} />

              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn btn-outline w-full" style={{ justifyContent: 'center' }}
                  disabled={creando} onClick={() => setShowModal(false)}>Cancelar</button>
                <button className="btn btn-primary w-full" style={{ justifyContent: 'center' }}
                  disabled={creando} onClick={crearTorneo}>
                  {creando ? 'Creando…' : 'Crear torneo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
