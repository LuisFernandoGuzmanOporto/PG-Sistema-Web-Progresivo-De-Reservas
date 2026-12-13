import { podioDelTorneo } from '../lib/podio'

/**
 * El podio de un torneo terminado, arriba de su ficha: campeón, subcampeón y
 * tercero con su premio, y cómo llegó el campeón (Fernando, 13/12/2026).
 */
export default function PodioTorneo({ torneo, onVerResultados }) {
  const podio = podioDelTorneo(torneo)
  if (!podio) return null
  const premios = torneo.premios || {}
  const fila = (nombre) => podio.tabla?.find(f => f.nombre === nombre)
  const detalleLiga = (nombre) => {
    const f = fila(nombre)
    return f ? `${f.pts} pts · ${f.pg} G ${f.pe} E ${f.pp} P` : null
  }

  const Puesto = ({ icono, titulo, nombres, premio, grande }) => nombres?.length ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: grande ? '14px 16px' : '10px 14px',
      borderRadius: 12, background: grande ? 'rgba(245,158,11,0.12)' : 'rgba(255,255,255,0.03)',
      border: '1px solid ' + (grande ? 'rgba(245,158,11,0.45)' : '#2a2a2a') }}>
      <span style={{ fontSize: grande ? '2.2rem' : '1.5rem', lineHeight: 1 }}>{icono}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: '0.7rem', color: grande ? '#f59e0b' : '#9a9a9a', fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase' }}>{titulo}</p>
        <p style={{ fontFamily: 'Bebas Neue', fontSize: grande ? '1.6rem' : '1.15rem', color: '#f5f5f5', lineHeight: 1.1 }}>
          {nombres.join(' y ')}
        </p>
        {nombres.length === 1 && detalleLiga(nombres[0]) && (
          <p style={{ fontSize: '0.74rem', color: '#a3a3a3' }}>{detalleLiga(nombres[0])}</p>
        )}
      </div>
      {premio && (
        <span style={{ fontSize: '0.74rem', color: '#d4d4d4', textAlign: 'right', maxWidth: 140 }}>{premio}</span>
      )}
    </div>
  ) : null

  return (
    <div className="card" style={{ padding: 18, marginBottom: 16, border: '1px solid rgba(245,158,11,0.3)',
      background: 'linear-gradient(160deg, rgba(245,158,11,0.08), rgba(0,0,0,0))' }}>
      <p style={{ fontFamily: 'Bebas Neue', fontSize: '1.2rem', color: '#f5f5f5', letterSpacing: 1, marginBottom: 12 }}>
        🏆 Así terminó {torneo.nombre}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Puesto grande icono="🏆" titulo="Campeón" nombres={[podio.campeon]} premio={premios.primero} />
        <Puesto icono="🥈" titulo="Subcampeón" nombres={podio.subcampeon ? [podio.subcampeon] : []} premio={premios.segundo} />
        <Puesto icono="🥉" titulo={podio.terceros.length > 1 ? 'Terceros (comparten el puesto)' : 'Tercer puesto'}
          nombres={podio.terceros} premio={premios.tercero} />
      </div>

      {podio.camino.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <p style={{ fontSize: '0.74rem', color: '#9a9a9a', fontWeight: 700, marginBottom: 6 }}>Cómo llegó {podio.campeon} al título</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {podio.camino.map((c, i) => (
              <p key={i} style={{ fontSize: '0.8rem', color: '#d4d4d4' }}>
                <strong style={{ color: '#f59e0b' }}>{c.etapa}:</strong> ganó {c.marcador} a {c.rival}
              </p>
            ))}
          </div>
        </div>
      )}

      {onVerResultados && (
        <button className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={onVerResultados}>
          {podio.tabla ? '📊 Ver la tabla y todos los partidos' : '🏆 Ver el cuadro y todos los partidos'}
        </button>
      )}
    </div>
  )
}
