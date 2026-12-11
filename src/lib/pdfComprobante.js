// ─────────────────────────────────────────────────────────────────────────────
// EL COMPROBANTE DE UNA RESERVA EN PDF
//
// Antes se abría una ventana en blanco con un HTML propio y se mandaba a
// imprimir. En el sitio publicado la política de seguridad (CSP, ver
// cabeceras.js) bloquea los estilos y scripts escritos dentro de la página, y
// esa ventana la hereda: el comprobante salía como texto plano y sin el
// cuadro para guardarlo. Ahora se arma el PDF con jsPDF, como el reporte del
// complejo, y se descarga directo, también en el iPhone.
// ─────────────────────────────────────────────────────────────────────────────

import { limpio, fechaConDia } from './pdfReporte'
import { montoBs } from './dinero'

const ROJO = [139, 0, 0]
const CIAN = [0, 188, 212]
const VERDE = [34, 197, 94]
const AMBAR = [180, 83, 9]
const GRIS = [120, 120, 120]

/**
 * Arma el PDF del comprobante y devuelve el documento de jsPDF con su nombre.
 * @param r        la reserva (nro, empresa, cancha, deporte, fecha, fechaISO,
 *                 horaInicio, horaFin, monto, confirmadoPor)
 * @param usuario  { nombre, email }
 */
export async function armarComprobantePDF(r, usuario, { ahora = new Date() } = {}) {
  const { jsPDF } = await import('jspdf')
  // Formato A5: un comprobante no necesita una hoja entera
  const doc = new jsPDF({ unit: 'mm', format: 'a5' })
  const ANCHO = doc.internal.pageSize.getWidth()
  const ALTO = doc.internal.pageSize.getHeight()
  const M = 12
  const W = ANCHO - 2 * M

  // ── Cabecera roja ──
  doc.setFillColor(...ROJO); doc.rect(0, 0, ANCHO, 30, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18)
  doc.setTextColor(255); doc.text('SPORT', M, 13)
  doc.setTextColor(...CIAN); doc.text('IKA', M + doc.getTextWidth('SPORT'), 13)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(235)
  doc.text('Plataforma deportiva - Cochabamba', M, 19)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(255)
  doc.text('COMPROBANTE DE RESERVA', M, 25.5)

  // Sello «Confirmada»
  const sello = 'CONFIRMADA'
  doc.setFontSize(8.5)
  const sw = doc.getTextWidth(sello) + 8
  doc.setFillColor(255); doc.setDrawColor(...VERDE); doc.setLineWidth(0.5)
  doc.roundedRect(ANCHO - M - sw, 9, sw, 7, 3.5, 3.5, 'FD')
  doc.setTextColor(21, 128, 61); doc.text(sello, ANCHO - M - sw / 2, 13.8, { align: 'center' })

  let y = 38

  // ── Número de reserva ──
  doc.setFillColor(248, 248, 248); doc.setDrawColor(225); doc.setLineWidth(0.2)
  doc.roundedRect(M, y, W, 17, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIS)
  doc.text('N° DE RESERVA', M + 5, y + 6)
  doc.setFont('courier', 'bold'); doc.setFontSize(15); doc.setTextColor(...ROJO)
  doc.text(limpio(r.nro || '-'), M + 5, y + 13)
  y += 25

  const seccion = (titulo) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...GRIS)
    doc.text(titulo, M, y)
    doc.setDrawColor(230); doc.line(M, y + 2, ANCHO - M, y + 2)
    y += 8
  }
  const fila = (etiqueta, valor) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...GRIS)
    doc.text(etiqueta, M, y)
    doc.setFont('helvetica', 'bold'); doc.setTextColor(25)
    const lineas = doc.splitTextToSize(limpio(valor) || '-', W - 32)
    doc.text(lineas, ANCHO - M, y, { align: 'right' })
    y += 6.5 + (lineas.length - 1) * 4.5
  }

  seccion('DATOS DEL USUARIO')
  fila('Nombre', usuario?.nombre)
  fila('Correo', usuario?.email)
  y += 2

  seccion('DETALLE DE LA RESERVA')
  fila('Complejo', r.empresa)
  fila('Cancha', r.cancha)
  fila('Deporte', r.deporte)
  fila('Fecha', r.fechaISO ? fechaConDia(r.fechaISO) : r.fecha)
  fila('Horario', (r.horaInicio || '') + ' - ' + (r.horaFin || ''))
  y += 1

  // ── Monto pagado ──
  doc.setFillColor(255, 251, 240); doc.setDrawColor(243, 208, 138)
  doc.roundedRect(M, y, W, 16, 2, 2, 'FD')
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...GRIS)
  doc.text('Monto pagado', M + 5, y + 10)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...AMBAR)
  doc.text('Bs. ' + montoBs(r.monto || 0), ANCHO - M - 5, y + 10.5, { align: 'right' })
  y += 24

  // ── Quién la confirmó ──
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIS)
  doc.text('Confirmado por', M, y)
  doc.setFontSize(9.5); doc.setTextColor(60)
  // Solo el nombre: la fecha que trae la reserva es la del partido («Hoy»), no la de la confirmación
  doc.text(limpio(r.confirmadoPor) || '-', M, y + 5)

  // ── Pie ──
  const marca = ahora.toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit',
    year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  doc.setDrawColor(225); doc.line(M, ALTO - 20, ANCHO - M, ALTO - 20)
  doc.setFontSize(7.5); doc.setTextColor(...GRIS)
  doc.text('Este documento es un comprobante digital generado por la plataforma SPORTIKA.', ANCHO / 2, ALTO - 14, { align: 'center' })
  doc.text(limpio('Descargado el ' + marca + ' · Cochabamba, Bolivia'), ANCHO / 2, ALTO - 9.5, { align: 'center' })

  const nombreArchivo = 'Comprobante ' + limpio(r.nro || 'reserva').replace(/[\\/:*?"<>|]/g, '') + '.pdf'
  return { doc, nombreArchivo }
}

/** Arma el comprobante y lo descarga. */
export async function descargarComprobantePDF(r, usuario, opciones) {
  const { doc, nombreArchivo } = await armarComprobantePDF(r, usuario, opciones)
  doc.save(nombreArchivo)
  return nombreArchivo
}
