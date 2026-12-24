import { z } from 'zod'

const observation = z.object({ value: z.number().nullable(), year: z.number().int().nullable() })
const indicator = z.object({ source: z.url(), countries: z.record(z.string(), observation) })
export const countrySignalsSchema = z.object({ indicators: z.object({ internet: indicator, electricity: indicator, olderPeople: indicator }) })

export function rankSignals(input: unknown, key: keyof z.infer<typeof countrySignalsSchema>['indicators']) {
  const { source, countries } = countrySignalsSchema.parse(input).indicators[key]
  return Object.entries(countries).map(([country, value]) => ({ country, ...value, source })).sort((a, b) => {
    if (a.value === null || b.value === null) return Number(a.value === null) - Number(b.value === null)
    return (key === 'olderPeople' ? b.value - a.value : a.value - b.value) || a.country.localeCompare(b.country, 'en')
  })
}
