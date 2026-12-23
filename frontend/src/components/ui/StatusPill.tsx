import { Badge } from '@/components/shadcn/badge'
import { labelFor, statusBadgeVariant } from '@/labels'

export function StatusPill({ value }: { value: string }) {
  return <Badge variant={statusBadgeVariant(value)}>{labelFor(value)}</Badge>
}
