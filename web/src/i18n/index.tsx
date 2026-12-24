import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en, type Dictionary } from './en'
import { makeFormat, type Format, type Lang } from './format'

export type { Lang, Format }
type Base = keyof typeof en extends infer K ? (K extends string ? K extends `${infer Stem}_${'one' | 'other'}` ? Stem : K : never) : never
export type TKey = Base
export type Params = Record<string, string | number>
type Table = Record<string, string>

const storageKey = 'humanitylink.lang'
const loaders: Record<Lang, () => Promise<Table>> = {
  en: async () => en as unknown as Table,
  zh: async () => (await import('./zh')).zh as unknown as Table,
}

function initialLang(): Lang {
  try { return localStorage.getItem(storageKey) === 'zh' ? 'zh' : 'en' } catch { return 'en' }
}

export function interpolate(template: string, params: Params, format: Format) {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name]
    if (value === undefined) return match
    return typeof value === 'number' ? format.n(value) : value
  })
}

export function translate(table: Table, format: Format, key: string, params: Params = {}) {
  const count = typeof params.n === 'number' ? params.n : undefined
  const rule = count === undefined ? undefined : new Intl.PluralRules(format.locale).select(count)
  const template = (rule && (table[`${key}_${rule}`] ?? table[`${key}_other`])) ?? table[key] ?? (en as unknown as Table)[key] ?? key
  return interpolate(template, params, format)
}

export interface I18n {
  lang: Lang
  setLang: (lang: Lang) => void
  fmt: Format
  t: (key: TKey, params?: Params) => string
  /** Capability name in the current language. */
  cap: (capability: string) => string
  /** The same name as a title, with a capital letter where the language has them. */
  capTitle: (capability: string) => string
}
const Context = createContext<I18n | undefined>(undefined)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const [table, setTable] = useState<Table>(en as unknown as Table)
  const [loaded, setLoaded] = useState<Lang>('en')

  useEffect(() => {
    let live = true
    void loaders[lang]().then(next => { if (live) { setTable(next); setLoaded(lang) } })
    return () => { live = false }
  }, [lang])
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en' }, [lang])

  const setLang = useCallback((next: Lang) => {
    try { localStorage.setItem(storageKey, next) } catch { /* private mode: the choice lasts for this visit */ }
    setLangState(next)
  }, [])
  // Until the Chinese file arrives the page keeps the English text, so no key ever shows through.
  const active: Lang = loaded === lang ? lang : loaded
  const fmt = useMemo(() => makeFormat(active), [active])
  const value = useMemo<I18n>(() => {
    const cap = (capability: string) => translate(table, fmt, `cap.${capability}`)
    return {
      lang, setLang, fmt, cap,
      t: (key, params) => translate(table, fmt, key, params),
      capTitle: capability => { const name = cap(capability); return name.charAt(0).toUpperCase() + name.slice(1) },
    }
  }, [lang, setLang, fmt, table])
  return <Context value={value}>{children}</Context>
}

export function useI18n(): I18n {
  const value = useContext(Context)
  if (!value) throw new Error('I18nProvider is missing')
  return value
}
export type { Dictionary }
