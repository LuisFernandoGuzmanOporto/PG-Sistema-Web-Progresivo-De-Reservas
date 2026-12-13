import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { identidadDeRol, pts, EMPRESAS, empresaPorId, EMPLEADO_ACTUAL } from '../../lib/datos'
import { seccionesDelEmpleado } from '../../lib/seccionesEmpleado'
import { useAuth } from '../../lib/auth'
import Notificaciones from '../Notificaciones'
import Avatar from '../Avatar'

const USER_NAV = [
  { icon: '🏠', label: 'Inicio',          path: '/app/dashboard'       },
  { icon: '🏟️', label: 'Complejos',    path: '/app/inicio'          },
  { icon: '🏆', label: 'Torneos',         path: '/app/torneos'         },
  { icon: '⚽', label: 'Partidos',        path: '/app/partidos'        },
  { icon: '🏃', label: 'Entrenamientos',  path: '/app/entrenamientos'  },
  { icon: '⭐', label: 'Recompensas',     path: '/app/recompensas'     },
  { icon: '👤', label: 'Mi Perfil',       path: '/app/perfil'          },
]

const ADMIN_NAV = [
  { icon: '📊', label: 'Dashboard',      path: '/admin/dashboard'      },
  { icon: '🏟️', label: 'Mis Canchas',   path: '/admin/canchas'        },
  { icon: '📅', label: 'Reservas',       path: '/admin/reservas'       },
  { icon: '🏆', label: 'Torneos',        path: '/admin/torneos'        },
  { icon: '🏃', label: 'Entrenamientos', path: '/admin/entrenamientos' },
  { icon: '⭐', label: 'Recompensas',    path: '/admin/recompensas'     },
  { icon: '🏋️', label: 'Entrenadores',   path: '/admin/entrenadores'   },
  { icon: '🧑‍💼', label: 'Empleados',     path: '/admin/empleados'      },
  { icon: '★',  label: 'Calificaciones', path: '/admin/calificaciones'  },
  { icon: '👤', label: 'Mi cuenta',      path: '/mi-cuenta'            },
]

// El menú del empleado se arma con los permisos que el administrador le activó
// (ver seccionesDelEmpleado), más «Mi cuenta».
const EMPLEADO_CUENTA = { icon: '👤', label: 'Mi cuenta', path: '/mi-cuenta' }

// El super administrador ve todo, en tres partes:
//  · Plataforma: lo de todos los complejos juntos.
//  · Ver un complejo: elige uno y ve las mismas pantallas que su
//    administrador, en solo lectura.
//  · Su cuenta.
const SUPERADMIN_PLATAFORMA = [
  { icon: '📊', label: 'Dashboard',            path: '/superadmin/dashboard'  },
  { icon: '🏢', label: 'Empresas',             path: '/superadmin/empresas'   },
  { icon: '👥', label: 'Usuarios',             path: '/superadmin/usuarios'   },
  { icon: '📅', label: 'Reservas',             path: '/superadmin/reservas'   },
  { icon: '🏆', label: 'Torneos',              path: '/superadmin/torneos'    },
  { icon: '🔍', label: 'Consultar un horario', path: '/superadmin/horario'    },
  { icon: '💬', label: 'Reseñas y comentarios', path: '/superadmin/resenas'   },
  { icon: '📋', label: 'Bitácora',             path: '/superadmin/bitacora'   },
  { icon: '📈', label: 'Reportes',             path: '/superadmin/reportes'   },
]

// Las pantallas del complejo que puede mirar. «Mi cuenta» no: son los datos
// privados del dueño del complejo.
const SUPERADMIN_COMPLEJO = ADMIN_NAV
  .filter(i => i.path !== '/mi-cuenta')
  .map(i => i.path === '/admin/dashboard' ? { ...i, label: 'Resumen' }
          : i.path === '/admin/canchas'   ? { ...i, label: 'Canchas' }
          : i)

const SUPERADMIN_CUENTA = [
  { icon: '👤', label: 'Mi cuenta', path: '/mi-cuenta' },
]

// Detecta si es móvil al montar
const isMobile = () => window.innerWidth < 768

