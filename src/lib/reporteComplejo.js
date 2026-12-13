// ─────────────────────────────────────────────────────────────────────────────
// EL REPORTE DE UN COMPLEJO (Super Admin)
//
// Todo lo que el sistema sabe de un complejo en un período, cancha por cancha:
// cuánto ingresó, cuál es su mejor cancha, quién reservó cada hora, si llegó,
// quién lo atendió, qué hizo el personal y qué torneos, entrenamientos y
// partidos hubo. Es lo que se pide cuando hay un accidente o un reclamo, o
// cuando alguien (la policía, el dueño) quiere ver cómo trabaja el complejo.
//
// calcularReporte() es una función pura: recibe las listas y devuelve los
// números. reporteDeComplejo() junta esas listas de datos.js. Así la misma
// cuenta se prueba sin base de datos y se usa en la pantalla y en el PDF.
// ─────────────────────────────────────────────────────────────────────────────

import * as D from './datos'
import { fechaDeBolivia, horaDeBolivia, hoyBolivia } from './fecha'

export const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const minutos = (hhmm) => {
  const [h, m] = String(hhmm || '').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** '09:00' a '11:00' → 2. Un cierre a medianoche ('00:00') cuenta como 24:00. */
export const horasEntre = (inicio, fin) => {
  if (!inicio || !fin) return 1
  let d = minutos(fin) - minutos(inicio)
  if (d <= 0) d += 24 * 60
  return d / 60
}

/** Cuántos días hay entre dos fechas 'AAAA-MM-DD', las dos incluidas. */
export const diasEntre = (desde, hasta) => {
  const a = Date.UTC(...desde.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)))
  const b = Date.UTC(...hasta.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)))
  return Math.max(0, Math.round((b - a) / 86400000) + 1)
}

/** 0 = lunes … 6 = domingo, como DIAS_SEMANA. */
const indiceDia = (iso) => {
  const [a, m, d] = iso.split('-').map(Number)
  return (new Date(a, m - 1, d).getDay() + 6) % 7
}

const redondear = (n, dec = 1) => Math.round(n * 10 ** dec) / 10 ** dec
const dentro = (iso, desde, hasta) => !!iso && iso >= desde && iso <= hasta

// ── Períodos que se ofrecen en la pantalla ──────────────────────────────────

const iso = (fecha) => fecha.getFullYear() + '-' + String(fecha.getMonth() + 1).padStart(2, '0') +
  '-' + String(fecha.getDate()).padStart(2, '0')

const desdeIso = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d) }

export const PERIODOS = [
  { valor: 'mes',      label: 'Este mes' },
  { valor: 'mesPasado', label: 'El mes pasado' },
  { valor: '7',        label: 'Últimos 7 días' },
  { valor: '30',       label: 'Últimos 30 días' },
  { valor: 'anio',     label: 'Este año' },
  { valor: 'todo',     label: 'Desde que empezó' },
  { valor: 'otro',     label: 'Elegir fechas' },
]

/**
 * Las fechas de un período, con «hoy» de Bolivia. «Desde que empezó» va de la
 * primera reserva del complejo a la última (las que vienen también cuentan).
 */
export function fechasDePeriodo(periodo, { hoy = hoyBolivia(), reservas = [] } = {}) {
  const h = desdeIso(hoy)
  if (periodo === 'mes') return { desde: hoy.slice(0, 8) + '01', hasta: hoy }
  if (periodo === 'mesPasado') {
    const inicio = new Date(h.getFullYear(), h.getMonth() - 1, 1)
    const fin = new Date(h.getFullYear(), h.getMonth(), 0)
    return { desde: iso(inicio), hasta: iso(fin) }
  }
  if (periodo === '7' || periodo === '30') {
    const inicio = new Date(h); inicio.setDate(h.getDate() - Number(periodo) + 1)
    return { desde: iso(inicio), hasta: hoy }
  }
  if (periodo === 'anio') return { desde: hoy.slice(0, 4) + '-01-01', hasta: hoy }
  const fechas = reservas.map(r => r.fechaISO).filter(Boolean).sort()
  return { desde: fechas[0] && fechas[0] < hoy ? fechas[0] : hoy,
           hasta: fechas.length && fechas[fechas.length - 1] > hoy ? fechas[fechas.length - 1] : hoy }
}

// ── La cuenta ───────────────────────────────────────────────────────────────

