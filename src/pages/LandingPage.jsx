import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import IconoDeporte from '../components/IconoDeporte'


const FEATURES = [
  {
    icon: '🏟️',
    title: 'Reserva Canchas',
    desc: 'Encuentra y reserva canchas deportivas en Cochabamba en segundos.',
    color: '#8B0000',
    items: ['Horarios libres al día', 'Pago con QR', 'Aviso cuando el complejo confirma']
  },
  {
    icon: '⚽',
    title: 'Organiza Partidos',
    desc: 'Crea o únete a partidos espontáneos cerca de ti.',
    color: '#00BCD4',
    items: ['Partidos por deporte', 'Cupos disponibles', 'Apuestas sociales']
  },
  {
    icon: '🏆',
    title: 'Torneos',
    desc: 'Inscribe a tu equipo y sigue cada partido en vivo.',
    color: '#f59e0b',
    items: ['Inscripción de equipos', 'Tabla de posiciones', 'Resultados en vivo']
  },
  {
    icon: '⭐',
    title: 'Gana Puntos',
    desc: 'Acumula puntos por cada actividad y canjéalos por beneficios.',
    color: '#22c55e',
    items: ['Puntos por reservas', 'Puntos por torneos', 'Descuentos exclusivos']
  }
]

// Los deportes que el sistema maneja hoy. Si se agrega uno nuevo,
// se agrega aqui y en las canchas de datos.js.
const SPORTS = ['Fútbol', 'Wally', 'Pádel', 'Básquetbol', 'Voleibol', 'Tenis']
// El color con que se ilumina cada tarjeta al pasarle el mouse o tocarla
const COLOR_DEPORTE = {
  'Fútbol': '#22c55e', 'Wally': '#00BCD4', 'Pádel': '#a855f7',
  'Básquetbol': '#f97316', 'Voleibol': '#3b82f6', 'Tenis': '#c6e03a',
}

// ── «Así se ve»: tres pantallas dibujadas con datos de ejemplo ──────────────
// La portada es pública: una captura real mostraría nombres y reservas de
// personas. Estas imitan las pantallas de la aplicación con datos inventados.
const HORAS = [
  ['17:00', 'Libre', '#22c55e'], ['18:00', '✓ Elegida', '#00BCD4'], ['19:00', '✓ Elegida', '#00BCD4'],
  ['20:00', 'Reservado', '#888'], ['21:00', '🏆 Torneo', '#f59e0b'],
]

function PantallaCalendario() {
  return (
    <div className="telefono-pantalla">
      <p style={{ fontFamily: 'Bebas Neue', fontSize: '1.05rem', color: '#f5f5f5', letterSpacing: 0.5 }}>Cancha de Fútbol 5</p>
      <p style={{ color: '#9a9a9a', marginTop: -6 }}>Jueves 18 · Bs. 90 la hora</p>
      {HORAS.map(([h, t, c]) => (
        <div key={h} className="telefono-hora" style={c === '#00BCD4' ? { borderColor: 'rgba(0,188,212,0.5)', background: 'rgba(0,188,212,0.1)' } : null}>
          <span style={{ color: '#bdbdbd' }}>{h}</span><span style={{ color: c, fontWeight: 600 }}>{t}</span>
        </div>
      ))}
      <div style={{ marginTop: 'auto', padding: '9px 10px', borderRadius: 10, background: '#8B0000', color: '#fff', textAlign: 'center', fontWeight: 700 }}>
        Apartar 2 horas · Bs. 180
      </div>
    </div>
  )
}

function PantallaQR() {
  // Un QR de mentira: un patrón fijo de cuadritos, no lleva a ningún pago
  // con los tres cuadrados de las esquinas, como uno de verdad
  const celdas = Array.from({ length: 121 }, (_, i) => {
    const f = Math.floor(i / 11), c = i % 11
    const esquina = (f < 3 && c < 3) || (f < 3 && c > 7) || (f > 7 && c < 3)
    if (esquina) return true
    if (f === 3 || c === 3 || (f < 4 && c === 7) || (f === 7 && c < 4)) return false
    return ((f * 31 + c * 17 + f * c * 7) % 5) < 2
  })
  return (
    <div className="telefono-pantalla" style={{ alignItems: 'center', textAlign: 'center' }}>
      <p style={{ fontFamily: 'Bebas Neue', fontSize: '1.05rem', color: '#f5f5f5' }}>Paga con el QR del complejo</p>
      <p style={{ color: '#9a9a9a', marginTop: -6 }}>La hora queda a tu nombre</p>
      <div style={{ fontFamily: 'Bebas Neue', fontSize: '1.9rem', color: '#f59e0b', lineHeight: 1 }}>09:42</div>
      <div style={{ background: '#fff', padding: 8, borderRadius: 10, display: 'grid', gridTemplateColumns: 'repeat(11, 9px)', gap: 1 }} aria-hidden="true">
        {celdas.map((n, i) => <span key={i} style={{ width: 9, height: 9, background: n ? '#111' : '#fff' }} />)}
      </div>
      <p style={{ color: '#bdbdbd' }}>Total: <strong style={{ color: '#f5f5f5' }}>Bs. 180</strong></p>
      <div style={{ marginTop: 'auto', width: '100%', padding: '9px 10px', borderRadius: 10, border: '1px dashed #3a3a3a', color: '#bdbdbd' }}>
        📎 Adjuntar comprobante
      </div>
    </div>
  )
}

