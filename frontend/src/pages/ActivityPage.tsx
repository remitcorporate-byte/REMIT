import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { api, formatDate } from '@/api'
import { Badge } from '@/components/shadcn/badge'
import { Button } from '@/components/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/shadcn/card'
import { Input } from '@/components/shadcn/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/shadcn/select'
import { Skeleton } from '@/components/shadcn/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table'
import { useLoad } from '@/hooks/useLoad'
import { auditActionLabel, auditActorName, auditSentence } from '@/labels'
import type { AuditLog } from '@/types'

type Category = 'ALL' | 'PAYROLL' | 'TEAM' | 'PEOPLE' | 'SECURITY' | 'OTHER'

function categoryForEntry(entry: AuditLog): Exclude<Category, 'ALL'> {
  const action = entry.action.toUpperCase()
  if (action.startsWith('PAYROLL_') || action.startsWith('APPROVAL_CODE')) return 'PAYROLL'
  if (action.startsWith('TEAM_')) return 'TEAM'
  if (action.startsWith('EMPLOYEE_')) return 'PEOPLE'
  if (
    action.startsWith('LOGIN_') ||
    action.startsWith('LOGOUT') ||
    action.startsWith('PASSWORD_') ||
    action.startsWith('REFRESH_')
  ) {
    return 'SECURITY'
  }
  return 'OTHER'
}

const CATEGORY_LABELS: Record<Category, string> = {
  ALL: 'All activity',
  PAYROLL: 'Payroll',
  TEAM: 'Team access',
  PEOPLE: 'Employees',
  SECURITY: 'Sign-in and security',
  OTHER: 'Workspace',
}

export function ActivityPage() {
  const audit = useLoad(api.auditLog)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<Category>('ALL')

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (audit.data || []).filter((entry) => {
      if (category !== 'ALL' && categoryForEntry(entry) !== category) return false
      if (!query) return true
      const text = `${auditSentence(entry)} ${auditActionLabel(entry.action)} ${auditActorName(entry)}`.toLowerCase()
      return text.includes(query)
    })
  }, [audit.data, category, search])

  return (
    <div className="grid grid-cols-1 gap-5">
      <Card>
        <CardHeader className="grid gap-4 space-y-0">
          <div>
            <CardTitle>Workspace activity log</CardTitle>
            <CardDescription>
              Plain-language record of payroll approvals, team access changes, employee updates, and sign-in events.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by person or action"
                className="pl-9"
              />
            </div>
            <Select value={category} onValueChange={(value) => setCategory(value as Category)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CATEGORY_LABELS) as Category[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {CATEGORY_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {audit.loading ? (
            <div className="grid gap-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : audit.error ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <span>{audit.error}</span>
              <Button variant="outline" size="sm" onClick={audit.reload}>Try again</Button>
            </div>
          ) : filtered.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>What happened</TableHead>
                  <TableHead className="hidden md:table-cell">Area</TableHead>
                  <TableHead className="hidden md:table-cell">Actor</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((entry) => {
                  const cat = categoryForEntry(entry)
                  const isAlert = ['LOGIN_FAILURE', 'REFRESH_REUSE_DETECTED', 'APPROVAL_CODE_FAILED', 'PAYROLL_CANCELLED'].includes(entry.action)
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <div className="font-semibold text-foreground">{auditSentence(entry)}</div>
                        <div className="text-xs text-muted-foreground">{auditActionLabel(entry.action)}</div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant={isAlert ? 'destructive' : 'secondary'}>{CATEGORY_LABELS[cat]}</Badge>
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{auditActorName(entry)}</TableCell>
                      <TableCell className="min-w-28 text-right text-xs sm:whitespace-nowrap text-muted-foreground">
                        {formatDate(entry.createdAt)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No activity matches the selected filter.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
