// ─────────────────────────────────────────────────────────────────────────────
// Íconos dibujados de cada deporte.
//
// Antes eran emojis, y un emoji se ve distinto en cada teléfono: el wally ni
// siquiera tiene uno (salía una raqueta). Pedido de Fernando, 13/12/2026.
// ─────────────────────────────────────────────────────────────────────────────

const DIBUJOS = {
  'Fútbol': (
    <>
      <circle cx="16" cy="16" r="13" fill="#f5f5f5" stroke="#1f1f1f" strokeWidth="1.5" />
      <path d="M16 9.5l5 3.6-1.9 5.9h-6.2L11 13.1z" fill="#1f1f1f" />
      <path d="M16 9.5V4M21 13.1l5.2-1.8M19.1 19l3.3 4.5M12.9 19l-3.3 4.5M11 13.1l-5.2-1.8"
        stroke="#1f1f1f" strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  'Wally': (
    <>
      {/* el wally se juega con una pelota como la de vóley (Fernando, 13/12):
          el mismo dibujo, en celeste y rojo para no confundirlo con el vóley */}
      <circle cx="16" cy="16" r="13" fill="#e0f7fa" />
      <path d="M16 3c-1.6 6 0 10.5 0 13 4 2.5 9 2.2 12.6-.7M16 16c-4 2.4-6.6 6.8-6.4 11.6M16 16C11 14 6 14.6 3.4 17.6"
        stroke="#00BCD4" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M21 4.2c-1.2 4.2-.5 8.2 2 11.5M5.2 8.6c3.8.4 7 2.3 9.2 5.4" stroke="#dc2626" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="16" cy="16" r="13" fill="none" stroke="#1f1f1f" strokeWidth="1.2" />
    </>
  ),
  'Pádel': (
    <>
      <g transform="rotate(-30 16 16)">
        <path d="M16 2.5c5.2 0 8.5 3.6 8.5 8.6 0 4.6-3.2 7.9-6.4 9.2V23h-4.2v-2.7c-3.2-1.3-6.4-4.6-6.4-9.2 0-5 3.3-8.6 8.5-8.6z"
          fill="#ef4444" />
        {[[13, 8], [16, 7], [19, 8], [12.5, 11], [15.5, 10.5], [18.5, 11], [14, 14], [17, 14]].map(([x, y]) =>
          <circle key={x + '-' + y} cx={x} cy={y} r="0.95" fill="#7f1d1d" />)}
        <rect x="14.3" y="22.5" width="3.4" height="7" rx="1.4" fill="#f5f5f5" />
      </g>
    </>
  ),
  'Básquetbol': (
    <>
      <circle cx="16" cy="16" r="13" fill="#f97316" />
      <path d="M3 16h26M16 3v26M6.5 6.8c4.5 4 4.5 14.4 0 18.4M25.5 6.8c-4.5 4-4.5 14.4 0 18.4"
        stroke="#1f1f1f" strokeWidth="1.4" fill="none" />
    </>
  ),
  'Voleibol': (
    <>
      <circle cx="16" cy="16" r="13" fill="#f5f5f5" />
      <path d="M16 3c-1.6 6 0 10.5 0 13 4 2.5 9 2.2 12.6-.7M16 16c-4 2.4-6.6 6.8-6.4 11.6M16 16C11 14 6 14.6 3.4 17.6"
        stroke="#2563eb" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M21 4.2c-1.2 4.2-.5 8.2 2 11.5M5.2 8.6c3.8.4 7 2.3 9.2 5.4" stroke="#f59e0b" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="16" cy="16" r="13" fill="none" stroke="#1f1f1f" strokeWidth="1.2" />
    </>
  ),
  'Tenis': (
    <>
      <circle cx="16" cy="16" r="13" fill="#d9f99d" />
      <circle cx="16" cy="16" r="13" fill="#bef264" opacity="0.7" />
      <path d="M5.2 8.6c5 2.2 5 12.6 0 14.8M26.8 8.6c-5 2.2-5 12.6 0 14.8"
        stroke="#f5f5f5" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </>
  ),
}
// Como vienen escritos en distintos lugares
DIBUJOS['Futbol'] = DIBUJOS['Fútbol']
DIBUJOS['Padel'] = DIBUJOS['Pádel']
DIBUJOS['Basquetbol'] = DIBUJOS['Básquetbol']

export default function IconoDeporte({ deporte, tamano = 32 }) {
  const dibujo = DIBUJOS[deporte]
  if (!dibujo) return null
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 32 32" role="img" aria-label={deporte}
      style={{ flexShrink: 0, display: 'block' }}>
      {dibujo}
    </svg>
  )
}
