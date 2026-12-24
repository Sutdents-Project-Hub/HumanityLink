import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

export const licenceFile = 'third-party-licenses.txt'
/** Build tools whose own code or data ends up in the published files. */
const alsoShipped = ['tailwindcss', 'world-atlas']

interface Manifest { name: string; version: string; license?: string; dependencies?: Record<string, string> }
const manifestAt = (folder: string) => JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Manifest

/** Walks up from `from` the way Node does, because not every package lets its package.json be imported. */
function folderOf(name: string, from: string) {
  const paths = createRequire(join(from, 'package.json')).resolve.paths(name) ?? []
  return paths.map(path => join(path, name)).find(path => existsSync(join(path, 'package.json')))
}

/** The full licence text of every package the site is published with, their own dependencies included. */
export function licences(root: string): string {
  const seen = new Map<string, string>()
  const visit = (name: string, from: string) => {
    const folder = folderOf(name, from)
    if (!folder) throw new Error(`${name} is not installed, so its licence cannot be published`)
    const { version, license, dependencies = {} } = manifestAt(folder)
    const id = `${name}@${version}`
    if (seen.has(id)) return
    const file = readdirSync(folder).find(entry => /^licen[cs]e/i.test(entry))
    if (!file) throw new Error(`${id} has no licence file`)
    seen.set(id, `${id} (${license ?? 'see below'})\n\n${readFileSync(join(folder, file), 'utf8').trim()}`)
    for (const next of Object.keys(dependencies)) visit(next, folder)
  }
  for (const name of [...Object.keys(manifestAt(root).dependencies ?? {}), ...alsoShipped]) visit(name, root)
  const intro = 'HumanityLink is published with the packages, fonts, icons and flags below. Each one keeps its own licence.'
  return [intro, ...[...seen].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([, text]) => text)].join(`\n\n${'='.repeat(80)}\n\n`) + '\n'
}

/** Publishes the texts next to the site, and serves the same file while developing. */
export function licencePlugin(): Plugin {
  const root = dirname(import.meta.dirname)
  return {
    name: 'humanitylink-licences',
    configureServer(server) {
      server.middlewares.use(`/${licenceFile}`, (_, response) => { response.setHeader('Content-Type', 'text/plain; charset=utf-8'); response.end(licences(root)) })
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: licenceFile, source: licences(root) }) },
  }
}
