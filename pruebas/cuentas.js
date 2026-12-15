// ─────────────────────────────────────────────────────────────────────────────
// LAS CUENTAS Y LOS COMPLEJOS QUE USAN LAS PRUEBAS
//
// Es el único lugar donde se escriben. Hasta el 15/12/2026 las pruebas usaban
// Sport Center y las cuentas de demostración; al borrarlas de la base pasaron a
// los complejos de muestra (cuentas @muestra.sportika.app).
//
// Cada prueba nombra un PAPEL, no a una persona: «juan» es el cliente
// principal, «marco» el otro cliente, «admin» el dueño del complejo y «rosa» y
// «willy» sus empleados. Son los nombres con que las pruebas figuran en el
// documento de grado; quién hace hoy ese papel se lee aquí.
// ─────────────────────────────────────────────────────────────────────────────

const MUESTRA = '@muestra.sportika.app'
export const esDeMuestra = (correo) => correo.endsWith(MUESTRA)

export const CUENTAS = {
  superadmin: 'admin@sportika.bo',
  // El complejo de las pruebas: Arena Kantuta
  admin:     'marcelo.arandia' + MUESTRA,
  rosa:      'brenda.cossio' + MUESTRA,       // empleada
  willy:     'ivan.teran' + MUESTRA,          // empleado
  // Otro complejo, para comprobar que nadie toca lo ajeno: Canchas del Molle
  otroAdmin:    'edwin.sejas' + MUESTRA,
  otroEmpleado: 'tatiana.roque' + MUESTRA,
  // Clientes
  juan:   'mauricio.zeballos' + MUESTRA,
  marco:  'cristian.maldonado' + MUESTRA,
  luisa:  'ximena.orosco' + MUESTRA,
  ana:    'noelia.pardo' + MUESTRA,
  juanr:  'gonzalo.uriona' + MUESTRA,
  diego:  'alvaro.montecinos' + MUESTRA,      // tiene un código de canje ya usado
  sandra: 'valeria.sanzetenea' + MUESTRA,
  juant:  'ramiro.condarco' + MUESTRA,
  carlos: 'fabricio.lazarte' + MUESTRA,
}
export const NOMBRE_DE_JUAN = 'Mauricio Zeballos'

// Arena Kantuta: abre de 07:00 a 23:00. Entre semana tiene entrenamientos en
// la Cancha 2 (lun, mié y vie, 15 a 17) y en la pista (mar y jue, 9 a 10).
export const COMPLEJO = 'b7e97c6c-177a-4542-a638-7a9f592d8e71'
export const ABRE = '07:00'
export const CIERRA = '23:00'
export const CANCHA_FUTBOL = 'a9555ba2-1fb8-4fa9-a176-1ae807c37294'
export const NOMBRE_FUTBOL = 'Cancha Principal'
export const PRECIO_FUTBOL = 130
export const CANCHA_FUTBOL_5 = '77199edb-54dd-48da-a197-e6a9b8789b7d'
export const CANCHA_PADEL = '693bc7e5-d369-4509-aadf-6e06bb4aef93'
export const NOMBRE_PADEL = 'Pista de Pádel'
export const PRECIO_PADEL = 110

export const OTRO_COMPLEJO = '7f252fde-fbed-4670-a57c-ef4756633b6d'
export const OTRA_CANCHA = '758da6f0-59c9-491d-aa10-5981b7bc6283'
