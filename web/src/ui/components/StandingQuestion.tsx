import type { Ref } from 'react'
import type { Standing } from '../../app/standing'
import { useI18n } from '../../i18n'

/** "Does this still count?" in one question, with the words that raised it. Yes goes on; anything else starts with the words again. */
export function StandingQuestion({ id, about, standing, found = [], heading, onYes, onReword }: {
  id: string; about: 'need' | 'offer'; standing: Standing; found?: readonly string[]; heading?: Ref<HTMLHeadingElement>; onYes: () => void; onReword: () => void
}) {
  const { t, fmt } = useI18n()
  return (
    <>
      <h2 id={id} ref={heading} tabIndex={-1}>{t(`standing.${about}.${standing}`)}</h2>
      {found.length > 0 && <p>{t('standing.words', { found: fmt.list([...found]) })}</p>}
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onYes}>{t(`standing.${about}.${standing}.yes`)}</button>
        <button type="button" className="btn btn-quiet" onClick={onReword}>{t('ask.reword')}</button>
      </div>
    </>
  )
}