function PantallaEnVivo() {
  return (
    <div className="telefono-pantalla">
      <p style={{ color: '#ef4444', fontWeight: 700 }}>🔴 EN VIVO · Final</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', textAlign: 'center', padding: '10px 0' }}>
        <span style={{ color: '#f5f5f5', fontWeight: 600 }}>Club Arocagua</span>
        <span style={{ fontFamily: 'Bebas Neue', fontSize: '2rem', color: '#f5f5f5', padding: '0 8px' }}>2 - 1</span>
        <span style={{ color: '#f5f5f5', fontWeight: 600 }}>Atlético Pacata</span>
      </div>
      {[['⚽', 'Gol · #9 Arocagua', "14'"], ['🟨', 'Amarilla · #5 Pacata', "22'"], ['⚽', 'Gol · #7 Pacata', "30'"], ['⚽', 'Gol · #9 Arocagua', "41'"]].map(([i, t, m]) => (
        <div key={t + m} className="telefono-hora"><span>{i} {t}</span><span style={{ color: '#ef4444' }}>{m}</span></div>
      ))}
      <p style={{ marginTop: 'auto', color: '#9a9a9a', textAlign: 'center' }}>Se actualiza solo cada 15 segundos</p>
    </div>
  )
}

const PASOS = [
  ['1', 'Elige cancha y hora', 'Mira las horas libres de cada complejo, del día que quieras.'],
  ['2', 'Paga con el QR', 'La hora queda apartada a tu nombre mientras pagas y subes el comprobante.'],
  ['3', 'Juega y suma puntos', 'El complejo confirma, te llega el aviso y cada reserva te da puntos.'],
]

