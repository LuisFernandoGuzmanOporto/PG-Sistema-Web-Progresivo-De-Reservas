import { useState } from 'react'
import Layout from '../../components/layout/Layout'
import { todosLosUsuarios, SESION, mismo } from '../../lib/datos'
import Confirmar from '../../components/Confirmar'
import { cambiarEstadoUsuario } from '../../lib/guardar'
import Avatar from '../../components/Avatar'


// El rol se muestra con el mismo nombre en todo el sistema
const ROL_LABEL = {
  todos: 'Todos', cliente: 'Cliente', admin_empresa: 'Admin Empresa',
  empleado: 'Empleado', superadmin: 'Super Admin',
}

/** Sin tildes ni mayúsculas: «patino» encuentra a «Patiño» */
const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const ROL_COLORS = {
  cliente: { bg: 'rgba(0,188,212,0.1)', color: '#00BCD4' },
  admin_empresa: { bg: 'rgba(245,158,11,0.1)', color: '#f59e0b' },
  empleado: { bg: 'rgba(139,92,246,0.1)', color: '#8b5cf6' },
  superadmin: { bg: 'rgba(239,68,68,0.1)', color: '#ef4444' },
}

export default function GestionUsuarios() {
  // Se arma dentro del componente, no al importar el archivo: los datos llegan
  // de Supabase despues de iniciar sesion, y una constante de modulo se
  // quedaria con la lista vacia del arranque.
  const [usuarios, setUsuarios] = useState(todosLosUsuarios)
  const [filtro, setFiltro] = useState('todos')

  // Suspender corta el acceso; reactivar lo devuelve. El historial se conserva.
  const [aviso, setAviso] = useState(null)
  const [porCambiar, setPorCambiar] = useState(null)   // usuario a suspender o reactivar
  const [trabajando, setTrabajando] = useState(false)


  /** Suspender deja al usuario sin poder entrar; su historial se conserva. */
  const alternarEstado = async (u) => {
    const activo = u.estado === 'suspendido'          // si estaba suspendido, se reactiva
    setTrabajando(true)
    const g = await cambiarEstadoUsuario(u.id, activo)
    setTrabajando(false)
    setPorCambiar(null)
    if (g.error) {
      setAviso('No se guardó el cambio. ' + g.error)
      setTimeout(() => setAviso(null), 4000)
      return
    }
    setUsuarios(prev => prev.map(x =>
      x.id === u.id ? { ...x, estado: activo ? 'activo' : 'suspendido' } : x))
  }
  const [busqueda, setBusqueda] = useState('')

  const q = normal(busqueda.trim())
  const suspendidos = usuarios.filter(u => u.estado === 'suspendido').length
  const usuariosFiltrados = usuarios
    .filter(u => filtro === 'todos' || (filtro === 'suspendido' ? u.estado === 'suspendido' : u.rol === filtro))
    .filter(u => !q || normal(u.nombre + ' ' + u.email + ' ' + (u.empresa || '')).includes(q))

  return (
    <Layout role="superadmin">
      <div className="section-header">
        <div>
          <h1 style={{ fontFamily: 'Bebas Neue', fontSize: '2rem', color: '#f5f5f5' }}>👥 Gestión de Usuarios</h1>
          <p style={{ color: '#666', fontSize: '0.85rem' }}>Todos los usuarios registrados en Sportika</p>
        </div>
        <span className="badge badge-accent">{usuarios.length} usuarios totales</span>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <input className="input" placeholder="🔍 Buscar por nombre o email..." value={busqueda} onChange={e => setBusqueda(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['todos', 'cliente', 'admin_empresa', 'empleado', 'suspendido'].map(f => (
            <button key={f} onClick={() => setFiltro(f)} style={{
              padding: '6px 14px', borderRadius: 20, border: '1px solid',
              borderColor: filtro === f ? '#8B0000' : '#2a2a2a',
              background: filtro === f ? 'rgba(139,0,0,0.2)' : 'transparent',
              color: filtro === f ? '#ff6b6b' : '#666',
              fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'Outfit',
              transition: 'all 0.2s'
            }}>{f === 'suspendido' ? 'Suspendidos (' + suspendidos + ')' : ROL_LABEL[f] || f}</button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="table-container">
          <table>
            <thead>
              <tr><th>Usuario</th><th>Rol</th><th>Puntos</th><th>Reservas</th><th>Estado</th><th>Registro</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {usuariosFiltrados.map((u, i) => {
                const rolStyle = ROL_COLORS[u.rol] || ROL_COLORS.cliente
                return (
                  <tr key={u.id || i}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar className="avatar" nombre={u.nombre} foto={u.foto} tam={36} />
                        <div>
                          <p style={{ color: '#f5f5f5', fontWeight: 600, fontSize: '0.88rem' }}>{u.nombre}</p>
                          <p style={{ color: '#555', fontSize: '0.75rem' }}>
                            {u.email}{u.empresa ? ' · ' + u.empresa : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td><span className="badge" style={{ background: rolStyle.bg, color: rolStyle.color }}>{ROL_LABEL[u.rol] || u.rol}</span></td>
                    {/* Puntos y reservas son cosa de clientes: al personal no le corresponden */}
                    <td>{u.rol === 'cliente'
                      ? <span style={{ color: '#f59e0b', fontWeight: 700 }}>⭐ {u.puntos}</span>
                      : <span style={{ color: '#444' }}>—</span>}</td>
                    <td style={{ color: u.rol === 'cliente' ? '#ccc' : '#444' }}>{u.rol === 'cliente' ? u.reservas : '—'}</td>
                    <td>
                      <span className="badge" style={{
                        background: u.estado === 'activo' ? 'rgba(34,197,94,0.12)'
                                  : u.estado === 'pendiente' ? 'rgba(245,158,11,0.12)'
                                  : 'rgba(239,68,68,0.12)',
                        color: u.estado === 'activo' ? '#22c55e'
                             : u.estado === 'pendiente' ? '#f59e0b' : '#ef4444',
                      }}>{{ activo: 'Activo', suspendido: 'Suspendido', pendiente: 'Pendiente' }[u.estado] || u.estado}</span>
                    </td>
                    <td style={{ color: '#666', fontSize: '0.82rem' }}>{u.alta}</td>
                    <td>
                      {/* A sí mismo o a otro Super Admin no se lo suspende desde acá:
                          se quedaría la plataforma sin quien la administre */}
                      {u.rol === 'superadmin' ? (
                        <span style={{ color: '#555', fontSize: '0.74rem' }}>{mismo(u.id, SESION.usuarioId) ? 'Eres tú' : '—'}</span>
                      ) : (
                        <button className="btn btn-sm" style={{ padding: '4px 10px',
                          background: u.estado === 'suspendido' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                          color: u.estado === 'suspendido' ? '#22c55e' : '#ef4444',
                          border: '1px solid ' + (u.estado === 'suspendido' ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'),
                          borderRadius: 6, cursor: 'pointer', fontFamily: 'Outfit', fontSize: '0.78rem' }}
                          onClick={() => setPorCambiar(u)}>
                          {u.estado === 'suspendido' ? 'Reactivar' : 'Suspender'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {usuariosFiltrados.length === 0 && (
            <p style={{ color: '#666', fontSize: '0.85rem', textAlign: 'center', padding: 24 }}>No hay usuarios con ese filtro o búsqueda</p>
          )}
        </div>
      </div>

      {aviso && (
        <div role="alert" style={{ position: 'fixed', bottom: 'calc(24px + env(safe-area-inset-bottom))', right: 24, background: '#1a1a1a', border: '1px solid #ef444444',
          borderRadius: 12, padding: '14px 20px', zIndex: 300, color: '#ef4444', fontSize: '0.88rem', fontWeight: 600 }}>
          {aviso}
        </div>
      )}

      <Confirmar
        abierto={!!porCambiar}
        titulo={(porCambiar?.estado === 'suspendido' ? '¿Reactivar a ' : '¿Suspender a ') + (porCambiar?.nombre || '') + '?'}
        detalle={porCambiar?.estado === 'suspendido'
          ? 'Vuelve a poder iniciar sesión y usar Sportika como antes.'
          : 'No podrá iniciar sesión hasta que lo reactives. Su historial (reservas, puntos, comentarios) se conserva.'}
        textoSi={porCambiar?.estado === 'suspendido' ? 'Sí, reactivar' : 'Sí, suspender'}
        trabajando={trabajando}
        onSi={() => alternarEstado(porCambiar)}
        onNo={() => setPorCambiar(null)} />
    </Layout>
  )
}
