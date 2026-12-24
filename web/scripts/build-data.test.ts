import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { rankSignals } from '../src/engine'

test('saved snapshot retains World Bank years, provenance and missing values', async () => {
  const root = new URL('../public/data/', import.meta.url)
  const snapshot = JSON.parse(await readFile(new URL('countries.json', root), 'utf8'))
  const internet = rankSignals(snapshot, 'internet')
  expect(internet).toHaveLength(23)
  for (const row of internet) expect(row.year === null).toBe(row.value === null)
  expect(internet.find(item => item.country === 'KEN')).toMatchObject({ year: expect.any(Number), source: expect.stringContaining('api.worldbank.org') })
  const unavailable = { ...snapshot, indicators: { ...snapshot.indicators, internet: {
    ...snapshot.indicators.internet, countries: { ...snapshot.indicators.internet.countries, TWN: { value: null, year: null } },
  } } }
  expect(rankSignals(unavailable, 'internet').at(-1)).toMatchObject({ country: 'TWN', value: null, year: null })
  expect(snapshot.indicators.electricity.license).toContain('CC BY 4.0')
  const topology = JSON.parse(await readFile(new URL('countries-110m.json', root), 'utf8'))
  expect(topology).toMatchObject({ type: 'Topology', objects: { countries: { type: 'GeometryCollection' } } })
  expect(topology.objects.countries.geometries.length).toBeGreaterThan(150)
})
