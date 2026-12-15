import { describe, it, expect } from 'vitest'
import { horaDelPartido, yaSeJugo, fechaHoraElegida, horasParaJugar, problemaConLaHora } from '../../src/lib/horaDelPartido.js'

// ─────────────────────────────────────────────────────────────────────────────
// PU-34 · La hora de un partido espontáneo (migraciones/040)
//
// Se guarda la fecha y hora real; lo que se muestra se calcula con el reloj
// del momento en que se mira. Una hora después de empezar, el partido ya se
// jugó y deja de aparecer en las listas.
// ─────────────────────────────────────────────────────────────────────────────

describe('Hora de un partido espontáneo', () => {
  it('PU-34 · la hora se dice según el momento en que se mira, y una hora después de empezar el partido ya se jugó', () => {
    // Arrange: jueves 1 de octubre de 2026, a las 18:00
    const ahora = new Date(2026, 9, 1, 18, 0)
    const dentroDe = (min) => new Date(ahora.getTime() + min * 60000).toISOString()

    // Act
    const textos = [-30, 3, 25, 150, 60 * 20, 60 * 24 * 3].map(m => horaDelPartido(dentroDe(m), ahora))
    const manana  = fechaHoraElegida('Mañana', { hora: '08:30' }, ahora)
    const otroDia = fechaHoraElegida('Otro día', { fecha: '2026-10-10', hora: '19:00' }, ahora)

    // Assert
    expect(textos).toEqual(['Ahora', 'Ahora', 'En 25 min', 'Hoy 20:30', 'Mañana 14:00', 'Dom 4 oct, 18:00'])
    expect(yaSeJugo(dentroDe(-59), ahora)).toBe(false)
    expect(yaSeJugo(dentroDe(-61), ahora)).toBe(true)
    expect(new Date(manana)).toEqual(new Date(2026, 9, 2, 8, 30))
    expect(new Date(otroDia)).toEqual(new Date(2026, 9, 10, 19, 0))
    expect(fechaHoraElegida('Ahora mismo', {}, ahora)).toBeNull()          // la pone la base
    expect(fechaHoraElegida('Otro día', { hora: '19:00' }, ahora)).toBeUndefined()   // falta la fecha
  })

  it('solo se ofrecen las horas en que atiende el complejo, y la última termina al cierre', () => {
    const empresa = { apertura: '07:00', cierre: '22:00' }
    const ahora = new Date('2026-10-01T18:30:00-04:00')

    const horas = horasParaJugar({ empresa, ahora })
    expect(horas[0]).toBe('07:00')
    expect(horas.at(-1)).toBe('21:00')
    expect(horas).toHaveLength(15)

    // La cancha con horario propio más corto manda; si es más largo, manda el complejo
    const cancha = { id: 1, nombre: 'Cancha', apertura: '08:00', cierre: '23:00' }
    expect(horasParaJugar({ empresa, cancha, ahora })).toEqual(horas.slice(1))

    // Hoy: sin las que ya pasaron. Otro día: todas
    expect(horasParaJugar({ empresa, fecha: '2026-10-01', ahora })).toEqual(['19:00', '20:00', '21:00'])
    expect(horasParaJugar({ empresa, fecha: '2026-10-02', ahora })).toEqual(horas)

    // Cierre a medianoche y complejo sin horario cargado
    expect(horasParaJugar({ empresa: { apertura: '20:00', cierre: '00:00' }, ahora })).toEqual(['20:00', '21:00', '22:00', '23:00'])
    expect(horasParaJugar({ empresa: {}, ahora })).toHaveLength(24)
  })

  it('un partido fuera del horario de atención se rechaza', () => {
    const empresa = { apertura: '07:00', cierre: '22:00' }
    const cancha = { id: 1, nombre: 'Cancha' }
    const aLas = (h) => problemaConLaHora({ fechaHora: `2026-10-02T${h}:00-04:00`, empresa, cancha })
    expect(aLas('03:00')).toMatch(/atiende de 07:00 a 22:00/)
    expect(aLas('22:00')).toMatch(/atiende de 07:00 a 22:00/)
    expect(aLas('07:00')).toBeNull()
    expect(aLas('21:00')).toBeNull()
  })
})
