import { lazy, Suspense, useEffect } from 'react'
import { matchRoute, useLocation } from './app/router'
import { start, watchInbox } from './app/store'
import { useI18n } from './i18n'
import { Boundary } from './ui/components/Boundary'
import { EmptyBlock, LoadingBlock } from './ui/components/Blocks'
import { Shell } from './ui/components/Shell'
import WorldPage from './pages/WorldPage'

const NeedsPage = lazy(() => import('./pages/NeedsPage'))
const AskPage = lazy(() => import('./pages/AskPage'))
const NeedPage = lazy(() => import('./pages/NeedPage'))
const PlanPage = lazy(() => import('./pages/PlanPage'))
const PartnerPage = lazy(() => import('./pages/PartnerPage'))
const GivePage = lazy(() => import('./pages/GivePage'))
const ResultsPage = lazy(() => import('./pages/ResultsPage'))

function Missing() {
  const { t } = useI18n()
  return <div className="page"><EmptyBlock kind="missing" title={t('missing.title')} body={t('missing.body')} action={t('common.home')} to="/" /></div>
}

export default function App() {
  const { t } = useI18n()
  const location = useLocation()
  const route = matchRoute(location.path)
  const needsPlanner = route.name !== 'partner' && route.name !== 'results' && route.name !== 'missing'
  useEffect(() => { if (needsPlanner) void start() }, [needsPlanner])
  useEffect(() => (needsPlanner ? watchInbox() : undefined), [needsPlanner])

  let page
  switch (route.name) {
    case 'world': page = <WorldPage />; break
    case 'needs': page = <NeedsPage />; break
    case 'ask': page = <AskPage />; break
    case 'need': page = <NeedPage id={route.id} />; break
    case 'plan': page = <PlanPage id={route.id} />; break
    case 'partner': page = <PartnerPage />; break
    case 'give': page = <GivePage />; break
    case 'results': page = <ResultsPage />; break
    default: page = <Missing />
  }
  return (
    <Shell>
      <Boundary key={location.path}>
        <Suspense fallback={<div className="page"><LoadingBlock label={t('common.loading')} /></div>}>{page}</Suspense>
      </Boundary>
    </Shell>
  )
}
