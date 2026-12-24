import { dirname } from 'node:path'
import { expect, test } from 'vitest'
import { licences } from './licences'

const text = licences(dirname(import.meta.dirname))

test('publishes the licence of everything the site ships', () => {
  for (const name of ['react', 'react-dom', 'scheduler', 'd3-geo', 'd3-array', 'topojson-client', 'world-atlas', 'zod', '@noble/hashes', 'tailwindcss', 'country-flag-icons', 'lucide-react']) {
    expect(text, name).toMatch(new RegExp(`^${name}@\\d`, 'm'))
  }
})

test('keeps the full font licence, and the Feather notice inside Lucide', () => {
  expect(text.match(/SIL OPEN FONT LICENSE Version 1\.1/g)?.length).toBeGreaterThanOrEqual(2)
  expect(text).toContain('Instrument Sans Project Authors')
  expect(text).toContain('Bricolage Grotesque Project Authors')
  expect(text).toMatch(/derived from the Feather project[\s\S]+Cole Bemis/)
})