export default function LandingPage() {
  const navigate = useNavigate()
  const [mobileMenu, setMobileMenu] = useState(false)

  // Las seis tarjetas de deportes entran una tras otra cuando la franja
  // aparece en pantalla (no antes, para que no se pierda la animación)
  const franjaDeportes = useRef(null)
  const [deportesVisibles, setDeportesVisibles] = useState(false)
  useEffect(() => {
    const el = franjaDeportes.current
    if (!el || typeof IntersectionObserver === 'undefined') { setDeportesVisibles(true); return }
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setDeportesVisibles(true); obs.disconnect() }
    }, { threshold: 0.25 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  // Los números son los de la base, no inventados: complejos aprobados, sus
  // canchas y los torneos publicados. Mientras llegan, no se muestra nada.
  const [cifras, setCifras] = useState(null)
  useEffect(() => {
    const contar = (tabla, columnas, filtro) =>
      supabase.from(tabla).select(columnas, { count: 'exact', head: true }).eq(...filtro).then(r => r.count)
    Promise.all([
      contar('empresas', 'id', ['estado', 'activo']),
      contar('canchas', 'id, empresas!inner(estado)', ['empresas.estado', 'activo']),
      contar('torneos', 'id, empresas!inner(estado)', ['empresas.estado', 'activo']),
    ])
      .then(([complejos, canchas, torneos]) => {
        if ([complejos, canchas, torneos].every(n => typeof n === 'number'))
          setCifras([[complejos, 'Complejos'], [canchas, 'Canchas'], [torneos, 'Torneos']])
      })
      .catch(() => {})
  }, [])

  return (
    <div style={{ background: '#0f0f0f', minHeight: '100vh' }}>

      {/* NAVBAR */}
      <nav className="navbar">
        <div className="logo">
          SPORT<span>IKA</span>
        </div>
        <div className="flex items-center gap-4" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Antes habia cuatro enlaces —Canchas, Torneos, Partidos, Recompensas—
              que apuntaban a anclas inexistentes. Prometian que se podia mirar
              todo eso sin entrar, y no se puede: son pantallas de la aplicacion
              y piden sesion. Un enlace que no lleva a ningun lado es peor que
              no tenerlo. */}
          <button className="btn btn-ghost btn-sm solo-escritorio"
            onClick={() => navigate('/registro-empresa')}
            style={{ color: '#999' }}>
            ¿Tienes un complejo?
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('/login')}>Iniciar Sesión</button>
          <button className="btn btn-accent btn-sm" onClick={() => navigate('/login')}>Registrarse</button>
        </div>
      </nav>

      {/* HERO */}
      {/* Lo de arriba entra en la primera pantalla también en una laptop con
          barra de favoritos: el título se achica según el alto de la ventana */}
      <section className="hero-bg" style={{ paddingTop: 'calc(clamp(84px, 14vh, 104px) + env(safe-area-inset-top))', paddingBottom: 64, minHeight: '92vh', display: 'flex', alignItems: 'center' }}>
        <div className="container portada-hero-grid" style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 60, alignItems: 'center' }}>
          <div style={{ animation: 'fadeIn 0.7s ease' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(0,188,212,0.1)', border: '1px solid rgba(0,188,212,0.3)', borderRadius: 100, padding: '6px 16px', marginBottom: 24 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00BCD4', display: 'inline-block', animation: 'pulse 2s infinite' }}></span>
              <span style={{ fontSize: '0.8rem', color: '#00BCD4', fontWeight: 600 }}>Cochabamba, Bolivia</span>
            </div>

            <h1 className="display-xl portada-titulo" style={{ color: '#f5f5f5', marginBottom: 8, fontFamily: 'Bebas Neue, sans-serif', lineHeight: 0.9 }}>
              EL DEPORTE
            </h1>
            <h1 className="display-xl portada-titulo gradient-text" style={{ marginBottom: 8, lineHeight: 0.9 }}>
              EN TUS
            </h1>
            <h1 className="display-xl portada-titulo" style={{ color: '#f5f5f5', marginBottom: 24, lineHeight: 0.9 }}>
              MANOS
            </h1>

            <p style={{ color: '#999', fontSize: '1.05rem', lineHeight: 1.7, maxWidth: 460, marginBottom: 36 }}>
              Reserva canchas, organiza partidos espontáneos y compite en torneos deportivos — todo desde una sola plataforma.
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-accent btn-lg" onClick={() => navigate('/login')}>
                🚀 Comenzar Gratis
              </button>
              {/* Antes «Ver Canchas», que mandaba al login sin decir por qué:
                  sin cuenta no se ven las canchas. Ahora baja a explicarlo. */}
              <button className="btn btn-outline btn-lg"
                onClick={() => document.getElementById('como-funciona')?.scrollIntoView({ behavior: 'smooth' })}>
                Cómo funciona
              </button>
            </div>

            {/* En el celular el «¿Tienes un complejo?» de arriba no entra junto
                a los otros dos botones: el dueño lo encuentra aquí */}
            <button className="portada-complejo-celular" onClick={() => navigate('/registro-empresa')}>
              🏢 ¿Tienes un complejo? <strong>Regístralo gratis →</strong>
            </button>

            <div style={{ display: 'flex', gap: 32, marginTop: 30, minHeight: 58 }}>
              {(cifras || []).map(([n, l]) => (
                <div key={l}>
                  <div style={{ fontFamily: 'Bebas Neue', fontSize: '2rem', color: '#f5f5f5' }}>{n}</div>
                  <div style={{ fontSize: '0.8rem', color: '#9a9a9a', fontWeight: 500 }}>{l}</div>
                </div>
              ))}
            </div>
          </div>

          {/* A la derecha, cómo se ve: antes eran seis botones de deportes que no
              hacían nada. Los deportes pasaron abajo, en una fila. */}
          <div className="portada-hero-telefono" style={{ animation: 'fadeIn 0.9s ease' }}>
            <div className="telefono"><PantallaCalendario /></div>
          </div>
        </div>
      </section>

      {/* DEPORTES: una franja propia, ordenada (en la portada quedaban 4 y 2,
          desparejos, y empujaban las cifras fuera de la pantalla) */}
      <section style={{ padding: '36px 0', background: '#0c0c0c', borderTop: '1px solid #1c1c1c', borderBottom: '1px solid #1c1c1c' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 24px' }}>
          <p style={{ textAlign: 'center', color: '#a3a3a3', fontSize: '0.8rem', fontWeight: 600, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 20 }}>
            Seis deportes en un solo lugar
          </p>
          <div ref={franjaDeportes} className={'portada-deportes' + (deportesVisibles ? ' visibles' : '')} aria-label="Deportes">
            {SPORTS.map((d, i) => (
              <div key={d} tabIndex={0} style={{ '--color': COLOR_DEPORTE[d], '--i': i }}>
                <span className="deporte-icono"><IconoDeporte deporte={d} tamano={40} /></span>
                <span>{d}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CÓMO FUNCIONA: el sistema en tres pasos */}
      <section id="como-funciona" style={{ padding: '90px 0 40px', background: '#0f0f0f', scrollMarginTop: 'calc(70px + env(safe-area-inset-top))' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 24px' }}>
          <div style={{ textAlign: 'center', marginBottom: 44 }}>
            <h2 className="display-md" style={{ fontFamily: 'Bebas Neue', color: '#f5f5f5', marginBottom: 12 }}>CÓMO FUNCIONA</h2>
            <p style={{ color: '#a3a3a3', fontSize: '1rem' }}>Reservar una cancha te toma menos de un minuto</p>
          </div>
          <div className="portada-pasos">
            {PASOS.map(([n, t, d]) => (
              <div key={n} className="card" style={{ padding: 24, display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <span style={{ flexShrink: 0, width: 40, height: 40, borderRadius: '50%', background: 'rgba(0,188,212,0.12)', border: '1px solid rgba(0,188,212,0.4)', color: '#00BCD4', fontFamily: 'Bebas Neue', fontSize: '1.4rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
                <div>
                  <h3 style={{ fontFamily: 'Bebas Neue', fontSize: '1.25rem', letterSpacing: 0.8, color: '#f5f5f5', marginBottom: 4 }}>{t}</h3>
                  <p style={{ color: '#a3a3a3', fontSize: '0.88rem', lineHeight: 1.6 }}>{d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ASÍ SE VE: tres pantallas de la aplicación, con datos de ejemplo */}
      <section style={{ padding: '60px 0 40px', background: '#0f0f0f' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 24px' }}>
          <div style={{ textAlign: 'center', marginBottom: 44 }}>
            <h2 className="display-md" style={{ fontFamily: 'Bebas Neue', color: '#f5f5f5', marginBottom: 12 }}>ASÍ SE VE</h2>
            <p style={{ color: '#a3a3a3', fontSize: '1rem' }}>En tu celular o en la computadora: se instala desde el navegador, sin tiendas</p>
            <p className="solo-celular" style={{ color: '#9a9a9a', fontSize: '0.8rem', marginTop: 6 }}>Desliza para ver las tres →</p>
          </div>
          <div className="portada-celulares">
            {[['Las horas libres al día', <PantallaCalendario key="c" />],
              ['El pago con QR, sin efectivo', <PantallaQR key="q" />],
              ['Los torneos en vivo', <PantallaEnVivo key="v" />]].map(([t, pantalla]) => (
              <div key={t} style={{ textAlign: 'center' }}>
                <div className="telefono">{pantalla}</div>
                <p style={{ color: '#d4d4d4', fontWeight: 600, marginTop: 18 }}>{t}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section style={{ padding: '100px 0', background: '#0f0f0f' }}>
        <div className="container" style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px' }}>
          <div style={{ textAlign: 'center', marginBottom: 60 }}>
            <h2 className="display-md" style={{ fontFamily: 'Bebas Neue', color: '#f5f5f5', marginBottom: 12 }}>
              TODO LO QUE NECESITAS
            </h2>
            <p style={{ color: '#a3a3a3', fontSize: '1rem' }}>Una plataforma completa para el deporte en Cochabamba</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
            {FEATURES.map((f, i) => (
              <div key={f.title} className="card portada-tarjeta" style={{ padding: 28, animationDelay: `${i * 0.1}s` }}>
                <div style={{ width: 52, height: 52, borderRadius: 14, background: f.color + '22', border: `1px solid ${f.color}44`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem', marginBottom: 16 }}>
                  {f.icon}
                </div>
                <h3 style={{ fontFamily: 'Bebas Neue', fontSize: '1.3rem', letterSpacing: 1, color: '#f5f5f5', marginBottom: 8 }}>{f.title}</h3>
                <p style={{ color: '#a8a8a8', fontSize: '0.88rem', lineHeight: 1.6, marginBottom: 16 }}>{f.desc}</p>
                <ul style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {f.items.map(item => (
                    <li key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#b5b5b5' }}>
                      <span style={{ color: f.color, fontWeight: 700 }}>✓</span> {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding: '80px 0', background: 'linear-gradient(135deg, #1a0000 0%, #001a1a 100%)', borderTop: '1px solid #222', borderBottom: '1px solid #222' }}>
        <div className="container" style={{ maxWidth: 700, margin: '0 auto', padding: '0 24px', textAlign: 'center' }}>
          <h2 className="display-md" style={{ fontFamily: 'Bebas Neue', color: '#f5f5f5', marginBottom: 16 }}>
            ¿LISTO PARA JUGAR?
          </h2>
          <p style={{ color: '#a8a8a8', marginBottom: 36, fontSize: '1rem' }}>
            Únete a Sportika y sé parte de la comunidad deportiva de Cochabamba
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-accent btn-lg" onClick={() => navigate('/login')}>
              Crear Cuenta Gratis
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => navigate('/login')}>
              Iniciar Sesión
            </button>
          </div>
        </div>
      </section>

      {/* REGISTRO EMPRESA */}
      <section style={{ padding: '80px 0', background: '#0f0f0f' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px' }}>
          <div className="cartel-empresas" style={{ background: 'linear-gradient(135deg, rgba(139,0,0,0.18) 0%, rgba(0,188,212,0.08) 100%)', border: '1px solid rgba(139,0,0,0.3)', borderRadius: 24, padding: '52px 60px', display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', gap: 40 }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 100, padding: '5px 14px', marginBottom: 18 }}>
                <span style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: 700 }}>🏢 PARA EMPRESAS DEPORTIVAS</span>
              </div>
              <h2 style={{ fontFamily: 'Bebas Neue', fontSize: 'clamp(1.8rem, 4vw, 2.8rem)', color: '#f5f5f5', marginBottom: 12, lineHeight: 1 }}>
                ¿TIENES UN COMPLEJO DEPORTIVO?
              </h2>
              <p style={{ color: '#b0b0b0', fontSize: '1rem', lineHeight: 1.7, maxWidth: 520, marginBottom: 20 }}>
                Registra tu empresa en Sportika y llega a los jugadores de Cochabamba. Gestiona tus canchas, reservas, torneos y entrenamientos desde un solo panel.
              </p>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                {['Gestión de reservas y pagos QR', 'Panel de administración completo', 'Visibilidad ante toda la comunidad'].map(b => (
                  <span key={b} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: '#a3a3a3' }}>
                    <span style={{ color: '#22c55e', fontWeight: 700 }}>✓</span> {b}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flexShrink: 0 }}>
              <button
                className="btn btn-primary btn-lg"
                onClick={() => navigate('/registro-empresa')}
                style={{ whiteSpace: 'nowrap', fontSize: '1rem' }}
              >
                🏢 Registrar mi empresa
              </button>
              {/* Casi no se leía (contraste 1,97); ahora pasa el mínimo de 4,5 */}
              <p style={{ color: '#a3a3a3', fontSize: '0.78rem', textAlign: 'center' }}>Gratis — el equipo Sportika lo revisará</p>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{ padding: '40px 24px', background: '#0a0a0a', borderTop: '1px solid #1a1a1a' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div className="logo" style={{ fontSize: '1.4rem' }}>SPORT<span>IKA</span></div>
            <p style={{ color: '#9a9a9a', fontSize: '0.8rem', marginTop: 4 }}>Hecho en Cochabamba para el deporte boliviano</p>
          </div>
          <p style={{ color: '#9a9a9a', fontSize: '0.8rem' }}>© {new Date().getFullYear()} Sportika · Cochabamba, Bolivia</p>
          {/* Enlaces que llevan a algo de verdad, ninguno a '#' */}
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <a onClick={() => document.getElementById('como-funciona')?.scrollIntoView({ behavior: 'smooth' })}
              style={{ color: '#a3a3a3', fontSize: '0.82rem', cursor: 'pointer' }}>Cómo funciona</a>
            <a onClick={() => navigate('/login')}
              style={{ color: '#a3a3a3', fontSize: '0.82rem', cursor: 'pointer' }}>Iniciar sesión</a>
            <a onClick={() => navigate('/registro-empresa')}
              style={{ color: '#a3a3a3', fontSize: '0.82rem', cursor: 'pointer' }}>Registrar mi complejo</a>
            <a onClick={() => navigate('/privacidad')}
              style={{ color: '#a3a3a3', fontSize: '0.82rem', cursor: 'pointer' }}>Privacidad</a>
            <a onClick={() => navigate('/terminos')}
              style={{ color: '#a3a3a3', fontSize: '0.82rem', cursor: 'pointer' }}>Términos</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
