import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { AuthScreen } from './pages/AuthScreen'
import { LoadingState } from './components/ui/LoadingState'
import { useAuth } from './auth/AuthContext'
import {
  getNavigationForRole,
  notificationsNavItem,
  type NavigateFn,
  type NavigateOptions,
  type View,
} from './navigation/appNavigation'
import { EmployeeWebBoundary } from './pages/EmployeeWebBoundary'
import { PasswordRecoveryPage } from './pages/PasswordRecoveryPage'
import { CookieNotice } from './legal/CookieNotice'
import { legalPathFrom } from './legal/documents'
import { LegalPage } from './legal/LegalPage'

type PublicView = 'landing' | 'auth'
type AuthMode = 'login' | 'register'

const LandingPage = lazy(() => import('./pages/LandingPage').then((module) => ({ default: module.LandingPage })))
const AppShell = lazy(() => import('./layouts/AppShell').then((module) => ({ default: module.AppShell })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage').then((module) => ({ default: module.ApprovalsPage })))
const EmployeesPage = lazy(() => import('./pages/EmployeesPage').then((module) => ({ default: module.EmployeesPage })))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })))
const PayrollPage = lazy(() => import('./pages/PayrollPage').then((module) => ({ default: module.PayrollPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const TeamPage = lazy(() => import('./pages/TeamPage').then((module) => ({ default: module.TeamPage })))
const ActivityPage = lazy(() => import('./pages/ActivityPage').then((module) => ({ default: module.ActivityPage })))
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then((module) => ({ default: module.TransactionsPage })))
const WalletPage = lazy(() => import('./pages/WalletPage').then((module) => ({ default: module.WalletPage })))
const SupportPage = lazy(() => import('./pages/SupportPage').then((module) => ({ default: module.SupportPage })))
const PlatformConsole = lazy(() => import('./platform/PlatformConsole').then((module) => ({ default: module.PlatformConsole })))

export default function App() {
  const legalPath = legalPathFrom(window.location.pathname)
  if (legalPath) return <>{legalPath !== '/cookies' && <CookieNotice />}<LegalPage path={legalPath} /></>
  return <><CookieNotice /><Workspace /></>
}

function Workspace() {
  if (window.location.pathname.startsWith('/console')) {
    return (
      <Suspense fallback={<LoadingState label="Loading Platform Console..." fullScreen />}>
        <PlatformConsole />
      </Suspense>
    )
  }
  return <TenantApp />
}

function TenantApp() {
  const { user, booting, can, setAuthenticatedUser, logout } = useAuth()
  const [view, setView] = useState<View>('dashboard')
  const [navIntent, setNavIntent] = useState<(NavigateOptions & { seq: number }) | null>(null)
  const [publicView, setPublicView] = useState<PublicView>('landing')
  const [authMode, setAuthMode] = useState<AuthMode>('login')

  const navigation = useMemo(
    () => getNavigationForRole(user?.role, can),
    [user?.role, can],
  )

  const navigate: NavigateFn = useCallback((nextView: View, opts?: NavigateOptions) => {
    setView(nextView)
    setNavIntent(opts ? { ...opts, seq: Date.now() } : null)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requestedView = params.get('view')
    if (requestedView === 'notifications' && can('notification.read')) {
      setView('notifications')
      return
    }
    const requestedRoute = navigation.find((item) => item.id === requestedView)
    if (requestedRoute) {
      setView(requestedRoute.id)
      return
    }
    if (view === 'notifications' && can('notification.read')) {
      return
    }
    if (!navigation.some((item) => item.id === view) && navigation[0]) {
      setView(navigation[0].id)
    }
  }, [navigation, view, can])

  if (booting) return <LoadingState label="Checking session..." fullScreen />

  if (window.location.pathname === '/reset-password' || new URLSearchParams(window.location.search).has('forgot')) {
    return <PasswordRecoveryPage />
  }

  if (!user) {
    if (publicView === 'landing') {
      return (
        <Suspense fallback={<LoadingState label="Loading Paymeo..." fullScreen />}>
          <LandingPage onAuth={(mode) => {
            setAuthMode(mode)
            setPublicView('auth')
            window.scrollTo(0, 0)
          }} />
        </Suspense>
      )
    }
    return (
      <AuthScreen
        key={authMode}
        initialMode={authMode}
        onAuthed={setAuthenticatedUser}
        onBack={() => setPublicView('landing')}
      />
    )
  }

  if (user.role === 'EMPLOYEE') return <EmployeeWebBoundary onLogout={logout} />

  const activeRoute =
    view === 'notifications' && can('notification.read')
      ? notificationsNavItem
      : navigation.find((item) => item.id === view) || navigation[0]

  if (!activeRoute) return <main className="p-8">This account has no application permissions.</main>

  const renderPage = () => {
    switch (activeRoute.id) {
      case 'dashboard':
        return <DashboardPage onNavigate={navigate} />
      case 'approvals':
        return <ApprovalsPage />
      case 'employees':
        return <EmployeesPage initialAddEmployee={navIntent?.addEmployee ? navIntent.seq : 0} />
      case 'wallet':
        return <WalletPage />
      case 'payrolls':
        return (
          <PayrollPage
            prepareTrigger={navIntent?.preparePayroll ? navIntent.seq : 0}
            initialPayrollId={navIntent?.payrollId || null}
          />
        )
      case 'transactions':
        return <TransactionsPage />
      case 'team':
        return <TeamPage />
      case 'activity':
        return <ActivityPage />
      case 'notifications':
        return <NotificationsPage />
      case 'support':
        return <SupportPage />
      case 'settings':
        return <SettingsPage />
      default:
        return <DashboardPage onNavigate={navigate} />
    }
  }

  return (
    <Suspense fallback={<LoadingState label="Loading workspace..." fullScreen />}>
      <AppShell
        navigation={navigation}
        view={activeRoute.id}
        onViewChange={(next) => navigate(next)}
        onLogout={() => {
          logout()
          navigate('dashboard')
        }}
      >
        {user.company?.isActive === false ? (
          <div role="alert" className="card" style={{ borderColor: '#c42b2b', color: '#8a1f1f', marginBottom: 16 }}>
            Your company account is suspended. Contact Paymeo support.
          </div>
        ) : null}
        {renderPage()}
      </AppShell>
    </Suspense>
  )
}
