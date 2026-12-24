import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { NavigateFn, NavigateOptions, View } from './appNavigation'

type Route = { view: View; page: string | null }
type Router = Route & { navigate: NavigateFn; goBack: () => void }

/** The section and page live in the address, so Back, refresh and shared links all work. */
function readRoute(): Route {
  const params = new URLSearchParams(window.location.search)
  return { view: (params.get('view') || 'dashboard') as View, page: params.get('page') }
}

const RouterContext = createContext<Router | null>(null)

export function RouterProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState(readRoute)

  useEffect(() => {
    const onPopState = () => setRoute(readRoute())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = useCallback((view: View, { page = null, replace = false }: NavigateOptions = {}) => {
    const params = new URLSearchParams({ view, ...(page ? { page } : {}) })
    const cameFromApp = replace ? Boolean(window.history.state?.cameFromApp) : true
    window.history[replace ? 'replaceState' : 'pushState']({ cameFromApp }, '', `/?${params}`)
    setRoute({ view, page })
    window.scrollTo(0, 0)
  }, [])

  const goBack = useCallback(() => {
    // Opened straight from a link: there is nothing of ours to go back to.
    if (window.history.state?.cameFromApp) window.history.back()
    else navigate(route.view, { replace: true })
  }, [navigate, route.view])

  const value = useMemo(() => ({ ...route, navigate, goBack }), [route, navigate, goBack])
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
}

export function useRouter() {
  const router = useContext(RouterContext)
  if (!router) throw new Error('useRouter must be used inside RouterProvider')
  return router
}
