import { MensajeCampo } from './Validacion'

// ─────────────────────────────────────────────────────────────────────────────
// CASILLA DE TÉRMINOS Y PRIVACIDAD
//
// Sin marcarla no se crea la cuenta. Antes había solo una frase gris debajo
// del formulario («al continuar aceptas…»), que casi nadie veía; con la
// casilla la persona acepta a propósito, y la fecha queda guardada en su
// cuenta (acepto_terminos_en).
//
// Los enlaces abren en otra pestaña para no perder lo que ya escribió.
// ─────────────────────────────────────────────────────────────────────────────

export const ERROR_TERMINOS = 'Para crear tu cuenta debes aceptar los Términos de Servicio y la Política de Privacidad.'

const enlace = { color: '#00BCD4', textDecoration: 'underline' }

export default function CasillaTerminos({ marcada, onCambiar, error }) {
  return (
    <div>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input
          type="checkbox" id="campo-terminos"
          checked={marcada} onChange={e => onCambiar(e.target.checked)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'error-terminos' : undefined}
          style={{
            flex: 'none', width: 17, height: 17, marginTop: 2, cursor: 'pointer',
            accentColor: '#00BCD4',
            outline: error ? '2px solid #ef4444' : 'none', outlineOffset: 1, borderRadius: 4,
          }}
        />
        <span style={{ color: '#bbb', fontSize: '0.84rem', lineHeight: 1.5 }}>
          He leído y acepto los{' '}
          <a href="/terminos" target="_blank" rel="noopener noreferrer" style={enlace}>Términos de Servicio</a>
          {' '}y la{' '}
          <a href="/privacidad" target="_blank" rel="noopener noreferrer" style={enlace}>Política de Privacidad</a>
          {' '}de SPORTIKA
        </span>
      </label>
      <MensajeCampo nombre="terminos" error={error} />
    </div>
  )
}
