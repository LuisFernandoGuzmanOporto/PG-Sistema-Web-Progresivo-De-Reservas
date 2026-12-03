import { useState } from 'react'
import { supabase } from '../lib/supabase'
import CasillaTerminos from './CasillaTerminos'

// ─────────────────────────────────────────────────────────────────────────────
// UN ÚLTIMO PASO: ACEPTAR LOS TÉRMINOS
//
// Con Google se entra con un clic, desde «Iniciar sesión» o «Registrarse», y
// Google no pasa por nuestra casilla. Por eso, la primera vez que una cuenta
// de Google entra sin haber aceptado, se le muestra esta pantalla antes que
// cualquier otra. Al aceptar se guarda la fecha (acepto_terminos_en) y no
// vuelve a aparecer.
//
// La muestra RutaProtegida en el lugar de la pantalla pedida, así que al
// aceptar la persona sigue justo a donde iba.
// ─────────────────────────────────────────────────────────────────────────────

/** Una cuenta creada con Google que todavía no aceptó los términos. */
export function faltaAceptarTerminos(usuario) {
  if (!usuario) return false
  return usuario.app_metadata?.provider === 'google' && !usuario.user_metadata?.acepto_terminos_en
}

const ERROR = 'Para continuar debes aceptar los Términos de Servicio y la Política de Privacidad.'

export default function AceptarTerminos({ nombre, salir }) {
  const [acepta, setAcepta]   = useState(false)
  const [error, setError]     = useState(null)
  const [guardando, setGuard] = useState(false)

  const continuar = async () => {
    if (!acepta) { setError(ERROR); return }
    setGuard(true)
    setError(null)
    // Al guardar, Supabase avisa el cambio de la cuenta, la sesión se
    // actualiza y RutaProtegida deja pasar a la pantalla que se pidió.
    const { error: e } = await supabase.auth.updateUser({
      data: { acepto_terminos_en: new Date().toISOString() },
    })
    if (e) {
      setError('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')
      setGuard(false)
    }
  }

  const primerNombre = (nombre || '').trim().split(/\s+/)[0]

  return (
    <div style={{
      minHeight: '100vh', background: '#0f0f0f', display: 'flex',
      alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'Outfit, sans-serif',
    }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <span style={{ fontFamily: 'Bebas Neue', fontSize: '2.5rem', letterSpacing: 4, color: '#f5f5f5' }}>
            SPORT<span style={{ color: '#00BCD4' }}>IKA</span>
          </span>
        </div>

        <div style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 20, padding: 32 }}>
          <h1 style={{ fontFamily: 'Bebas Neue', fontSize: '1.8rem', color: '#f5f5f5', marginBottom: 6, fontWeight: 400 }}>
            UN ÚLTIMO PASO
          </h1>
          <p style={{ color: '#999', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: 22 }}>
            {primerNombre ? `Hola, ${primerNombre}. ` : ''}Antes de continuar, lee y acepta las
            reglas de SPORTIKA y cómo cuidamos tus datos. Solo te lo pedimos esta vez.
          </p>

          <CasillaTerminos marcada={acepta} error={error}
            onCambiar={v => { setAcepta(v); setError(null) }} />

          <button className="btn btn-primary" onClick={continuar} disabled={guardando}
            style={{ width: '100%', justifyContent: 'center', marginTop: 20, opacity: guardando ? 0.6 : 1 }}>
            {guardando ? 'Guardando…' : 'Continuar'}
          </button>

          <button onClick={salir}
            style={{ display: 'block', margin: '14px auto 0', background: 'none', border: 'none',
              color: '#777', fontSize: '0.82rem', fontFamily: 'Outfit', cursor: 'pointer' }}>
            No acepto, cerrar sesión
          </button>
        </div>
      </div>
    </div>
  )
}
