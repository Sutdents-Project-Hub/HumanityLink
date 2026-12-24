import { ChartColumn, Globe as GlobeIcon, HandHeart, Info, Puzzle, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, matchRoute, navigate, useFocusOnRoute, useLocation } from '../../app/router'
import { reset, understood, useStore } from '../../app/store'
import { useI18n } from '../../i18n'

export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 9a4 4 0 0 1 4-4h5.5a4.5 4.5 0 1 1 9 0H25a4 4 0 0 1 4 4v5.5a4.5 4.5 0 1 1 0 9V25a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z" transform="translate(-1 1) scale(.97)" fill="#2A5FC4" />
      <circle cx="16" cy="17.5" r="5" fill="#F6B73C" />
      <path d="M13.5 17.5l2 2l3.5-4" fill="none" stroke="#17233C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LangSwitch() {
  const { lang, setLang, t } = useI18n()
  return (
    <div className="seg" role="group" aria-label={t('lang.label')}>
      <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
      <button type="button" lang="zh-Hant" aria-pressed={lang === 'zh'} onClick={() => setLang('zh')}>中文</button>
    </div>
  )
}

/** One fixed label that says everything here is simulated, so cards do not each need a warning. */
function SimBadge() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  // Starting over also deletes requests, so it takes a second press.
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!open) setSure(false) }, [open])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) { if (event.key === 'Escape') setOpen(false); return }
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])
  return (
    <div className="sim" ref={box}>
      <button type="button" className="sim-pill" aria-expanded={open} aria-controls="sim-note" onClick={() => setOpen(value => !value)}>
        <Info aria-hidden="true" /> <span>{t('sim.label')}</span>
      </button>
      {open && (
        <div id="sim-note" className="sim-note" role="region" aria-label={t('sim.title')}>
          <strong>{t('sim.title')}</strong>
          <p>{t('sim.body')}</p>
          {sure && <p role="status">{t('sim.reset.sure')}</p>}
          <div className="actions">
            {sure ? <button type="button" className="btn btn-small btn-danger-solid" onClick={() => { setOpen(false); void reset().then(() => navigate('/')) }}>{t('sim.reset.yes')}</button>
              : <button type="button" className="btn btn-small btn-secondary" onClick={() => setSure(true)}><RotateCcw aria-hidden="true" /> {t('sim.reset')}</button>}
            <button type="button" className="btn btn-small btn-quiet" onClick={() => setOpen(false)}><X aria-hidden="true" /> {t('sim.close')}</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const discarded = useStore(state => state.discarded)
  const location = useLocation()
  const route = matchRoute(location.path)
  useFocusOnRoute(location.path)
  const active = route.name === 'world' ? 'world' : route.name === 'needs' || route.name === 'need' || route.name === 'plan' ? 'needs' : route.name === 'give' ? 'give' : route.name === 'results' ? 'results' : ''
  const items = [
    { id: 'world', to: '/', icon: GlobeIcon, label: t('nav.world') },
    { id: 'needs', to: '/needs', icon: Puzzle, label: t('nav.needs') },
    { id: 'give', to: '/give', icon: HandHeart, label: t('nav.give') },
    { id: 'results', to: '/results', icon: ChartColumn, label: t('nav.results') },
  ]
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={event => { event.preventDefault(); document.querySelector<HTMLElement>('[data-page-title]')?.focus() }}>{t('skip')}</a>
      <header className="topbar">
        <Link to="/" className="brand"><Logo className="brand-logo" /><span>{t('app.name')}</span></Link>
        <nav className="mainnav" aria-label={t('nav.label')}>
          {items.map(({ id, to, icon: Icon, label }) => (
            <Link key={id} to={to} aria-current={active === id ? 'page' : undefined}><Icon aria-hidden="true" /><span>{label}</span></Link>
          ))}
        </nav>
        <div className="tools"><SimBadge /><LangSwitch /></div>
      </header>
      {discarded && (
        <div className="fresh-start" role="status">
          <p>{t('fresh.body')}</p>
          <button type="button" className="btn btn-small btn-quiet" onClick={understood}>{t('fresh.ok')}</button>
        </div>
      )}
      <main id="main">{children}</main>
      <footer className="footer"><p>{t('footer.note')} <a href="/third-party-licenses.txt" target="_blank" rel="noreferrer">{t('footer.licences')}</a></p></footer>
    </div>
  )
}

/** The page heading. Focus lands here after each route change. */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={className} data-page-title tabIndex={-1}>{children}</h1>
}

export function useDocumentTitle(title: string) {
  useEffect(() => { document.title = title ? `${title} · HumanityLink` : 'HumanityLink' }, [title])
}
