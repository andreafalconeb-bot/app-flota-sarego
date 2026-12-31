import { describe, expect, it } from 'vitest'
import { kmPorHora, kmPorHoraFlota, lecturasQuePide, vocabulario, vocabularioDe } from './kmPorHora'
import type { Lectura, Viaje } from './tipos'

const HOY = '2026-12-31T20:00:00Z'
const l = (activo_id: string, fecha: string, km: number | null, horas: number | null) => ({ id: fecha + activo_id, empresa_id: 'e', activo_id, fecha, km, horas, notas: null }) as Lectura
const v = (activo_id: string, inicio: string, fin: string, li: number, lf: number, km_gps = 0, x: Partial<Viaje> = {}) =>
  ({ id: inicio + activo_id, empresa_id: 'e', activo_id, conductor_id: 'c', inicio, fin, lectura_inicio: li, lectura_fin: lf, km_gps, puntos: 0, ultima_posicion_at: null, notas: null, ...x }) as Viaje

describe('palabras del portal', () => {
  it('por horas es el operador y su jornada', () => {
    expect(vocabulario('horas').persona).toBe('operador')
    expect(vocabulario('horas').viaje).toBe('jornada')
    expect(vocabulario('km').persona).toBe('conductor')
    expect(vocabulario('km_horas').persona).toBe('conductor')
  })
  it('antes de elegir, operador solo si todo lo asignado es por horas', () => {
    expect(vocabularioDe(['horas', 'horas']).persona).toBe('operador')
    expect(vocabularioDe(['horas', 'km']).persona).toBe('conductor')
    expect(vocabularioDe([]).persona).toBe('conductor')
  })
  it('con los dos medidores pide odómetro y horómetro', () => {
    expect(lecturasQuePide('km_horas')).toEqual({ principal: 'km', horometro: true })
    expect(lecturasQuePide('km')).toEqual({ principal: 'km', horometro: false })
    expect(lecturasQuePide('horas')).toEqual({ principal: 'horas', horometro: false })
  })
})

describe('km por hora de operación', () => {
  it('dos medidores: de la primera a la última lectura con los dos', () => {
    const r = kmPorHora({ id: 'a', medidor: 'km_horas' }, { lecturas: [l('a', '2026-12-01', 1000, 500), l('a', '2026-12-20', 1300, 510), l('a', '2026-12-30', 1900, 530)], viajes: [] }, HOY)
    expect(r?.kmh).toBeCloseTo(900 / 30)
    expect(r?.fuente).toBe('motor')
  })
  it('lo de antes de la ventana no cuenta', () => {
    const r = kmPorHora({ id: 'a', medidor: 'km_horas' }, { lecturas: [l('a', '2026-08-01', 0, 0), l('a', '2026-12-20', 1300, 510), l('a', '2026-12-30', 1900, 530)], viajes: [] }, HOY)
    expect(r?.kmh).toBeCloseTo(600 / 20)
  })
  it('máquina por horas: km del GPS ÷ horómetro', () => {
    const r = kmPorHora({ id: 'm', medidor: 'horas' }, { lecturas: [], viajes: [v('m', '2026-12-30T08:00:00Z', '2026-12-30T17:00:00Z', 2000, 2008, 24)] }, HOY)
    expect(r?.kmh).toBeCloseTo(3)
    expect(r?.fuente).toBe('motor')
  })
  it('camión por km: km ÷ duración del viaje, aparte', () => {
    const r = kmPorHora({ id: 't', medidor: 'km' }, { lecturas: [], viajes: [v('t', '2026-12-30T08:00:00Z', '2026-12-30T12:00:00Z', 1000, 1200)] }, HOY)
    expect(r?.kmh).toBeCloseTo(50)
    expect(r?.fuente).toBe('viaje')
  })
  it('sin horas suficientes no hay número', () => {
    expect(kmPorHora({ id: 't', medidor: 'km' }, { lecturas: [], viajes: [v('t', '2026-12-30T08:00:00Z', '2026-12-30T09:00:00Z', 1000, 1050)] }, HOY)).toBeNull()
  })
  it('una lectura absurda no entra', () => {
    const r = kmPorHora({ id: 't', medidor: 'km' }, { lecturas: [], viajes: [
      v('t', '2026-12-29T08:00:00Z', '2026-12-29T08:10:00Z', 1000, 1664),
      v('t', '2026-12-30T08:00:00Z', '2026-12-30T12:00:00Z', 1700, 1900),
    ] }, HOY)
    expect(r?.kmh).toBeCloseTo(50)
  })
  it('la flota separa horas de motor y de viaje', () => {
    const d = {
      lecturas: [l('a', '2026-12-01', 1000, 500), l('a', '2026-12-30', 1900, 530)],
      viajes: [v('t', '2026-12-30T08:00:00Z', '2026-12-30T12:00:00Z', 1000, 1200), v('m', '2026-12-30T08:00:00Z', '2026-12-30T18:00:00Z', 2000, 2010, 30)],
    }
    const f = kmPorHoraFlota([{ id: 'a', medidor: 'km_horas', activo: true }, { id: 'm', medidor: 'horas', activo: true }, { id: 't', medidor: 'km', activo: true }], d, HOY)
    expect(f.map((x) => x.fuente)).toEqual(['motor', 'viaje'])
    expect(f[0].kmh).toBeCloseTo((900 + 30) / (30 + 10))
    expect(f[0].equipos).toBe(2)
    expect(f[1].kmh).toBeCloseTo(50)
  })
})
