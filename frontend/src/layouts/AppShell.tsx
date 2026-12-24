import { ReactNode, useState } from 'react'
import { ArrowLeft, Bell, LogOut, Menu, X } from 'lucide-react'
import { clsx } from 'clsx'
import { useAuth } from '../auth/AuthContext'
import { Button } from '../components/shadcn/button'
import { useRouter } from '../navigation/router'
import { notificationsNavItem, pageHeadline, type NavigationItem, type View } from '../navigation/appNavigation'
import type { User } from '../types'
import './operations.css'
import { labelFor } from '../labels'
import { ThemeToggle } from '../theme/ThemeContext'

export function AppShell({ navigation, view, onViewChange, onLogout, children }: {
  navigation: NavigationItem[]
  view: View
  onViewChange: (view: View) => void
  onLogout: () => void
  children: ReactNode
}) {
  const { user, can } = useAuth()
  const { page, goBack } = useRouter()
  const headline = pageHeadline(view, page)
  const [open, setOpen] = useState(false)
  const current =
    navigation.find((item) => item.id === view) ||
    (view === 'notifications' && can('notification.read') ? notificationsNavItem : navigation[0])
  if (!user || !current) return null

  return (
    <div className="operations-shell">
      <aside className={clsx('operations-sidebar', open ? 'is-open' : '')}>
        <div className="operations-brand">
          <img src="/paymeo-mark.svg" alt="Paymeo" style={{ width: 36, height: 36, objectFit: 'contain' }} />
          <strong>PAYMEO</strong>
          <button onClick={() => setOpen(false)} aria-label="Close menu"><X size={19} /></button>
        </div>

        <nav className="operations-nav" aria-label="Operations navigation">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <button key={item.id} className={view === item.id ? 'is-active' : ''} onClick={() => { onViewChange(item.id); setOpen(false) }}>
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="operations-user" style={{ marginTop: 'auto' }}>
          <span>{initials(user)}</span>
          <div><strong>{user.firstName} {user.lastName}</strong><small>{user.companyName || user.company?.name || 'Paymeo company'}</small><em>{labelFor(user.role)}</em></div>
          <button onClick={onLogout} aria-label="Log out"><LogOut size={18} /></button>
        </div>
        <div style={{ paddingTop: '0.75rem' }}>
          <ThemeToggle variant="sidebar" />
        </div>
      </aside>

      {open ? <button className="operations-overlay" onClick={() => setOpen(false)} aria-label="Close menu" /> : null}

      <main className="operations-main">
        <header className="operations-mobile-header">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={21} /></button>
          <div className="operations-mobile-wordmark"><img src="/paymeo-mark.svg" alt="Paymeo" style={{ width: 22, height: 22, objectFit: 'contain' }} /> PAYMEO</div>
          <div className="operations-mobile-actions">
            <ThemeToggle />
            <span>{initials(user)}</span>
          </div>
        </header>
        <div className="operations-page-heading">
          <div>
            {headline ? (
              <button type="button" className="operations-back" onClick={goBack}><ArrowLeft size={16} aria-hidden="true" /> Back</button>
            ) : (
              <p>{current.label}</p>
            )}
            <h1>{headline || current.headline}</h1>
          </div>
          {can('notification.read') && view !== 'notifications' ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onViewChange('notifications')}
              aria-label="Open notifications"
            >
              <Bell className="h-4 w-4" />
              Alerts
            </Button>
          ) : null}
        </div>
        <section className="operations-content">{children}</section>
      </main>
    </div>
  )
}

function initials(user: User) {
  return `${user.firstName?.[0] || 'R'}${user.lastName?.[0] || ''}`.toUpperCase()
}
