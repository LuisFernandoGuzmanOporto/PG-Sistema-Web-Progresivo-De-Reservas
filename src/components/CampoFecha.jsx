// ─────────────────────────────────────────────────────────────────────────────
// CAMPO DE FECHA QUE SE ENTIENDE EN EL IPHONE
//
// En el iPhone un campo de fecha vacío no muestra nada: ni un texto de ayuda
// ni un ícono, y no se nota que ahí va un calendario (revisión de Fernando en
// su celular, 12/12/2026: «Inscripciones hasta» y «Empieza el» parecían
// cajas vacías). Este campo dice «Toca para elegir la fecha» mientras está
// vacío; el ícono del calendario lo pone globals.css a todos los campos de
// fecha y hora.
//
// Se usa igual que un <input type="date">: value, onChange, min, max, id…
// ─────────────────────────────────────────────────────────────────────────────

export default function CampoFecha({ value, tipo = 'date', aviso, style, className = '', ...resto }) {
  const vacio = !value
  const texto = aviso || (tipo === 'time' ? 'Toca para elegir la hora' : 'Toca para elegir la fecha')
  return (
    <div style={{ position: 'relative', ...style }}>
      <input {...resto} type={tipo} value={value || ''}
        className={'input ' + className + (vacio ? ' campo-fecha-vacio' : '')}
        style={{ marginBottom: 0, width: '100%' }} />
      {vacio && (
        <span aria-hidden="true" style={{ position: 'absolute', left: 16, right: 44, top: '50%', transform: 'translateY(-50%)',
          color: '#666', fontSize: '0.92rem', pointerEvents: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {texto}
        </span>
      )}
    </div>
  )
}