/**
 * @param datos   { empresa, canchas, reservas, empleados, bitacora, torneos,
 *                  entrenamientos, partidos, calificaciones, canjes, usuarios }
 *                todo de ESE complejo (usuarios: todos, para el correo).
 * @param filtro  { desde, hasta, cancha } — cancha es el nombre, o '' para todas.
 */
export function calcularReporte(datos, { desde, hasta, cancha = '' }) {
  const { empresa, canchas = [], reservas = [], empleados = [], bitacora = [], torneos = [],
          entrenamientos = [], partidos = [], calificaciones = [], canjes = [], usuarios = [],
          comentarios = [] } = datos

  const deLaCancha = (nombre) => !cancha || nombre === cancha
  const canchasVistas = canchas.filter(c => deLaCancha(c.nombre))
  const dias = diasEntre(desde, hasta)

  // Las del período. Las «ajenas» son solo horas tomadas sin cliente ni monto:
  // las ve un cliente, no sirven para un reporte.
  const delPeriodo = reservas
    .filter(r => !r.ajena && dentro(r.fechaISO, desde, hasta) && deLaCancha(r.cancha))
    .sort((a, b) => (a.fechaISO + a.horaInicio + a.cancha).localeCompare(b.fechaISO + b.horaInicio + b.cancha))

  // El teléfono de la reserva; si el cliente tiene cuenta y no lo anotó ahí, el de su perfil
  const perfilDe = new Map(usuarios.map(u => [String(u.id), u]))
  const deTorneo = delPeriodo.filter(r => r.origen === 'torneo')
  const lista = delPeriodo.filter(r => r.origen !== 'torneo').map(r => (
    r.telefono || !r.cliente_id ? r : { ...r, telefono: perfilDe.get(String(r.cliente_id))?.telefono || null }))
  const confirmadas = lista.filter(r => r.estado === 'confirmada')
  const horasDe = (r) => horasEntre(r.horaInicio, r.horaFin)
  const suma = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0)

  // Lo que el complejo pudo vender: cada cancha activa, las horas que abre, los días del período
  const horasAbierta = (c) => {
    const a = c.apertura || empresa?.apertura, z = c.cierre || empresa?.cierre
    return a && z ? horasEntre(a, z) : 16
  }
  const capacidadDe = (c) => (c.disponible === false ? 0 : horasAbierta(c) * dias)

  // ── Por cancha ──
  const porCancha = canchasVistas.map(c => {
    const suyas = lista.filter(r => r.cancha === c.nombre)
    const conf = suyas.filter(r => r.estado === 'confirmada')
    const horas = suma(conf, horasDe)
    const capacidad = capacidadDe(c)
    return {
      nombre: c.nombre, deporte: c.deporte, precio: c.precio, activa: c.disponible !== false,
      reservas: suyas.length, confirmadas: conf.length, horas: redondear(horas),
      ingreso: suma(conf, r => r.monto),
      ocupacion: capacidad ? Math.min(100, redondear(horas / capacidad * 100)) : 0,
      noShow: conf.filter(r => r.asistencia === 'ausente').length,
      horasDeTorneo: redondear(suma(deTorneo.filter(r => r.cancha === c.nombre && D.ocupaLaCancha(r)), horasDe)),
      clientes: new Set(suyas.map(r => r.cliente_id || r.cliente)).size,
    }
  })
  // La mejor: la que más ingresó; si empatan, la que más horas vendió
  const ranking = [...porCancha].sort((a, b) => b.ingreso - a.ingreso || b.horas - a.horas)
  const mejorCancha = ranking.find(c => c.ingreso > 0 || c.horas > 0) || null
  const masUsada = [...porCancha].sort((a, b) => b.horas - a.horas)[0]
  const menosUsada = porCancha.length > 1 ? [...porCancha].sort((a, b) => a.horas - b.horas)[0] : null

  // ── Cuándo se juega ──
  const porDia = DIAS_SEMANA.map(dia => ({ dia, reservas: 0, ingreso: 0 }))
  const porHora = Array.from({ length: 24 }, (_, i) => ({ hora: String(i).padStart(2, '0') + ':00', reservas: 0 }))
  for (const r of confirmadas) {
    const d = porDia[indiceDia(r.fechaISO)]
    d.reservas++; d.ingreso += Number(r.monto) || 0
    const inicio = Math.floor(minutos(r.horaInicio) / 60)
    for (let k = 0; k < Math.ceil(horasDe(r)); k++) {
      const f = porHora[(inicio + k) % 24]
      if (f) f.reservas++
    }
  }
  const pico = (serie) => serie.reduce((m, x) => (x.reservas > (m?.reservas || 0) ? x : m), null)

  // Ingresos día por día
  const porFechaMap = new Map()
  for (const r of confirmadas) {
    const f = porFechaMap.get(r.fechaISO) || { fecha: r.fechaISO, reservas: 0, horas: 0, ingreso: 0 }
    f.reservas++; f.horas += horasDe(r); f.ingreso += Number(r.monto) || 0
    porFechaMap.set(r.fechaISO, f)
  }
  const porFecha = [...porFechaMap.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(f => ({ ...f, horas: redondear(f.horas) }))

  // ── Quién reservó ──
  const clientesMap = new Map()
  for (const r of lista) {
    const clave = r.cliente_id ? 'id:' + r.cliente_id : 'n:' + (r.cliente || '—') + '|' + (r.telefono || '')
    const u = r.cliente_id ? perfilDe.get(String(r.cliente_id)) : null
    const c = clientesMap.get(clave) || {
      nombre: r.cliente || u?.nombre || '—',
      telefono: r.telefono || u?.telefono || null,
      correo: u?.email || null,
      tipo: r.cliente_id ? 'Con cuenta' : 'Presencial',
      reservas: 0, confirmadas: 0, horas: 0, pagado: 0, noShow: 0, ultima: '', canchas: new Set(),
    }
    c.reservas++
    if (r.estado === 'confirmada') {
      c.confirmadas++; c.horas += horasDe(r); c.pagado += Number(r.monto) || 0
      if (r.asistencia === 'ausente') c.noShow++
    }
    if (!c.telefono && r.telefono) c.telefono = r.telefono
    c.canchas.add(r.cancha)
    if ((r.fechaISO || '') > c.ultima) c.ultima = r.fechaISO
    clientesMap.set(clave, c)
  }
  const clientes = [...clientesMap.values()]
    .map(c => ({ ...c, horas: redondear(c.horas), canchas: [...c.canchas].join(', ') }))
    .sort((a, b) => b.pagado - a.pagado || b.reservas - a.reservas || a.nombre.localeCompare(b.nombre))

  // ── Personal ──
  const bitacoraPeriodo = bitacora
    .filter(b => dentro(b.fechaISO, desde, hasta))
    .sort((a, b) => (b.fechaISO + b.hora).localeCompare(a.fechaISO + a.hora))
  const personal = empleados.map(e => ({
    nombre: e.nombre, usuario: e.usuario, telefono: e.telefono || null, turno: e.turno || '—',
    activo: e.activo !== false, permisos: (e.permisos || []).length,
    atendidas: lista.filter(r => r.atendidoPor === e.nombre).length,
    acciones: bitacoraPeriodo.filter(b => D.mismo(b.empleado_id, e.id) || b.empleado === e.nombre).length,
  }))
  // El administrador también confirma reservas: se cuenta aparte
  const atendidasPorAdmin = lista.filter(r => r.atendidoPor && r.atendidoPor === empresa?.admin).length

  // ── Lo demás que pasó en el período ──
  // Lo que dejó cada torneo en el período, contado como las reservas: por
  // cuándo se juega (13/12/2026, pedido de Fernando).
  //  · La cancha que pagó el organizador de un torneo de CLIENTE: sus
  //    jornadas confirmadas que caen en el período.
  //  · La inscripción de los equipos en un torneo del PROPIO complejo: la de
  //    los aprobados (sin código de canje), si el torneo empieza en el período.
  //    (La de un torneo de cliente se la cobra el organizador, no el complejo.)
  const canchaPagada = (t) => suma(deTorneo.filter(r => r.pagaElCliente && r.estado === 'confirmada' &&
    D.mismo(r.torneo_id, t.id)), r => r.monto)
  const inscripcionesDe = (t) => t.creador_tipo === 'cliente' || !(Number(t.precio) > 0) ||
    !dentro(t.fechaInicioISO, desde, hasta) ? 0
    : (t.equipos || []).filter(q => q.estado === 'aprobado' && !q.codigoCanje).length * Number(t.precio)
  const torneosPeriodo = torneos.filter(t => {
    const ini = t.fechaInicioISO, fin = t.fechaFinISO || t.fechaInicioISO
    return ini && ini <= hasta && fin >= desde
  }).map(t => ({ ...t, ingresoCancha: canchaPagada(t), ingresoInscripciones: inscripcionesDe(t),
                 equiposAprobados: (t.equipos || []).filter(q => q.estado === 'aprobado').length }))
    .map(t => ({ ...t, ingreso: t.ingresoCancha + t.ingresoInscripciones }))
  const cobroCanchaTorneos = suma(torneosPeriodo, t => t.ingresoCancha)
  const cobroInscripciones = suma(torneosPeriodo, t => t.ingresoInscripciones)
  const partidosPeriodo = partidos
    .map(p => ({ ...p, fechaISO: fechaDeBolivia(p.fechaHora), hora: horaDeBolivia(p.fechaHora) }))
    .filter(p => dentro(p.fechaISO, desde, hasta) && (!cancha || p.cancha === cancha))
    .sort((a, b) => (a.fechaISO + a.hora).localeCompare(b.fechaISO + b.hora))
  const entrenamientosVistos = entrenamientos.filter(t => !cancha || t.cancha === cancha)
  // Lo que escribió cada uno (13/12/2026): el texto de la reseña es el primer
  // comentario de su autor colgado de ella; lo demás del hilo, las respuestas
  const comentariosConFecha = comentarios.map(c => ({ ...c, fechaISO: fechaDeBolivia(c.creado), hora: horaDeBolivia(c.creado) }))
  const autorDe = new Map(comentarios.map(c => [String(c.id), c.autor]))
  const calificacionesPeriodo = calificaciones.filter(c => dentro(c.fechaISO, desde, hasta)).map(c => {
    const hilo = comentariosConFecha.filter(x => D.mismo(x.calificacion_id, c.id))
      .sort((a, b) => String(a.creado).localeCompare(String(b.creado)))
    const propio = hilo.find(x => !x.responde_a && D.mismo(x.autor_id, c.cliente_id)) || hilo.find(x => !x.responde_a)
    return {
      ...c, comentario: propio?.texto || '',
      respuestas: hilo.filter(x => x !== propio).map(x => x.autor + ': ' + x.texto).join(' / '),
    }
  })
  // Todos los comentarios del período, sueltos o de una reseña
  const estrellasDe = new Map(calificaciones.map(c => [String(c.id), c]))
  const comentariosPeriodo = comentariosConFecha.filter(c => dentro(c.fechaISO, desde, hasta))
    .sort((a, b) => String(b.creado).localeCompare(String(a.creado)))
    .map(c => {
      const resena = c.calificacion_id && estrellasDe.get(String(c.calificacion_id))
      const sobre = c.responde_a ? 'Responde a ' + (autorDe.get(String(c.responde_a)) || 'otro comentario')
        : resena ? 'Reseña de ' + resena.usuario + ' (' + resena.estrellas + '★)' : 'Comentario sobre el complejo'
      return { fechaISO: c.fechaISO, hora: c.hora, autor: c.autor, texto: c.texto, sobre, editado: c.editado }
    })
  const canjesPeriodo = canjes
    .map(c => ({ ...c, fechaISO: c.creadoEl ? fechaDeBolivia(c.creadoEl) : '' }))
    .filter(c => dentro(c.fechaISO, desde, hasta))
  const promedio = (cals) => cals.length ? redondear(suma(cals, c => c.estrellas) / cals.length) : null

  // ── Resumen ──
  const horasVendidas = suma(confirmadas, horasDe)
  const capacidad = suma(canchasVistas, capacidadDe)
  const ingresos = suma(confirmadas, r => r.monto)
  const contar = (estado) => lista.filter(r => r.estado === estado).length

  const resumen = {
    dias,
    ingresos,
    porCobrar: suma(lista.filter(r => r.estado === 'pendiente' || r.estado === 'apartada'), r => r.monto),
    // Pagó pero fuera de tiempo y la hora la tomó otro: hay que devolverle
    aDevolver: suma(lista.filter(r => r.estado === 'vencida' && r.comprobante), r => r.monto),
    reservas: lista.length,
    confirmadas: confirmadas.length,
    pendientes: contar('pendiente') + contar('apartada'),
    rechazadas: contar('rechazada'),
    canceladas: contar('cancelada'),
    vencidas: contar('vencida'),
    horasVendidas: redondear(horasVendidas),
    ocupacion: capacidad ? Math.min(100, redondear(horasVendidas / capacidad * 100)) : 0,
    presentes: confirmadas.filter(r => r.asistencia === 'presente').length,
    noShow: confirmadas.filter(r => r.asistencia === 'ausente').length,
    sinMarcar: confirmadas.filter(r => !r.asistencia).length,
    porApp: lista.filter(r => r.origen !== 'presencial').length,
    presenciales: lista.filter(r => r.origen === 'presencial').length,
    conDescuento: lista.filter(r => r.codigoDescuento).length,
    ticketPromedio: confirmadas.length ? redondear(ingresos / confirmadas.length, 2) : 0,
    promedioDiario: dias ? redondear(ingresos / dias, 2) : 0,
    clientes: clientes.length,
    // Las del torneo del propio complejo: ocupan la cancha y no se cobran
    horasDeTorneo: redondear(suma(deTorneo.filter(r => !r.pagaElCliente && D.ocupaLaCancha(r)), horasDe)),
    // Lo que dejaron los torneos (ver arriba) y el total con las reservas
    cobroCanchaTorneos, cobroInscripciones,
    ingresosTorneos: cobroCanchaTorneos + cobroInscripciones,
    ingresosTotales: ingresos + cobroCanchaTorneos + cobroInscripciones,
    calificacion: promedio(calificaciones),
    calificacionPeriodo: promedio(calificacionesPeriodo),
    diaPico: pico(porDia),
    horaPico: pico(porHora),
  }

  return {
    empresa, desde, hasta, cancha, resumen,
    porCancha: ranking, mejorCancha, masUsada, menosUsada,
    porDia, porHora: porHora.filter(h => h.reservas > 0), porFecha,
    reservas: lista,
    // Cada hora de torneo con quién lo organiza y si pagó la cancha (13/12/2026)
    jornadasDeTorneo: deTorneo.map(r => {
      const t = torneos.find(x => D.mismo(x.id, r.torneo_id))
      return { ...r, organiza: t ? (t.creador || '—') + (t.creador_tipo === 'cliente' ? ' (cliente)' : ' (el complejo)') : '—',
               pago: r.pagaElCliente ? r.monto : null }
    }),
    comentarios: comentariosPeriodo,
    clientes, personal, atendidasPorAdmin, bitacora: bitacoraPeriodo,
    torneos: torneosPeriodo, entrenamientos: entrenamientosVistos, partidos: partidosPeriodo,
    calificaciones: calificacionesPeriodo, canjes: canjesPeriodo,
  }
}

