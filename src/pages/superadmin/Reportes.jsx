import { useSearchParams } from 'react-router-dom'
import Layout from '../../components/layout/Layout'
import { EMPRESAS, estadisticasDe, canchasDeEmpresa, reservasDeEmpresa, torneosDeEmpresa,
         calificacionesDeEmpresa, promedioEstrellas, torneoActivo } from '../../lib/datos'
import { montoBs } from '../../lib/dinero'
import { Titulo, Tarjetas, Vacio } from './comun'
import ReporteComplejo from './ReporteComplejo'

/**
 * Dos vistas: todos los complejos lado a lado, o el reporte completo de uno
 * (con vista previa y PDF). La vista y el complejo van en la dirección
 * (?vista=complejo&complejo=ID) para poder llegar directo desde otra pantalla.
 */
export default function Reportes() {
  const [params, setParams] = useSearchParams()
  const vista = params.get('vista') === 'complejo' || params.get('complejo') ? 'complejo' : 'comparar'
  const cambiar = (v) => {
    const p = new URLSearchParams(params)
    if (v === 'complejo') p.set('vista', 'complejo'); else { p.delete('vista'); p.delete('complejo') }
    setParams(p, { replace: true })
  }

  return (
    <Layout role="superadmin">
      <Titulo icono="📈" texto="Reportes" sub={vista === 'complejo'
        ? 'Todo lo de un complejo en un período, cancha por cancha, para ver y descargar en PDF'
        : 'Cómo le va a cada complejo, uno al lado del otro'} />
      <div className="tabs" role="tablist" style={{ marginBottom: 18, width: 'fit-content', maxWidth: '100%' }}>
        <button role="tab" aria-selected={vista === 'comparar'} className={'tab' + (vista === 'comparar' ? ' active' : '')}
          onClick={() => cambiar('comparar')}>📊 Comparar</button>
        <button role="tab" aria-selected={vista === 'complejo'} className={'tab' + (vista === 'complejo' ? ' active' : '')}
          onClick={() => cambiar('complejo')}>📄 Por complejo</button>
      </div>
      {vista === 'complejo' ? <ReporteComplejo /> : (
        <CompararComplejos onVer={(id) => setParams({ vista: 'complejo', complejo: String(id) }, { replace: true })} />
      )}
    </Layout>
  )
}

/**
 * Cómo le va a cada complejo en el mes: reservas, horas vendidas, ingresos y
 * ocupación. Son las mismas cuentas del panel de cada complejo (carga.js),
 * puestas una al lado de la otra.
 */
