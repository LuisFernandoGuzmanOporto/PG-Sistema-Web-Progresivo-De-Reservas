// El logo del torneo (migraciones/081), o el emoji de su deporte si el
// organizador no subió ninguno. Pedido de Fernando (13/12/2026): con un logo
// el torneo se ve mejor en las listas, en su ficha y en «En vivo».
import { useEffect, useState } from 'react'
import { urlPublica, revisarArchivo, TIPOS_IMAGEN } from '../lib/archivos'

/**
 * `tam` es el lado en píxeles. `enLinea` lo deja del alto del texto, para
 * ponerlo delante del nombre («🏆 Copa…» pasa a «[logo] Copa…»). `tamEmoji`
 * es el tamaño del emoji cuando no hay logo, si tiene que ser otro.
 */
export default function LogoTorneo({ torneo, tam = 48, tamEmoji = null, enLinea = false, redondo = 10 }) {
  const [fallo, setFallo] = useState(false)
  const ruta = torneo?.logo
  // Si el logo cambia (se subió otro), se vuelve a intentar mostrarlo
  useEffect(() => { setFallo(false) }, [ruta])

  if (!ruta || fallo) {
    return enLinea
      ? <span aria-hidden="true">{torneo?.emoji || '🏆'}</span>
      : <span aria-hidden="true" style={{ fontSize: tamEmoji || Math.round(tam * 0.8), lineHeight: 1 }}>{torneo?.emoji || '🏆'}</span>
  }
  const lado = enLinea ? '1.25em' : tam
  return (
    <img src={urlPublica(ruta)} alt={'Logo de ' + (torneo?.nombre || 'el torneo')} onError={() => setFallo(true)}
      style={{ width: lado, height: lado, objectFit: 'cover', borderRadius: enLinea ? 4 : redondo,
        verticalAlign: enLinea ? '-0.25em' : undefined, flexShrink: 0, background: '#111' }} />
  )
}

/** Revisa la imagen elegida para el logo: null si está bien, o el motivo. */
export const revisarLogo = (archivo) =>
  revisarArchivo(archivo, { tipos: TIPOS_IMAGEN, limite: 5 * 1024 * 1024 })

/**
 * El campo para elegir el logo al crear el torneo. Opcional: sin logo se usa
 * el emoji del deporte. La imagen se sube recién al crear el torneo, porque su
 * carpeta lleva el id del torneo (como el QR).
 */
export function CampoLogoTorneo({ archivo, onElegir, error, emoji = '🏆' }) {
  const [vista, setVista] = useState(null)
  useEffect(() => {
    if (!archivo) { setVista(null); return }
    const url = URL.createObjectURL(archivo)
    setVista(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  return (
    <div className="form-group">
      <label className="form-label">🖼️ Logo del torneo <span style={{ color: '#555', fontWeight: 400 }}>(opcional)</span></label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, border: '2px dashed ' + (archivo ? '#22c55e' : '#2a2a2a'), borderRadius: 10 }}>
        <div style={{ width: 64, height: 64, borderRadius: 12, background: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
          {vista
            ? <img src={vista} alt="Vista previa del logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <span style={{ fontSize: '2.2rem' }}>{emoji}</span>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: '0.8rem', color: archivo ? '#22c55e' : '#888', marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {archivo ? '✓ ' + archivo.name : 'Sin logo se muestra el emoji del deporte'}
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', display: 'inline-flex' }}>
              {archivo ? 'Cambiar' : 'Subir logo'}
              <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                onChange={e => { onElegir(e.target.files?.[0] || null); e.target.value = '' }} />
            </label>
            {archivo && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onElegir(null)}>Quitar</button>
            )}
          </div>
        </div>
      </div>
      {error && <p style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: 6 }}>{error}</p>}
    </div>
  )
}