// ── Comparado con el período anterior (13/12/2026) ──────────────────────────

/**
 * El período de antes, para comparar. Un mes que empieza el 1 se compara con
 * los mismos días del mes anterior (el 1 al 13 de diciembre, con el 1 al 13 de
 * noviembre; el mes entero, con el mes entero); un año, con los mismos días
 * del año anterior; cualquier otro, con los mismos días justo antes.
 */
export function periodoAnterior(desde, hasta) {
  const d = desdeIso(desde), h = desdeIso(hasta)
  if (desde.slice(8) === '01' && desde.slice(0, 7) === hasta.slice(0, 7)) {
    const ultimoAntes = new Date(d.getFullYear(), d.getMonth(), 0).getDate()
    const finDeMes = h.getDate() === new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate()
    const dia = finDeMes ? ultimoAntes : Math.min(h.getDate(), ultimoAntes)
    return { desde: iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)),
             hasta: iso(new Date(d.getFullYear(), d.getMonth() - 1, dia)) }
  }
  if (desde.slice(5) === '01-01' && desde.slice(0, 4) === hasta.slice(0, 4)) {
    const anio = Number(desde.slice(0, 4)) - 1
    return { desde: anio + '-01-01', hasta: anio + hasta.slice(4) }
  }
  const dias = diasEntre(desde, hasta)
  const inicio = new Date(d); inicio.setDate(d.getDate() - dias)
  const fin = new Date(d); fin.setDate(d.getDate() - 1)
  return { desde: iso(inicio), hasta: iso(fin) }
}

