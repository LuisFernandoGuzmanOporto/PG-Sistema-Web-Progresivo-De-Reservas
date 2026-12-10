import { useState, useEffect } from 'react'
import { estadoPush, activarPush, desactivarPush } from '../lib/push'

// ─────────────────────────────────────────────────────────────────────────────
// «ACTIVAR AVISOS EN ESTE DISPOSITIVO»
//
// Va arriba del panel de la campana. Los avisos se activan por dispositivo: el
// permiso lo da el navegador de ese teléfono o computadora, y el navegador
// solo lo pide si la persona toca un botón (no se puede pedir solo al entrar).
// ─────────────────────────────────────────────────────────────────────────────

const TEXTO = {
  'instalar-ios': 'Para recibir avisos en el iPhone, agrega SPORTIKA a tu pantalla de inicio: en Safari toca Compartir → «Agregar a pantalla de inicio» y ábrela desde el ícono.',
  'bloqueado': 'Bloqueaste los avisos de SPORTIKA. Para volver a recibirlos, permítelos en los ajustes del navegador o del teléfono.',
  'no-soportado': 'Este navegador no puede recibir avisos con la aplicación cerrada.',
}

export default function AvisosTelefono() {
  const [estado, setEstado] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { estadoPush().then(setEstado).catch(() => setEstado('no-soportado')) }, [])

  if (!estado) return null

  const cambiar = async () => {
    setOcupado(true); setError('')
    try {
      const r = estado === 'activo' ? await desactivarPush() : await activarPush()
      if (r.error) setError(r.error)
    } catch (e) {
      setError('No se pudo activar: ' + (e.message || e))
    }
    setEstado(await estadoPush())
    setOcupado(false)
  }

  const caja = {
    padding: '10px 14px', borderBottom: '1px solid #222',
    background: 'rgba(0,188,212,0.06)', fontFamily: 'Outfit',
  }

  if (TEXTO[estado]) {
    return (
      <div style={caja}>
        <p style={{ color: '#9adbe4', fontSize: '0.74rem', lineHeight: 1.5, margin: 0 }}>
          📱 {TEXTO[estado]}
        </p>
      </div>
    )
  }

  return (
    <div style={{ ...caja, display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ flex: 1, color: '#bbb', fontSize: '0.74rem', lineHeight: 1.45 }}>
        {estado === 'activo'
          ? '📱 Este dispositivo recibe avisos aunque SPORTIKA esté cerrada.'
          : '📱 Recibe estos avisos en el teléfono aunque SPORTIKA esté cerrada.'}
        {error && <span style={{ display: 'block', color: '#ff6b6b', marginTop: 4 }}>{error}</span>}
      </span>
      <button onClick={cambiar} disabled={ocupado}
        style={{
          flexShrink: 0, padding: '6px 10px', borderRadius: 7, cursor: 'pointer',
          fontFamily: 'Outfit', fontSize: '0.72rem', fontWeight: 700,
          border: estado === 'activo' ? '1px solid #333' : 'none',
          background: estado === 'activo' ? 'transparent' : '#00BCD4',
          color: estado === 'activo' ? '#999' : '#0f0f0f',
          opacity: ocupado ? 0.6 : 1,
        }}>
        {ocupado ? '…' : estado === 'activo' ? 'Desactivar' : 'Activar avisos'}
      </button>
    </div>
  )
}
