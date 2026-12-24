import { translate, type I18n } from '.'
import { en } from './en'
import { makeFormat, type Lang } from './format'
import { zh } from './zh'

/** The same helpers the pages get from `useI18n`, without React. Only tests import this. */
export function i18nFor(lang: Lang): I18n {
  const table = (lang === 'zh' ? zh : en) as unknown as Record<string, string>
  const fmt = makeFormat(lang)
  const cap = (capability: string) => translate(table, fmt, `cap.${capability}`)
  return {
    lang, fmt, cap, setLang: () => undefined, t: (key, params) => translate(table, fmt, key, params),
    capTitle: capability => cap(capability).replace(/^./, letter => letter.toUpperCase()),
  }
}