/** Las cifras del resumen, una al lado de la otra, con cuánto cambió. */
export function compararResumenes(actual, antes) {
  const fila = (label, a, b, tipo) => ({ label, actual: Number(a) || 0, anterior: Number(b) || 0, tipo })
  return [
    fila('Ingresos totales', actual.ingresosTotales, antes.ingresosTotales, 'bs'),
    fila('De reservas', actual.ingresos, antes.ingresos, 'bs'),
    fila('De torneos', actual.ingresosTorneos, antes.ingresosTorneos, 'bs'),
    fila('Reservas confirmadas', actual.confirmadas, antes.confirmadas, 'n'),
    fila('Horas vendidas', actual.horasVendidas, antes.horasVendidas, 'h'),
    fila('Ocupación', actual.ocupacion, antes.ocupacion, '%'),
    fila('Clientes distintos', actual.clientes, antes.clientes, 'n'),
    fila('No se presentaron', actual.noShow, antes.noShow, 'n'),
  ]
}

/** «+12,5 %», «-3 %», «Nuevo» (antes era 0) o «Igual». */
export function textoCambio({ actual, anterior }) {
  if (actual === anterior) return 'Igual'
  if (!anterior) return 'Nuevo'
  const p = Math.round((actual - anterior) / anterior * 1000) / 10
  return (p > 0 ? '+' : '') + String(p).replace('.', ',') + ' %'
}

