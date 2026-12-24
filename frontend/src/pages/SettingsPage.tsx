import { LegalLinks } from '../legal/LegalLinks'
import { useEffect, useState } from 'react'
import { Building2, KeyRound, Laptop, LogOut, User as UserIcon } from 'lucide-react'
import { api, formatDate } from '@/api'
import { useAuth } from '@/auth/AuthContext'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/shadcn/alert-dialog'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { Input } from '@/components/shadcn/input'
import { Label } from '@/components/shadcn/label'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { useLoad } from '@/hooks/useLoad'
import { deviceLabel, labelFor } from '@/labels'
import type { Company } from '@/types'

export function SettingsPage() {
  const { user, can, logoutAll } = useAuth()
  const canReadCompany = can('company.read')
  const canManageCompany = can('company.manage')

  const company = useLoad(() => (canReadCompany ? api.company() : Promise.resolve(null)), [canReadCompany])
  const sessions = useLoad(api.sessions)

  const [form, setForm] = useState<Partial<Company>>({})
  const [savingCompany, setSavingCompany] = useState(false)
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const [savingPassword, setSavingPassword] = useState(false)
  const [logoutAllOpen, setLogoutAllOpen] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  useEffect(() => {
    if (company.data) {
      setForm({
        name: company.data.name || '',
        email: company.data.email || '',
        phone: company.data.phone || '',
        address: company.data.address || '',
      })
    }
  }, [company.data])

  const saveCompany = async () => {
    setSavingCompany(true)
    try {
      await api.updateCompany({
        name: form.name?.trim() || undefined,
        email: form.email?.trim() || undefined,
        phone: form.phone?.trim() || undefined,
        address: form.address?.trim() || undefined,
      })
      toast.success('Company details saved.')
      company.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save company details')
    } finally {
      setSavingCompany(false)
    }
  }

  const changePassword = async () => {
    setSavingPassword(true)
    try {
      await api.changePassword(passwords.currentPassword, passwords.newPassword)
      setPasswords({ currentPassword: '', newPassword: '' })
      toast.success('Password updated. Other sessions have been signed out.')
      sessions.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update password')
    } finally {
      setSavingPassword(false)
    }
  }

  const revokeSession = async (id: string) => {
    setRevokingId(id)
    try {
      await api.revokeSession(id)
      toast.success('Session signed out.')
      sessions.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not revoke session')
    } finally {
      setRevokingId(null)
    }
  }

  return (
    <div className="grid gap-6">
      {/* 1. Profile */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-primary" />
            <CardTitle>Your profile</CardTitle>
          </div>
          <CardDescription>Account identity and assigned workspace role</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Name</span>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {user?.firstName} {user?.lastName}
            </p>
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Email</span>
            <p className="mt-1 text-sm font-semibold text-foreground">{user?.email}</p>
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Role</span>
            <div className="mt-1">
              <Badge variant={user?.role === 'OWNER' ? 'default' : 'secondary'}>
                {user?.role ? labelFor(user.role) : 'Member'}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Company details (only if company.read; editable only if company.manage) */}
      {canReadCompany ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <CardTitle>Company details</CardTitle>
            </div>
            <CardDescription>
              {canManageCompany
                ? 'Update the legal name and contact information shown across your workspace.'
                : 'Company information managed by your workspace owner.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {company.loading ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : company.error ? (
              <div className="flex items-center justify-between gap-3 text-sm text-destructive">
                <span>{company.error}</span>
                <Button variant="outline" size="sm" onClick={company.reload}>Retry</Button>
              </div>
            ) : canManageCompany ? (
              <div className="grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="company-name">Company name</Label>
                    <Input
                      id="company-name"
                      value={form.name || ''}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="company-email">Company email</Label>
                    <Input
                      id="company-email"
                      type="email"
                      value={form.email || ''}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="company-phone">Phone number</Label>
                    <Input
                      id="company-phone"
                      value={form.phone || ''}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+234 800 000 0000"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="company-address">Office address</Label>
                    <Input
                      id="company-address"
                      value={form.address || ''}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Lagos, Nigeria"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button onClick={() => void saveCompany()} disabled={savingCompany}>
                    {savingCompany ? 'Saving...' : 'Save company details'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Company name</span>
                  <p className="mt-1 text-sm font-semibold text-foreground">{company.data?.name || 'Not set'}</p>
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Email</span>
                  <p className="mt-1 text-sm font-semibold text-foreground">{company.data?.email || 'Not set'}</p>
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Phone</span>
                  <p className="mt-1 text-sm font-semibold text-foreground">{company.data?.phone || 'Not set'}</p>
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Address</span>
                  <p className="mt-1 text-sm font-semibold text-foreground">{company.data?.address || 'Not set'}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* 3. Password */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <CardTitle>Password</CardTitle>
          </div>
          <CardDescription>Use at least 10 characters with letters and numbers.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              disabled={savingPassword || !passwords.currentPassword || passwords.newPassword.length < 10}
              onClick={() => void changePassword()}
            >
              {savingPassword ? 'Updating...' : 'Update password'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 4. Active sessions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Laptop className="h-4 w-4 text-primary" />
              <CardTitle>Active sessions</CardTitle>
            </div>
            <CardDescription>Devices currently signed into your account</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => setLogoutAllOpen(true)}>
            <LogOut className="h-4 w-4" />
            Sign out everywhere
          </Button>
        </CardHeader>
        <CardContent>
          {sessions.loading ? (
            <div className="grid gap-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : (sessions.data || []).length ? (
            <ul className="divide-y divide-border">
              {(sessions.data || []).map((session) => (
                <li
                  key={session.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {deviceLabel(session.userAgent, session.deviceName)}
                      </span>
                      {session.current ? <Badge variant="success">This device</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Last active {formatDate(session.lastUsedAt)}
                      {session.ip ? ` · ${session.ip}` : ''}
                    </p>
                  </div>
                  {!session.current ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={revokingId === session.id}
                      onClick={() => void revokeSession(session.id)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No active sessions found.</p>
          )}
        </CardContent>
      </Card>

      <LegalLinks className="flex gap-5 text-sm text-muted-foreground [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a:hover]:underline" newTab />

      <AlertDialog open={logoutAllOpen} onOpenChange={setLogoutAllOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
            <AlertDialogDescription>
              This ends every active Paymeo session, including this browser. You will need to sign in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void logoutAll()}>Sign out everywhere</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
