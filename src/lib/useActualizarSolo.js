// Mantiene al día una pantalla que queda abierta mucho rato.
//
// Cada 30 segundos, y apenas la persona vuelve a la pestaña o a la app,
// vuelve a traer los datos (actualizarDatos, en carga.js) y llama a
// alActualizar para que la pantalla tome las listas nuevas. Con la pestaña
// escondida no pide nada: no gasta datos del teléfono ni carga al servidor.
import { useEffect, useRef } from 'react'
import { actualizarDatos } from './carga'

const CADA = 30000

// Con { alEntrar: true } también trae los datos apenas se abre la pantalla:
// lo que cambió otra persona (el empleado terminó un partido desde su
// teléfono) se ve sin esperar ni recargar. Revisión de Fernando, 13/12/2026.
export function useActualizarSolo(alActualizar, { alEntrar = false } = {}) {
  // La función más reciente, sin volver a armar el intervalo en cada dibujo
  const aviso = useRef(alActualizar)
  aviso.current = alActualizar

  useEffect(() => {
    let ocupado = false
    const mirar = async () => {
      if (ocupado || document.visibilityState !== 'visible') return
      ocupado = true
      try {
        const r = await actualizarDatos()
        if (r.ok) aviso.current()
      } finally {
        ocupado = false
      }
    }
    const t = setInterval(mirar, CADA)
    if (alEntrar) mirar()
    const alVolver = () => { if (document.visibilityState === 'visible') mirar() }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [])
}
