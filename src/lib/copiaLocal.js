// ─────────────────────────────────────────────────────────────────────────────
// COPIA DE LOS DATOS EN EL TELÉFONO, PARA VERLOS SIN INTERNET
//
// Cada vez que la aplicación trae los datos de la base, deja una copia en el
// navegador. Si después se abre sin internet, se muestra esa copia con un
// aviso arriba que dice desde cuándo es: se puede mirar todo (complejos,
// canchas, reservas, torneos, puntos), pero lo que cambia algo sigue
// necesitando la base y avisa que no hay conexión.
//
// Va en IndexedDB y no en localStorage: el super administrador recibe mucha
// información y localStorage se llena con unos pocos megas.
//
// Privacidad: la copia es de UNA cuenta. Se guarda con el id de quien la
// cargó, no se usa para nadie más y se borra al cerrar sesión. Nada de claves
// ni tokens: solo lo que ya se veía en la pantalla.
// ─────────────────────────────────────────────────────────────────────────────

const BASE = 'sportika'
const ALMACEN = 'copia'
const CLAVE = 'datos'

function abrir() {
  return new Promise((resolver, fallar) => {
    if (typeof indexedDB === 'undefined') return fallar(new Error('Sin IndexedDB'))
    const pedido = indexedDB.open(BASE, 1)
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(ALMACEN)
    pedido.onsuccess = () => resolver(pedido.result)
    pedido.onerror = () => fallar(pedido.error)
  })
}

async function operar(modo, hacer) {
  const db = await abrir()
  try {
    return await new Promise((resolver, fallar) => {
      const tx = db.transaction(ALMACEN, modo)
      const pedido = hacer(tx.objectStore(ALMACEN))
      tx.oncomplete = () => resolver(pedido?.result)
      tx.onerror = () => fallar(tx.error)
      tx.onabort = () => fallar(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Guarda la copia de esta cuenta, con la fecha en que se tomó. */
export async function guardarCopia(usuarioId, datos) {
  if (!usuarioId) return
  try {
    await operar('readwrite', s => s.put({ usuarioId, guardadoEl: new Date().toISOString(), datos }, CLAVE))
  } catch { /* modo privado o sin espacio: sin copia, como antes */ }
}

/** La copia de esta cuenta, o null si no hay (o es de otra cuenta). */
export async function leerCopia(usuarioId) {
  if (!usuarioId) return null
  try {
    const c = await operar('readonly', s => s.get(CLAVE))
    return c && c.usuarioId === usuarioId ? c : null
  } catch { return null }
}

/** Borra la copia. Se llama al cerrar sesión. */
export async function borrarCopia() {
  try { await operar('readwrite', s => s.delete(CLAVE)) } catch { /* no había */ }
}