// ── Puntos de los clientes (13/12/2026) ─────────────────────────────────────

/**
 * Junta lo que devuelve la base (puntos_del_complejo, migraciones/074): por
 * cliente y por concepto. Los canjes son puntos gastados; lo demás negativo
 * son puntos que se quitaron porque se anuló lo que los dio.
 */
export function resumenDePuntos(filas = []) {
  const esCanje = (c) => /^canje/i.test(String(c || ''))
  const porConcepto = new Map(), porCliente = new Map()
  let ganados = 0, quitados = 0, canjeados = 0
  for (const f of filas) {
    const p = Number(f.puntos) || 0, v = Number(f.veces) || 0
    const c = porConcepto.get(f.concepto) || { concepto: f.concepto, puntos: 0, veces: 0 }
    c.puntos += p; c.veces += v; porConcepto.set(f.concepto, c)
    const k = porCliente.get(f.cliente) || { cliente: f.cliente, ganados: 0, quitados: 0, canjeados: 0 }
    if (esCanje(f.concepto)) { k.canjeados += -p; canjeados += -p }
    else if (p >= 0) { k.ganados += p; ganados += p }
    else { k.quitados += -p; quitados += -p }
    porCliente.set(f.cliente, k)
  }
  return {
    ganados, quitados, canjeados, netos: ganados - quitados,
    porConcepto: [...porConcepto.values()].sort((a, b) => Math.abs(b.puntos) - Math.abs(a.puntos)),
    porCliente: [...porCliente.values()].map(k => ({ ...k, netos: k.ganados - k.quitados }))
      .sort((a, b) => b.netos - a.netos || a.cliente.localeCompare(b.cliente)),
  }
}