// Desde cuándo es la información guardada en el teléfono, en hora de Bolivia:
// «hoy a las 15:40» o «el 03/12 a las 15:40»
const cuando = (iso) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const zona = { timeZone: 'America/La_Paz' }
  const dia = d.toLocaleDateString('es-BO', { ...zona, day: '2-digit', month: '2-digit' })
  const hoy = new Date().toLocaleDateString('es-BO', { ...zona, day: '2-digit', month: '2-digit' })
  const hora = d.toLocaleTimeString('es-BO', { ...zona, hour: '2-digit', minute: '2-digit', hour12: false })
  return (dia === hoy ? 'hoy' : 'el ' + dia) + ' a las ' + hora
}

// `avisos` (opcional): cuántas cosas esperan en cada opción del menú, por
// dirección, p. ej. { '/empleado/reservas': 3 }. Se dibuja como una burbuja.
export default function Layout({ children, role = 'user', avisos = {} }) {
  const navigate  = useNavigate()
  const location  = useLocation()

  // En móvil empieza cerrado, en desktop empieza abierto
  const [open, setOpen] = useState(!isMobile())
  // Sidebar colapsado a solo íconos (solo desktop)
  const [collapsed, setCollapsed] = useState(false)

  const { perfil, salir, errorDatos, sinConexion, copiaDel, reintentar, complejoVisto, verComplejo } = useAuth()

  // Lo que mide el aviso de «Sin conexión». El menú y el contenido bajan esa
  // altura: antes el aviso tapaba el comienzo de la pantalla, y ahora que sin
  // internet se ve la información guardada, eso que tapaba sí importa.
  const aviso = useRef(null)
  const [altoAviso, setAltoAviso] = useState(0)
  // Dónde empieza todo lo que va debajo de la barra de arriba. En el iPhone con
  // la app instalada la barra crece con la zona de la hora y la batería
  // (safe-area-inset-top, ver .navbar en globals.css); si aquí solo se
  // contaban 64 px, el comienzo de cada pantalla quedaba tapado.
  const bajoLaBarra = (extra) => `calc(${64 + extra}px + env(safe-area-inset-top))`
  const hayAviso = Boolean(errorDatos || sinConexion)

  // Escape cierra la ventana que esté encima, igual que un clic afuera. Antes
  // ninguna se cerraba con el teclado: había que buscar la ✕ con el mouse.
  useEffect(() => {
    const alEscape = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const ventanas = document.querySelectorAll('.modal-overlay')
      const arriba = ventanas[ventanas.length - 1]
      if (arriba) arriba.click()
    }
    document.addEventListener('keydown', alEscape)
    return () => document.removeEventListener('keydown', alEscape)
  }, [])

  useEffect(() => {
    if (!hayAviso || !aviso.current) { setAltoAviso(0); return }
    const medir = () => setAltoAviso(aviso.current?.offsetHeight || 0)
    medir()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null
    ro?.observe(aviso.current)
    return () => ro?.disconnect()
  }, [hayAviso])

  // El super administrador también abre pantallas del complejo y de torneos
  // (que se dibujan con role="admin" o "user"). Su menú y su etiqueta son
  // siempre los suyos, y en esas pantallas todo queda en solo lectura.
  const esSuper     = perfil?.rol === 'superadmin'
  if (esSuper) role = 'superadmin'
  // Lo mismo con el administrador y el empleado cuando abren una pantalla de
  // torneos (que es de cliente): antes salía su nombre con «Cliente» y el
  // menú del cliente, y se perdían.
  else if (perfil?.rol === 'admin_empresa') role = 'admin'
  else if (perfil?.rol === 'empleado') role = 'empleado'
  const soloLectura = esSuper && !location.pathname.startsWith('/superadmin') && location.pathname !== '/mi-cuenta'
  const complejo    = esSuper && complejoVisto ? empresaPorId(complejoVisto) : null

  const navItems  = role === 'superadmin' ? null
                  : role === 'admin'      ? ADMIN_NAV
                  : role === 'empleado'   ? [...seccionesDelEmpleado(EMPLEADO_ACTUAL), EMPLEADO_CUENTA]
                  : USER_NAV
  const roleLabel = role === 'superadmin' ? 'Super Admin'
                  : role === 'admin'      ? 'Admin Empresa'
                  : role === 'empleado'   ? 'Empleado'
                  : 'Cliente'

  // Quien inicio sesion. Si todavia no hay perfil cargado se muestra el de
  // demostracion, para que la pantalla no quede en blanco un instante.
  const quien = perfil
    ? { nombre: perfil.nombre,
        detalle: perfil.rol === 'cliente' ? pts(perfil.puntos) : (perfil.empresaNombre || '') }
    : identidadDeRol(role)
  const roleColor = role === 'superadmin' ? '#f59e0b'
                  : role === 'admin'      ? '#00BCD4'
                  : role === 'empleado'   ? '#8b5cf6'
                  : '#22c55e'

  // Actualiza estado al redimensionar
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 768) {
        // Al volver a desktop, abrir si estaba cerrado por móvil
      } else {
        setOpen(false)
        setCollapsed(false)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Cierra sidebar en móvil al navegar
  const handleNav = (path) => {
    navigate(path)
    if (isMobile()) setOpen(false)
  }

  const sidebarWidth = collapsed ? 64 : 240

  return (
    <div style={{ background: '#0f0f0f', minHeight: '100vh', fontFamily: 'Outfit, sans-serif' }}>

      {/* ── Navbar ── */}
      <nav className="navbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>

          {/* Botón hamburguesa / colapso */}
          <button
            onClick={() => {
              if (isMobile()) {
                setOpen(o => !o)
              } else {
                setCollapsed(c => !c)
              }
            }}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid #333',
              borderRadius: 8,
              width: 36, height: 36,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              gap: 5, cursor: 'pointer', padding: 0,
              transition: 'background 0.2s',
              flexShrink: 0,
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
            aria-label="Abrir o cerrar el menú"
          >
            <span style={{ display: 'block', width: 16, height: 2, background: '#aaa', borderRadius: 2, transition: 'all 0.2s' }} />
            <span style={{ display: 'block', width: 16, height: 2, background: '#aaa', borderRadius: 2, transition: 'all 0.2s' }} />
            <span style={{ display: 'block', width: 16, height: 2, background: '#aaa', borderRadius: 2, transition: 'all 0.2s' }} />
          </button>

          <div className="logo" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
            SPORT<span>IKA</span>
          </div>
        </div>

        <div className="navbar-derecha" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Los puntos son cosa del cliente; los demas roles no acumulan */}
          {/* Los puntos son del cliente. El administrador que abre la mesa técnica
              (una pantalla de cliente) veía aquí «⭐ Sport Center», y en el celular
              la barra no le entraba */}
          {role === 'user' && (!perfil || perfil.rol === 'cliente') && <div className="points-badge">⭐ {quien.detalle}</div>}

          {/* La campana va para todos: al cliente le avisa que le confirmaron
              la reserva, al complejo que le entro una */}
          <Notificaciones />
          {/* Tocar el nombre lleva a la cuenta: es donde la gente busca sus
              datos, sin tener que encontrarlo en el menu lateral */}
          <button
            onClick={() => navigate(role === 'user' ? '/app/perfil' : '/mi-cuenta')}
            title="Ver mi cuenta"
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              background: 'transparent', border: '1px solid transparent',
              borderRadius: 10, padding: '4px 6px', cursor: 'pointer',
              fontFamily: 'Outfit', transition: 'background 0.2s, border-color 0.2s',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.06)'
              e.currentTarget.style.borderColor = '#333'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'transparent'
              e.currentTarget.style.borderColor = 'transparent'
            }}
          >
            {/* En el celular se esconde (queda la inicial): el nombre completo
                no entra al lado de los puntos y la campana */}
            <div className="navbar-quien" style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#f5f5f5', whiteSpace: 'nowrap',
                maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{quien.nombre}</div>
              <div style={{ fontSize: '0.72rem', color: roleColor, fontWeight: 600 }}>
                {roleLabel}{role !== 'user' && quien.detalle ? ' · ' + quien.detalle : ''}
              </div>
            </div>
            <Avatar className="avatar" nombre={quien.nombre} foto={perfil?.avatar_url} tam={36} />
          </button>
        </div>
      </nav>

      {/* ── Si los datos no se pudieron traer ──
          Sin esto la aplicación mostraba listas vacías: el complejo veía
          «no hay reservas» cuando en realidad no había podido conectarse,
          y creía que se le habían borrado. */}
      {hayAviso && (
        <div ref={aviso} role="status" style={{
          position: 'fixed', top: bajoLaBarra(0), left: 0, right: 0, zIndex: 60,
          background: 'rgba(139,0,0,0.95)', borderBottom: '1px solid rgba(255,255,255,0.15)',
          padding: '10px 16px', display: 'flex', gap: 12,
          alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap',
        }}>
          <span style={{ color: '#fff', fontSize: '0.83rem', fontWeight: 600 }}>
            {sinConexion ? '📡 Sin conexión a internet' : '⚠️ No se pudo actualizar la información'}
          </span>
          <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.78rem' }}>
            {copiaDel
              ? `Estás viendo la información guardada ${cuando(copiaDel)}. ` +
                (sinConexion
                  ? 'Tu sesión sigue abierta: para reservar, pagar o guardar cambios necesitas internet, y todo se actualizará solo al volver la conexión.'
                  : errorDatos)
              : sinConexion
                ? 'Tu sesión sigue abierta. Algunos datos pueden no estar disponibles; se actualizarán solos al volver la conexión.'
                : errorDatos + ' Es posible que algunos datos no estén al día.'}
          </span>
          <button onClick={reintentar}
            style={{ padding: '5px 14px', borderRadius: 8, cursor: 'pointer',
              fontFamily: 'Outfit', fontWeight: 700, fontSize: '0.76rem',
              background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)',
              color: '#fff' }}>
            Reintentar
          </button>
        </div>
      )}

      {/* ── Backdrop móvil ── */}
      {open && isMobile() && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 49,
            background: 'rgba(0,0,0,0.55)',
            backdropFilter: 'blur(2px)',
            top: bajoLaBarra(altoAviso),
          }}
        />
      )}

      {/* ── Sidebar ── */}
      <aside
        style={{
          position: 'fixed',
          left: 0,
          top: bajoLaBarra(altoAviso),
          bottom: 0,
          width: sidebarWidth,
          background: '#1a1a1a',
          borderRight: '1px solid #333',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          overflowY: 'auto',
          overflowX: 'hidden',
          zIndex: 50,
          padding: collapsed ? '20px 8px' : '20px 12px',
          paddingBottom: 'calc(20px + env(safe-area-inset-bottom))',
          transition: 'width 0.25s ease, transform 0.25s ease, padding 0.25s ease',
          transform: open ? 'translateX(0)' : 'translateX(-100%)',
        }}
      >
        {navItems ? (
          <>
            {/* Label "Menú" — solo cuando expandido */}
            {!collapsed && <div className="sidebar-section">Menú</div>}
            {navItems.map(item => itemMenu(item))}
          </>
        ) : (
          <>
            {!collapsed && <div className="sidebar-section">Plataforma</div>}
            {SUPERADMIN_PLATAFORMA.map(item => itemMenu(item))}

            {!collapsed && <div className="sidebar-section" style={{ marginTop: 14 }}>Ver un complejo</div>}
            {collapsed ? (
              itemMenu({ icon: '🔎', label: complejo ? 'Complejo: ' + complejo.nombre : 'Elegir un complejo',
                                path: '/superadmin/complejo' })
            ) : (
              <select
                aria-label="Complejo que quieres ver"
                value={complejoVisto || ''}
                onChange={e => {
                  const id = e.target.value || null
                  verComplejo(id)
                  handleNav(id ? '/admin/dashboard' : '/superadmin/complejo')
                }}
                style={{
                  margin: '2px 4px 6px', padding: '9px 10px', borderRadius: 8,
                  background: '#111', color: complejoVisto ? '#f5f5f5' : '#888',
                  border: '1px solid ' + (complejoVisto ? '#f59e0b55' : '#333'),
                  fontFamily: 'Outfit', fontSize: '0.84rem', cursor: 'pointer',
                }}
              >
                <option value="">— Elegir un complejo —</option>
                {[...EMPRESAS].sort((a, b) => a.nombre.localeCompare(b.nombre)).map(e => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}{e.estado !== 'activo' ? ' (' + e.estado + ')' : ''}
                  </option>
                ))}
              </select>
            )}
            {complejo && SUPERADMIN_COMPLEJO.map(item => itemMenu(item))}

            {!collapsed && <div className="sidebar-section" style={{ marginTop: 14 }}>Cuenta</div>}
            {SUPERADMIN_CUENTA.map(item => itemMenu(item))}
          </>
        )}

        <div style={{ flex: 1 }} />
        <div style={{ height: 1, background: '#333', margin: '8px 0' }} />

        {/* Cerrar sesión */}
        <div
          onClick={async () => { await salir(); navigate('/login', { replace: true }) }}
          title={collapsed ? 'Cerrar Sesión' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: collapsed ? 0 : 12,
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: collapsed ? '10px' : '10px 14px',
            borderRadius: 10,
            cursor: 'pointer',
            color: '#666',
            fontSize: '0.9rem',
            fontWeight: 500,
            transition: 'all 0.15s',
            whiteSpace: 'nowrap',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#2a2a2a'; e.currentTarget.style.color = '#f5f5f5' }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#666' }}
        >
          <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>🚪</span>
          {!collapsed && <span>Cerrar Sesión</span>}
        </div>

        {/* Botón colapsar (solo desktop) — flecha al fondo */}
        <button
          onClick={() => setCollapsed(c => !c)}
          style={{
            display: isMobile() ? 'none' : 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 8,
            width: '100%',
            padding: '8px',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid #2a2a2a',
            borderRadius: 8,
            color: '#555',
            cursor: 'pointer',
            fontSize: '0.75rem',
            gap: 6,
            transition: 'all 0.2s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.08)'}
          onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
        >
          <span style={{ fontSize: '1rem', transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.25s', display: 'inline-block' }}>◀</span>
          {!collapsed && <span>Colapsar menú</span>}
        </button>
      </aside>

      {/* ── Contenido principal ── */}
      <main
        style={{
          marginLeft: open && !isMobile() ? sidebarWidth : 0,
          paddingTop: bajoLaBarra(altoAviso),
          minHeight: '100vh',
          transition: 'margin-left 0.25s ease',
        }}
      >
        {/* En el celular el margen baja a 16 px (ver globals.css).
            «solo-lectura» esconde los botones que guardan algo (data-escribe):
            el super administrador mira, no cambia. */}
        <div className={'contenido-pagina' + (soloLectura ? ' solo-lectura' : '')} style={{ padding: 32 }}>
          {soloLectura && (
            <div role="status" className="aviso-solo-lectura">
              <span>
                👁️ Estás viendo {complejo && location.pathname.startsWith('/admin')
                  ? <strong>{complejo.nombre}</strong> : 'esta pantalla'} como Super Admin · <strong>solo lectura</strong>
              </span>
              {complejo && location.pathname.startsWith('/admin') && (
                <span style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => handleNav('/superadmin/complejo')}>Cambiar de complejo</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { verComplejo(null); handleNav('/superadmin/dashboard') }}>Salir del complejo</button>
                </span>
              )}
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  )

  /** Una opción del menú lateral. */
  function itemMenu(item) {
    const activo = location.pathname === item.path
    return (
          <div
            key={item.path}
            onClick={() => handleNav(item.path)}
            title={collapsed ? item.label : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: collapsed ? 0 : 12,
              justifyContent: collapsed ? 'center' : 'flex-start',
              padding: collapsed ? '10px' : '10px 14px',
              borderRadius: 10,
              cursor: 'pointer',
              transition: 'all 0.15s',
              fontWeight: 500,
              fontSize: '0.9rem',
              color: activo ? '#ff6b6b' : '#999',
              background: activo ? 'rgba(139,0,0,0.2)' : 'transparent',
              borderLeft: !collapsed && activo ? '3px solid #8B0000' : !collapsed ? '3px solid transparent' : 'none',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
            onMouseEnter={e => {
              if (!activo) {
                e.currentTarget.style.background = '#2a2a2a'
                e.currentTarget.style.color = '#f5f5f5'
              }
            }}
            onMouseLeave={e => {
              if (!activo) {
                e.currentTarget.style.background = 'transparent'
                e.currentTarget.style.color = '#999'
              }
            }}
          >
            <span style={{ fontSize: '1.15rem', flexShrink: 0, position: 'relative' }}>
              {item.icon}
              {/* Con el menú colapsado la burbuja se pega al ícono */}
              {collapsed && avisos[item.path] > 0 && (
                <span aria-hidden="true" style={{ position: 'absolute', top: -4, right: -6, width: 9, height: 9,
                  borderRadius: '50%', background: '#f59e0b' }} />
              )}
            </span>
            {!collapsed && <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
            {!collapsed && avisos[item.path] > 0 && (
              <span aria-label={avisos[item.path] + ' pendientes'}
                style={{ minWidth: 20, padding: '1px 6px', borderRadius: 10, textAlign: 'center',
                  background: 'rgba(245,158,11,0.18)', color: '#f59e0b',
                  fontSize: '0.72rem', fontWeight: 700 }}>
                {avisos[item.path]}
              </span>
            )}
          </div>
    )
  }
}
