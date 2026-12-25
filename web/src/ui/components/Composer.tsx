import { ArrowRight } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { submitAsk, useAsk, writeAsk } from '../../app/ask'
import { modelLabel, modelStatus } from '../../app/reader'
import { navigate } from '../../app/router'
import { needExamples } from '../../data/examples'
import { useI18n, type TKey } from '../../i18n'
import { Flag } from './Flag'

export const askLimit = 1000

/** The model the server reads with. `undefined` while we ask. */
export function useModel(endpoint: Parameters<typeof modelStatus>[0]) {
  const [model, setModel] = useState<string | null | undefined>()
  useEffect(() => { let live = true; void modelStatus(endpoint).then(value => { if (live) setModel(value) }); return () => { live = false } }, [endpoint])
  return model
}

/** One sentence in, one card out. The same box sits on the front page, the needs page and the ask page. */
export function Composer({ onSubmitted }: { onSubmitted?: () => void }) {
  const { t, lang } = useI18n()
  const id = useId()
  const draft = useAsk()
  const model = useModel('/api/read-need')
  const box = useRef<HTMLTextAreaElement>(null)
  const [nudged, setNudged] = useState(false)
  const go = (text: string) => {
    if (!text.trim()) { setNudged(true); box.current?.focus(); return }
    // Only a model that the notice on this page names may get the words.
    submitAsk(text, model ?? null)
    onSubmitted?.()
    navigate('/ask')
  }
  const submit = (event: FormEvent) => { event.preventDefault(); go(draft.text) }
  // Enter sends, as in a chat box. Shift+Enter starts a new line, and Enter inside an input method only picks a character.
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    go(draft.text)
  }
  return (
    <form className="composer" onSubmit={submit}>
      <label htmlFor={`${id}-text`} className="field-label">{t('ask.label')}</label>
      <div className="composer-box">
        <textarea ref={box} id={`${id}-text`} rows={2} maxLength={askLimit} value={draft.text} placeholder={t('ask.placeholder')} onKeyDown={keys}
          onChange={event => { setNudged(false); writeAsk(event.target.value) }} aria-describedby={[model && `${id}-notice`, nudged && `${id}-nudge`].filter(Boolean).join(' ') || undefined} lang={lang === 'zh' ? 'zh-Hant' : 'en'} />
        <button type="submit" className="btn btn-ink">{t('ask.submit')} <ArrowRight aria-hidden="true" /></button>
      </div>
      {nudged && <p id={`${id}-nudge`} className="error-text" role="alert">{t('ask.empty')}</p>}
      {model && <p id={`${id}-notice`} className="notice">{t('ask.notice', { model: modelLabel(model) })}</p>}
      <div className="composer-examples" role="group" aria-label={t('ask.examples')}>
        <span aria-hidden="true">{t('ask.examples')}</span>
        {needExamples.map(example => (
          <button key={example.id} type="button" className="example-chip" onClick={() => go(example.text[lang])}>
            <Flag country={example.country} decorative /> {t(`ask.example.${example.id}` as TKey)}
          </button>
        ))}
      </div>
    </form>
  )
}
