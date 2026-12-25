import { ArrowRight, HandHeart, PencilLine, Plus, ShieldAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { NeedQuestion } from '../engine'
import { addMentioned, clearAsk, dayWords, insistAsk, keepBoth, namesDay, readAsk, saysWeekends, stopAsk, useAsk, writeAsk } from '../app/ask'
import type { SiteFacts } from '../app/engine-api'
import { isAskable, stillUnused } from '../engine/search/need-units'
import { engine } from '../app/engine-client'
import { fromOffer } from '../app/give-draft'
import { modelLabel, readNeedText, today } from '../app/reader'
import { standingOf } from '../app/standing'
import { navigate } from '../app/router'
import { needTitle } from '../app/copy'
import { addOwnNeed, build, useStore } from '../app/store'
import { needById } from '../app/view'
import { useI18n } from '../i18n'
import { arrangeSlots, PuzzlePicture } from '../ui/art/PuzzlePicture'
import { PieceSpinner } from '../ui/art/extras'
import { Chip } from '../ui/components/Blocks'
import { Composer, useModel } from '../ui/components/Composer'
import { MarkedWords, NeedCard } from '../ui/components/NeedCard'
import { NeedEditor, type Editing } from '../ui/components/NeedEditors'
import { StandingQuestion } from '../ui/components/StandingQuestion'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'

/** Own words in, one checked card out. Nothing is planned until the person says the card is right. */
export default function AskPage() {
  const { t } = useI18n()
  const draft = useAsk()
  const model = useModel('/api/read-need')
  const [failed, setFailed] = useState(false)
  const controller = useRef<AbortController | undefined>(undefined)
  useDocumentTitle(t('ask.title'))

  // `model` stays undefined until the server says who will read, so nothing is sent before that is known.
  useEffect(() => {
    if (!draft.wanted || model === undefined) return
    const own = new AbortController()
    controller.current = own
    setFailed(false)
    readNeedText(draft.text, model, own.signal).then(
      ({ draft: found, by }) => { if (!own.signal.aborted) readAsk({ ...found, by }) },
      () => { if (!own.signal.aborted) { setFailed(true); stopAsk() } })
    return () => own.abort()
  }, [draft.wanted, draft.text, model])

  if (draft.wanted) {
    return (
      <div className="page ask">
        <header className="page-head"><PageTitle>{t('ask.reading')}</PageTitle></header>
        <section className="card ask-reading" role="status">
          <PieceSpinner className="block-spinner" />
          <p className="marked-words">{draft.text}</p>
          {model && <p className="muted">{t('give.reading.model', { model: modelLabel(model) })}</p>}
          <button type="button" className="btn btn-secondary" onClick={() => { controller.current?.abort(); stopAsk() }}>{t('common.cancel')}</button>
        </section>
      </div>
    )
  }
  if (!draft.reading) {
    return (
      <div className="page ask ask-start">
        <header className="page-head">
          <PageTitle>{t('ask.title')}</PageTitle>
          <p className="lead">{t('ask.lead')}</p>
        </header>
        <Composer />
        {failed && <p className="error-text" role="alert">{t('ask.failed')}</p>}
      </div>
    )
  }
  return <Card />
}

function Card() {
  const i18n = useI18n()
  const { t, cap, lang, fmt } = i18n
  const draft = useAsk()
  const ready = useStore(state => state.phase === 'ready')
  const busy = useStore(state => state.busy)
  const notice = useStore(state => state.notice)
  const old = useStore(state => draft.replaces && state.saved ? needById(state.saved.run, draft.replaces) : undefined)
  const { form, issues, quotes, by, unused } = draft.reading!
  const { items: named, counts } = unused ? stillUnused(unused, form) : { items: [], counts: [] }
  const toAdd = named.map(item => item.capability).filter(isAskable)
  const planned = named.map(item => item.capability).filter(capability => !isAskable(capability))
  const [alike, plain] = [counts.filter(count => count.like), counts.filter(count => !count.like)]
  // Asked about when nothing else was read. Beside other needs, a line says it is not in the plan.
  const leftOut = issues.find(issue => issue.field === 'items' && issue.code === 'unsupported')?.found
  const [checked, setChecked] = useState<{ questions: NeedQuestion[]; site?: SiteFacts } | undefined>()
  const [editing, setEditing] = useState<Editing | undefined>()
  const [answered, setAnswered] = useState(0)
  const [tried, setTried] = useState(false)
  const panel = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let live = true
    void engine.checkNeed(form, issues, today()).then(value => { if (live) setChecked(value) })
    return () => { live = false }
  }, [form, issues])

  const open = (checked?.questions ?? []).filter(question => question.required || !(draft.unknown as string[]).includes(question.field))
  const [question] = open
  const stop = question?.code === 'personal' ? question : undefined
  const offer = question?.code === 'offer' ? question : undefined
  const standing = editing ? undefined : standingOf(question?.code)
  const target: Editing | undefined = editing ?? (question && question.field !== 'text' ? { field: question.field, capability: question.capability } : undefined)
  const about = editing ? checked?.questions.find(item => item.field === editing.field && item.capability === editing.capability) : question
  const kind = stop ? 'stop' : standing ? 'standing' : target ? 'question' : offer ? 'offer' : checked ? 'ready' : 'checking'
  const done = () => { setEditing(undefined); setAnswered(count => count + 1) }
  // After an answer the next question takes focus, so the keyboard never has to hunt for it.
  const heading = target && !standing ? `${target.field}:${target.capability ?? ''}` : kind
  useEffect(() => { if (answered || editing) panel.current?.focus({ preventScroll: true }) }, [heading, answered, editing])

  const preview = useMemo(() => arrangeSlots(form.items.map(item => ({ id: item.capability, capability: item.capability, state: 'empty' as const }))), [form.items])
  const confirm = async () => {
    setTried(true)
    const id = await addOwnNeed(form, { text: draft.text, readBy: by.kind === 'model' ? by.model : undefined }, draft.weekends, old?.id)
    if (!id) return
    build(id)
    navigate(`/need/${id}`)
    clearAsk()
  }
  const reword = () => writeAsk(draft.text)
  const days = form.hours && draft.weekends === saysWeekends(draft.text) ? dayWords(draft.text) : {}
  const nothingRead = !Object.keys(quotes).length && !form.country && !form.city && !form.items.length && form.people === null
  const farAway = !editing && question?.field === 'country' && question.code === 'unsupported'
  const also = (field: 'people' | 'country' | 'items') => <button type="button" className="btn btn-quiet" onClick={() => setEditing({ field })}>{t(`ask.change.${field}` as 'ask.change.items')}</button>

  return (
    <div className="page ask">
      <header className="page-head ask-head">
        <PageTitle>{t(stop ? 'ask.title' : nothingRead ? 'ask.card.nothing' : 'ask.card.title')}</PageTitle>
        {!stop && <p className="read-by">
          <Chip tone={by.kind === 'model' ? 'sea' : 'plain'}>{by.kind === 'model' ? t('give.readBy.model', { model: modelLabel(by.model) }) : t('give.readBy.rules')}</Chip>
          {by.kind === 'rules' && by.fellBack && <span className="muted">{t('give.readBy.fallback')}</span>}
        </p>}
      </header>
      {old && !stop && (
        <div className="context-banner">
          <p><strong>{t('ask.replaces')}</strong> <span>{needTitle(i18n, old)}</span></p>
          <button type="button" className="btn btn-quiet" onClick={keepBoth}>{t('ask.replaces.keep')}</button>
        </div>
      )}
      <div className="ask-grid">
        <section className="card ask-words" aria-label={t('ask.words')}>
          <MarkedWords text={draft.text} quotes={{ ...quotes, ...days }} />
          {Object.keys(quotes).length > 0 && <p className="muted">{t('ask.words.used')}</p>}
          {!stop && <button type="button" className="btn btn-quiet" onClick={reword}><PencilLine aria-hidden="true" /> {t('ask.reword')}</button>}
        </section>

        <section className="card ask-panel" data-kind={kind} aria-labelledby="ask-panel-title">
          {stop && (
            <>
              <h2 id="ask-panel-title" ref={panel} tabIndex={-1}><ShieldAlert aria-hidden="true" /> {t('ask.personal.title')}</h2>
              <p>{stop.text[lang]}</p>
              <button type="button" className="btn btn-primary" data-primary onClick={reword}>{t('ask.reword')}</button>
            </>
          )}
          {kind === 'offer' && (
            <>
              <h2 id="ask-panel-title" ref={panel} tabIndex={-1}>{offer!.text[lang]}</h2>
              <div className="actions">
                <button type="button" className="btn btn-secondary" onClick={() => { fromOffer(draft.text); clearAsk(); navigate('/give') }}><HandHeart aria-hidden="true" /> {t('ask.offer.give')}</button>
                <button type="button" className="btn btn-secondary" onClick={() => insistAsk(offer!.code)}>{t('ask.offer.ask')}</button>
              </div>
            </>
          )}
          {standing && <StandingQuestion id="ask-panel-title" about="need" standing={standing} found={question.found} heading={panel} onReword={reword} onYes={() => { setAnswered(count => count + 1); insistAsk(standing) }} />}
          {kind === 'question' && target && (
            <>
              {!editing && <p className="ask-left"><span className="ask-dots" aria-hidden="true">{open.map((item, index) => <i key={`${item.field}${item.capability}`} data-now={index === 0 || undefined} />)}</span>{t('ask.left', { n: open.length })}</p>}
              <h2 id="ask-panel-title" ref={panel} tabIndex={-1}>{farAway ? t('ask.faraway', { place: question.found?.join(', ') || t('ask.faraway.some') }) : about?.text[lang] || t(`ask.change.${target.field}` as 'ask.change.items')}</h2>
              {farAway && <p className="muted">{t('ask.faraway.why')}</p>}
              <NeedEditor key={`${target.field}:${target.capability}:${answered}`} {...target} form={form} question={about} onDone={done} />
              {editing && (
                <div className="actions">
                  {target.field === 'audience' && also('people')}
                  {target.field === 'city' && also('country')}
                  {target.field === 'items' && target.capability && also('items')}
                  <button type="button" className="btn btn-quiet" onClick={() => setEditing(undefined)}>{t('common.cancel')}</button>
                </div>
              )}
            </>
          )}
          {kind === 'checking' && <div className="ask-reading" role="status"><PieceSpinner className="block-spinner" /><p id="ask-panel-title">{t('ask.reading')}</p></div>}
          {kind === 'ready' && (
            <>
              <h2 id="ask-panel-title" ref={panel} tabIndex={-1}>{t('ask.ready')}</h2>
              <span className="ask-preview"><PuzzlePicture slots={preview} audience={form.audience ?? 'general'} /></span>
              <button type="button" className="btn btn-primary btn-lg" data-primary disabled={!ready || busy} onClick={() => void confirm()}>{t('ask.confirm')} <ArrowRight aria-hidden="true" /></button>
              {tried && notice?.kind === 'error' && <p className="error-text" role="alert">{t('ask.error', { reason: notice.reason })}</p>}
            </>
          )}
        </section>

        {!stop && <section className="card ask-card" aria-labelledby="ask-card-title">
          <h2 id="ask-card-title">{t('ask.card.lead')}</h2>
          {named.length + counts.length > 0 && (
            <p className="notice ask-also">
              <span>{t('ask.also')}</span>
              {toAdd.map(capability => (
                <button key={capability} type="button" className="btn btn-quiet" aria-label={t('ask.also.add', { thing: cap(capability) })} onClick={() => { addMentioned(capability); done() }}><Plus aria-hidden="true" /> {cap(capability)}</button>
              ))}
              {plain.length > 0 && <strong>{plain.map(count => count.words).join(t('ask.leftOut.join'))}</strong>}
              {/* A misspelled word. We say what it looks like, and the person decides. */}
              {alike.map(({ words, like }) => (
                <button key={words} type="button" className="btn btn-quiet" onClick={() => { addMentioned(like!); done() }}><Plus aria-hidden="true" /> <span>{t('ask.also.like', { words, thing: cap(like!) })}</span></button>
              ))}
              {toAdd.length + counts.length > 0 && <span>{t('ask.also.hint')}</span>}
              {planned.length > 0 && <span>{t('ask.also.plan', { things: planned.map(cap).join(t('ask.leftOut.join')) })}</span>}
            </p>
          )}
          <NeedCard draft={draft} site={checked?.site} editing={editing} onEdit={setEditing} />
          {form.items.length > 0 && !!leftOut?.length && <p className="notice">{t('ask.leftOut', { things: leftOut.join(t('ask.leftOut.join')) })}</p>}
          {form.hours && namesDay(draft.text) && <p className="notice">{t('ask.oneDay')}</p>}
          {checked?.site?.severalZones && form.country && (
            <p className="notice">{t('ask.zones', { country: fmt.country(form.country), city: fmt.city(checked.site.referenceCity, form.country) })}</p>
          )}
        </section>}
      </div>
    </div>
  )
}