function CompararComplejos({ onVer }) {
  const filas = EMPRESAS
    .filter(e => e.estado === 'activo' || e.estado === 'suspendido')
    .map(e => {
      const est = estadisticasDe(e.id)
      const cals = calificacionesDeEmpresa(e.id)
      return {
        e, est,
        canchas: canchasDeEmpresa(e.id).length,
        reservasTotales: reservasDeEmpresa(e.id).filter(r => r.origen !== 'torneo').length,
        torneos: torneosDeEmpresa(e.id).filter(torneoActivo).length,
        prom: cals.length ? Number(promedioEstrellas(cals)) : null,
      }
    })
    .sort((a, b) => (b.est.cobradoMes - a.est.cobradoMes) || (b.est.ingresoMes - a.est.ingresoMes))

  const total = (f) => filas.reduce((s, x) => s + (Number(f(x)) || 0), 0)
  const periodo = filas[0]?.est.periodo || 'Este mes'
  // Lo mismo que el dashboard de cada complejo: lo cobrado en el mes (para el
  // día que sea) y lo que deja lo que se juega en el mes (13/12/2026)
  const maxIngreso = Math.max(1, ...filas.map(x => x.est.cobradoMes))

  return (
    <>
      <p style={{ color: '#888', fontSize: '0.8rem', marginBottom: 14 }}>{periodo}</p>

      <Tarjetas items={[
        { label: 'Cobrado este mes', value: 'Bs. ' + montoBs(total(x => x.est.cobradoMes)), icon: '💰',
          sub: 'Reservas Bs. ' + montoBs(total(x => x.est.cobradoReservas)) + ' · Torneos Bs. ' + montoBs(total(x => x.est.cobradoTorneos)) },
        { label: 'Ingresos de lo jugado', value: 'Bs. ' + montoBs(total(x => x.est.ingresoMes)), icon: '📅', sub: 'reservas que se juegan este mes' },
        { label: 'Reservas confirmadas', value: total(x => x.est.totalReservas), icon: '✅',
          sub: String(Math.round(total(x => x.est.horasVendidas) * 10) / 10).replace('.', ',') + ' horas vendidas' },
        { label: 'No se presentaron', value: total(x => x.est.noShow), icon: '🚫', sub: total(x => x.est.canceladas) + ' canceladas o rechazadas' },
      ]} />

      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <h3 className="section-title" style={{ fontSize: '1rem', marginBottom: 14 }}>💰 Cobrado este mes por complejo</h3>
        {filas.length === 0 ? <Vacio texto="Todavía no hay complejos aprobados" /> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filas.map(x => (
              <div key={x.e.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontSize: '0.84rem', color: '#f5f5f5', fontWeight: 600 }}>{x.e.nombre}</span>
                  <span style={{ fontSize: '0.84rem', color: '#f59e0b', fontWeight: 700 }}>Bs. {montoBs(x.est.cobradoMes)}</span>
                </div>
                <div style={{ height: 8, background: '#2a2a2a', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: (x.est.cobradoMes / maxIngreso * 100) + '%', borderRadius: 4, background: 'linear-gradient(90deg,#8B0000,#f59e0b)' }} />
                </div>
                <p style={{ fontSize: '0.72rem', color: '#9a9a9a', marginTop: 4 }}>
                  Reservas Bs. {montoBs(x.est.cobradoReservas)} · Torneos Bs. {montoBs(x.est.cobradoTorneos)} · De lo jugado Bs. {montoBs(x.est.ingresoMes)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="table-container">
          <table>
            <thead>
              <tr><th>Complejo</th><th>Canchas</th><th>Reservas del mes</th><th>Horas vendidas</th><th>Ocupación</th>
                  <th>Cobrado</th><th>De lo jugado</th><th>No se presentaron</th><th>Torneos activos</th><th>Calificación</th></tr>
            </thead>
            <tbody>
              {filas.map(x => (
                <tr key={x.e.id}>
                  <td>
                    <p style={{ color: '#f5f5f5', fontWeight: 600 }}>{x.e.nombre}</p>
                    {x.e.estado !== 'activo' && <p style={{ color: '#ef4444', fontSize: '0.72rem' }}>{x.e.estado}</p>}
                    <button className="btn btn-ghost btn-sm" style={{ padding: '2px 0', fontSize: '0.72rem' }}
                      onClick={() => onVer(x.e.id)}>📄 Ver su reporte</button>
                  </td>
                  <td style={{ color: '#ccc' }}>{x.canchas}</td>
                  <td style={{ color: '#ccc' }}>{x.est.totalReservas} <span style={{ color: '#555', fontSize: '0.72rem' }}>· {x.reservasTotales} en total</span></td>
                  <td style={{ color: '#ccc' }}>{String(Math.round(x.est.horasVendidas * 10) / 10).replace('.', ',')}</td>
                  <td style={{ color: x.est.ocupacion >= 50 ? '#22c55e' : x.est.ocupacion >= 20 ? '#f59e0b' : '#888', fontWeight: 700 }}>
                    {String(x.est.ocupacion).replace('.', ',')}%
                  </td>
                  <td style={{ color: '#f59e0b', fontWeight: 700 }}>Bs. {montoBs(x.est.cobradoMes)}</td>
                  <td style={{ color: '#ccc' }}>Bs. {montoBs(x.est.ingresoMes)}</td>
                  <td style={{ color: x.est.noShow ? '#ef4444' : '#666' }}>{x.est.noShow}</td>
                  <td style={{ color: '#ccc' }}>{x.torneos}</td>
                  <td style={{ color: x.prom === null ? '#666' : x.prom < 3 ? '#ef4444' : '#f59e0b' }}>{x.prom === null ? '—' : '★ ' + String(x.prom).replace('.', ',')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p style={{ color: '#9a9a9a', fontSize: '0.78rem', marginTop: 12, lineHeight: 1.6 }}>
        <strong>Cobrado</strong>: lo que cada complejo aprobó este mes, sea para el día que sea (reservas, la cancha que
        pagan los torneos de clientes y las inscripciones de sus torneos). <strong>De lo jugado</strong>: las reservas
        que se juegan este mes. Las horas de un torneo del propio complejo no son ingreso.
        La ocupación compara las horas vendidas con las que cada complejo podría vender en el mes.
      </p>
    </>
  )
}
