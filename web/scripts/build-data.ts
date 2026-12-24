import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { countryCodes, countrySources, places } from '../src/engine/knowledge/countries'

const output = new URL('../public/data/', import.meta.url)
const indicators = ['IT.NET.USER.ZS', 'EG.ELC.ACCS.ZS', 'SP.POP.65UP.TO.ZS'] as const
const records = z.tuple([
  z.object({ pages: z.coerce.number().int(), lastupdated: z.string().optional() }),
  z.array(z.object({ countryiso3code: z.string(), date: z.string().regex(/^\d{4}$/), value: z.number().nullable() })).nullable(),
])
const topology = z.object({ type: z.literal('Topology'), objects: z.object({ countries: z.unknown(), land: z.unknown() }),
  arcs: z.array(z.unknown()), transform: z.unknown(), bbox: z.array(z.number()) })
const observation = z.object({ value: z.number().nullable(), year: z.number().int().nullable() })

async function readIndicator(indicator: string) {
  const source = `https://api.worldbank.org/v2/country/${countryCodes.join(';')}/indicator/${indicator}?format=json&mrnev=1&per_page=100`
  const { stdout } = await promisify(execFile)('curl', ['--fail', '--silent', '--show-error', '--location', '--max-time', '12', source])
  const [meta, data] = records.parse(JSON.parse(stdout))
  if (meta.pages !== 1 || !data) throw new Error(`${indicator}: the World Bank returned an incomplete response`)
  const byCountry = new Map(data.map(row => [row.countryiso3code, row]))
  const countries = Object.fromEntries(countryCodes.map(country => {
    const row = byCountry.get(country)
    return [country, observation.parse({ value: row?.value ?? null, year: row?.value == null ? null : Number(row.date) })]
  }))
  return { indicator, source, license: 'CC BY 4.0 with World Bank additional terms', updated: meta.lastupdated ?? null, countries }
}

const require = createRequire(import.meta.url)
const boundaryPath = require.resolve('world-atlas/countries-110m.json')
const worldAtlas = topology.parse(JSON.parse(await readFile(boundaryPath, 'utf8')))
const [internet, electricity, olderPeople] = await Promise.all(indicators.map(readIndicator))
const countryData = {
  attribution: 'World Bank Open Data, Natural Earth, world-atlas, IEC World Plugs and the IANA Time Zone Database',
  worldBankTerms: 'https://datacatalog.worldbank.org/public-licenses#cc-by',
  boundary: { file: 'countries-110m.json', edition: 'world-atlas 2.0.2 / Natural Earth 4.1.0', year: 2018, scale: '1:110m',
    source: 'https://github.com/topojson/world-atlas', license: 'Natural Earth public domain; world-atlas ISC' },
  countrySources,
  places,
  indicators: { internet, electricity, olderPeople },
}
await mkdir(output, { recursive: true })
await Promise.all([
  writeFile(new URL('countries-110m.json', output), JSON.stringify(worldAtlas)),
  writeFile(new URL('countries.json', output), JSON.stringify(countryData) + '\n'),
])
console.log(`Wrote world boundaries and three World Bank indicators for ${countryCodes.length} countries.`)
