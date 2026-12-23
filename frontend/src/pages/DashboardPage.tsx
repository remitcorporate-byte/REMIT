import { useAuth } from '@/auth/AuthContext'
import type { NavigateFn } from '@/navigation/appNavigation'
import { AdminHome } from './home/AdminHome'
import { HrHome } from './home/HrHome'
import { OwnerHome } from './home/OwnerHome'
import { ViewerHome } from './home/ViewerHome'

export function DashboardPage({ onNavigate }: { onNavigate?: NavigateFn }) {
  const { user } = useAuth()
  const navigate: NavigateFn = onNavigate || (() => {})

  if (user?.role === 'OWNER') return <OwnerHome onNavigate={navigate} />
  if (user?.role === 'ADMIN') return <AdminHome onNavigate={navigate} />
  if (user?.role === 'HR') return <HrHome onNavigate={navigate} />
  return <ViewerHome onNavigate={navigate} />
}
