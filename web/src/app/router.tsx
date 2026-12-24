import { useEffect, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react'

export interface Location { path: string; search: string; hash: string }
type Listener = () => void
const listeners = new Set<Listener>()
let snapshot: Location = read()

function read(): Location {
  return { path: window.location.pathname, search: window.location.search, hash: window.location.hash }
}

function refresh() {
  const next = read()
  if (next.path === snapshot.path && next.search === snapshot.search && next.hash === snapshot.hash) return
  snapshot = next
  listeners.forEach(listener => listener())
}

window.addEventListener('popstate', refresh)
window.addEventListener('hashchange', refresh)

export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (options.replace) window.history.replaceState(null, '', to)
  else window.history.pushState(null, '', to)
  refresh()
}

export function useLocation(): Location {
  return useSyncExternalStore(listener => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, () => snapshot, () => snapshot)
}

export type Route =
  | { name: 'world' } | { name: 'needs' } | { name: 'need'; id: string } | { name: 'plan'; id: string }
  | { name: 'ask' } | { name: 'partner' } | { name: 'give' } | { name: 'results' } | { name: 'missing' }

export function matchRoute(path: string): Route {
  const clean = path.replace(/\/+$/, '') || '/'
  if (clean === '/') return { name: 'world' }
  if (clean === '/needs') return { name: 'needs' }
  if (clean === '/ask') return { name: 'ask' }
  if (clean === '/give') return { name: 'give' }
  if (clean === '/results') return { name: 'results' }
  if (clean === '/partner') return { name: 'partner' }
  const plan = /^\/need\/([^/]+)\/plan$/.exec(clean)
  if (plan) return { name: 'plan', id: decodeURIComponent(plan[1]) }
  const need = /^\/need\/([^/]+)$/.exec(clean)
  if (need) return { name: 'need', id: decodeURIComponent(need[1]) }
  return { name: 'missing' }
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> { to: string; children?: ReactNode }

/** An anchor that changes the route without a page load. Modified clicks keep their normal browser meaning. */
export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || rest.target === '_blank') return
    event.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handle} {...rest}>{children}</a>
}

/** Moves focus to the page heading after every route change, as the design asks. */
export function useFocusOnRoute(path: string) {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const heading = document.querySelector<HTMLElement>('[data-page-title]')
      heading?.focus({ preventScroll: true })
      window.scrollTo({ top: 0 })
    })
    return () => cancelAnimationFrame(frame)
  }, [path])
}
