import { useMemo, useState } from 'react'
import { CheckCircle2, Circle, MoreHorizontal, Server, Shield, UserMinus, UserPlus } from 'lucide-react'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shadcn/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu'
import { Input } from '@/components/shadcn/input'
import { Label } from '@/components/shadcn/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/shadcn/select'
import { Skeleton } from '@/components/shadcn/skeleton'
import { toast } from '@/components/shadcn/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { useLoad } from '@/hooks/useLoad'
import { assignableRolesFor, canManageTargetMember, labelFor } from '@/labels'
import type { AssignableTeamRole, TeamMember } from '@/types'

export function TeamPage() {
  const { user, can } = useAuth()
  const canManageTeam = can('team.manage')
  const canReadSystem = can('system.read')
  const assignable = useMemo(() => assignableRolesFor(user?.role), [user?.role])

  const team = useLoad(api.team)
  const company = useLoad(api.company)
  const systemStatus = useLoad(
    () => (canReadSystem ? api.systemStatus() : Promise.resolve(null)),
    [canReadSystem],
  )

  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<TeamMember | null>(null)
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null)
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: (assignable[0] || 'ADMIN') as AssignableTeamRole,
    password: '',
  })

  const members = team.data || []
  const activeMembers = members.filter((member) => member.isActive)
  const deactivatedMembers = members.filter((member) => !member.isActive)

  const checklist = [
    {
      label: 'Company profile details filled in',
      done: Boolean(company.data?.name && company.data?.phone && company.data?.address),
    },
    {
      label: 'Admin invited for payroll approvals',
      done: activeMembers.some((member) => member.role === 'ADMIN'),
    },
    {
      label: 'HR teammate invited for payroll preparation',
      done: activeMembers.some((member) => member.role === 'HR'),
    },
    {
      label: 'Employees added to directory',
      done: (company.data?._count?.employees || 0) > 0,
    },
    {
      label: 'First payroll run created',
      done: (company.data?._count?.payrolls || 0) > 0,
    },
    ...(canReadSystem
      ? [
          {
            label: 'Workspace services online',
            done: Boolean(systemStatus.data?.apiConnected && systemStatus.data?.databaseConnected),
          },
        ]
      : []),
  ]
  const doneCount = checklist.filter((item) => item.done).length

  const systemHealthSummary = useMemo(() => {
    const s = systemStatus.data
    if (!s) return null
    const allOnline = s.apiConnected && s.databaseConnected && s.queueConnected
    return {
      healthy: allOnline,
      headline: allOnline
        ? 'All workspace services are running normally'
        : 'One or more workspace services need attention',
      details: [
        s.databaseConnected ? 'Company records are reachable.' : 'Database connection is currently unavailable.',
        s.queueConnected
          ? 'Scheduled payroll processing is connected.'
          : 'Scheduled payroll processing is disconnected.',
        s.paystackMode === 'live'
          ? 'Payment rail is connected in live mode.'
          : 'Payment rail is running in sandbox test mode.',
      ],
    }
  }, [systemStatus.data])

  const submitInvite = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
      toast.error('Enter first name, last name, and work email.')
      return
    }
    if (form.password && form.password.length < 8) {
      toast.error('Temporary password must be at least 8 characters, or leave blank to generate one.')
      return
    }
    setInviting(true)
    try {
      const created = await api.inviteTeamMember({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        role: form.role,
        password: form.password.trim() || undefined,
      })
      toast.success(`${created.firstName} ${created.lastName} invited as ${labelFor(created.role)}.`)
      setForm({ firstName: '', lastName: '', email: '', role: assignable[0] || 'ADMIN', password: '' })
      if (created.temporaryPassword) {
        setTempPassword(created.temporaryPassword)
      } else {
        setInviteOpen(false)
      }
      team.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not invite teammate')
    } finally {
      setInviting(false)
    }
  }

  const handleRoleChange = async (member: TeamMember, nextRole: AssignableTeamRole) => {
    if (member.role === nextRole) return
    setBusyMemberId(member.id)
    try {
      await api.updateTeamMemberRole(member.id, nextRole)
      toast.success(`${member.firstName} ${member.lastName} is now ${labelFor(nextRole)}.`)
      team.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update teammate role')
    } finally {
      setBusyMemberId(null)
    }
  }

  const handleDeactivate = async () => {
    if (!deactivateTarget) return
    setBusyMemberId(deactivateTarget.id)
    try {
      await api.deactivateTeamMember(deactivateTarget.id)
      toast.success(`${deactivateTarget.firstName} ${deactivateTarget.lastName} has been deactivated.`)
      setDeactivateTarget(null)
      team.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not deactivate teammate')
    } finally {
      setBusyMemberId(null)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      {/* Top workspace access summary */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Active access</span>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">{activeMembers.length}</p>
          </div>
          <div className="h-9 w-px bg-border" />
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Deactivated</span>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">{deactivatedMembers.length}</p>
          </div>
          <div className="h-9 w-px bg-border" />
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Approvers</span>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-foreground">
              {activeMembers.filter((m) => m.role === 'OWNER' || m.role === 'ADMIN').length}
            </p>
          </div>
        </div>
        {canManageTeam && assignable.length > 0 ? (
          <Button onClick={() => { setTempPassword(null); setInviteOpen(true) }}>
            <UserPlus className="h-4 w-4" />
            Invite teammate
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Workspace access</CardTitle>
            <CardDescription>
              Manage who can approve payroll, prepare runs, or export reports. Only the company owner can invite or change roles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {team.loading ? (
              <div className="grid gap-2">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : team.error ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                <span>{team.error}</span>
                <Button variant="outline" size="sm" onClick={team.reload}>Retry</Button>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="hidden md:table-cell">Last active</TableHead>
                    <TableHead className="hidden sm:table-cell">Status</TableHead>
                    {canManageTeam ? <TableHead className="px-2 text-right sm:px-4"><span className="max-sm:sr-only">Actions</span></TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((member) => {
                    const editable = canManageTeam && canManageTargetMember(user, member)
                    const isSelf = user?.id === member.id
                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {member.firstName} {member.lastName}
                            </span>
                            {isSelf ? <Badge variant="outline">You</Badge> : null}
                          </div>
                          <div className="break-all text-xs text-muted-foreground">{member.email}</div>
                        </TableCell>
                        <TableCell>
                          {editable && member.isActive ? (
                            <Select
                              value={member.role}
                              disabled={busyMemberId === member.id}
                              onValueChange={(value) => void handleRoleChange(member, value as AssignableTeamRole)}
                            >
                              <SelectTrigger className="h-8 w-24 text-xs sm:w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {assignable.map((role) => (
                                  <SelectItem key={role} value={role}>
                                    {labelFor(role)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant={member.role === 'OWNER' ? 'default' : 'secondary'}>
                              {labelFor(member.role)}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-xs md:table-cell text-muted-foreground">
                          {member.lastActiveAt ? formatDate(member.lastActiveAt) : 'Not signed in yet'}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <Badge variant={member.isActive ? 'success' : 'destructive'}>
                            {member.isActive ? 'Active' : 'Deactivated'}
                          </Badge>
                        </TableCell>
                        {canManageTeam ? (
                          <TableCell className="px-2 text-right sm:px-4">
                            {editable && member.isActive ? (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Actions for ${member.firstName} ${member.lastName}`}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Manage access</DropdownMenuLabel>
                                  {assignable
                                    .filter((role) => role !== member.role)
                                    .map((role) => (
                                      <DropdownMenuItem
                                        key={role}
                                        onSelect={() => void handleRoleChange(member, role)}
                                      >
                                        <Shield className="h-4 w-4" />
                                        Change role to {labelFor(role)}
                                      </DropdownMenuItem>
                                    ))}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    onSelect={() => setDeactivateTarget(member)}
                                  >
                                    <UserMinus className="h-4 w-4" />
                                    Deactivate account
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {member.role === 'OWNER' ? 'Protected' : isSelf ? 'Your account' : 'Inactive'}
                              </span>
                            )}
                          </TableCell>
                        ) : null}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          {doneCount < checklist.length ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Setup checklist</CardTitle>
                  <Badge variant={doneCount === checklist.length ? 'success' : 'secondary'}>
                    {doneCount}/{checklist.length}
                  </Badge>
                </div>
                <CardDescription>Keep company access and payroll readiness complete</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {checklist.map((item) => (
                  <div key={item.label} className="flex items-center gap-2.5 text-sm">
                    {item.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087454] dark:text-[#2be8a6]" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className={item.done ? 'text-muted-foreground line-through' : 'font-medium text-foreground'}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Role guide</CardTitle>
              <CardDescription>What each role can do in Paymeo</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <div>
                <Badge variant="default" className="mb-1">Owner</Badge>
                <p className="text-muted-foreground">
                  Account holder with full company control, team access, settings, and payroll approvals.
                </p>
              </div>
              <div>
                <Badge variant="secondary" className="mb-1">Admin</Badge>
                <p className="text-muted-foreground">
                  Manager who reviews and approves or cancels submitted payroll runs. Cannot prepare payroll, edit employees, fund the wallet, or manage the team.
                </p>
              </div>
              <div>
                <Badge variant="secondary" className="mb-1">HR</Badge>
                <p className="text-muted-foreground">
                  Manages employees, verifies bank details, funds the wallet, and prepares payroll. Cannot approve payroll.
                </p>
              </div>
              <div>
                <Badge variant="secondary" className="mb-1">Viewer</Badge>
                <p className="text-muted-foreground">
                  Read-only access to payroll history, transactions, and CSV exports.
                </p>
              </div>
            </CardContent>
          </Card>

          {canReadSystem ? (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-primary" />
                  <CardTitle>System health</CardTitle>
                </div>
                <CardDescription>Current status of workspace services</CardDescription>
              </CardHeader>
              <CardContent>
                {systemStatus.loading ? (
                  <Skeleton className="h-20 w-full" />
                ) : systemHealthSummary ? (
                  <div className="grid gap-2.5">
                    <div>
                      <Badge variant={systemHealthSummary.healthy ? 'success' : 'warning'}>
                        {systemHealthSummary.healthy ? 'Healthy' : 'Needs attention'}
                      </Badge>
                    </div>
                    <p className="text-sm font-semibold text-foreground">{systemHealthSummary.headline}</p>
                    <ul className="grid gap-1 text-xs text-muted-foreground">
                      {systemHealthSummary.details.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Unable to check service health right now.</p>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Invite teammate dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite teammate</DialogTitle>
            <DialogDescription>
              Choose the role that fits their job. You can assign {assignable.map(labelFor).join(', ')}.
            </DialogDescription>
          </DialogHeader>
          {tempPassword ? (
            <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-sm">
              <p className="font-semibold text-foreground">Teammate added successfully.</p>
              <p className="text-muted-foreground">
                Share this temporary password so they can sign in and set a new password:
              </p>
              <code className="rounded-md border border-border bg-card px-3 py-2 font-mono text-sm font-bold text-foreground">
                {tempPassword}
              </code>
              <DialogFooter>
                <Button onClick={() => { setTempPassword(null); setInviteOpen(false) }}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="team-invite-first">First name</Label>
                    <Input
                      id="team-invite-first"
                      value={form.firstName}
                      onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                      placeholder="Amaka"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="team-invite-last">Last name</Label>
                    <Input
                      id="team-invite-last"
                      value={form.lastName}
                      onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                      placeholder="Nnadi"
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="team-invite-email">Work email</Label>
                  <Input
                    id="team-invite-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="amaka@company.com"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Role</Label>
                  <Select
                    value={form.role}
                    onValueChange={(value) => setForm({ ...form, role: value as AssignableTeamRole })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                    <SelectContent>
                      {assignable.map((role) => (
                        <SelectItem key={role} value={role}>
                          {labelFor(role)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="team-invite-password">Temporary password (optional)</Label>
                  <Input
                    id="team-invite-password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Leave blank to generate automatically"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setInviteOpen(false)} disabled={inviting}>
                  Cancel
                </Button>
                <Button onClick={() => void submitInvite()} disabled={inviting}>
                  {inviting ? 'Sending invite...' : 'Send invite'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Deactivate confirmation */}
      <AlertDialog open={Boolean(deactivateTarget)} onOpenChange={(open) => { if (!open) setDeactivateTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate teammate?</AlertDialogTitle>
            <AlertDialogDescription>
              {deactivateTarget
                ? `${deactivateTarget.firstName} ${deactivateTarget.lastName} (${deactivateTarget.email}) will immediately lose access to this workspace.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDeactivate()}>Deactivate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