/** Junta de datos.js todo lo de un complejo y arma su reporte. */
export function reporteDeComplejo(empresaId, filtro) {
  const id = empresaId
  const datos = {
    empresa: D.empresaPorId(id),
    canchas: D.canchasDeEmpresa(id),
    reservas: D.reservasDeEmpresa(id),
    empleados: D.empleadosDeEmpresa(id),
    bitacora: D.bitacoraDeEmpresa(id),
    torneos: D.TORNEOS.filter(t => D.mismo(t.empresa_id, id)),
    entrenamientos: D.entrenamientosDeEmpresa(id),
    partidos: D.PARTIDOS_ESPONTANEOS.filter(p => D.mismo(p.empresa_id, id)),
    calificaciones: D.calificacionesDeEmpresa(id),
    canjes: (D.CANJES || []).filter(c => D.mismo(c.empresa_id, id)),
    comentarios: D.comentariosDeEmpresa(id),
    usuarios: D.USUARIOS || [],
  }
  const rep = calcularReporte(datos, filtro)
  // El mismo complejo y la misma cancha, en el período de antes
  const antes = periodoAnterior(filtro.desde, filtro.hasta)
  const repAntes = calcularReporte(datos, { ...filtro, ...antes })
  rep.comparacion = { ...antes, dias: repAntes.resumen.dias, filas: compararResumenes(rep.resumen, repAntes.resumen) }
  return rep
}
