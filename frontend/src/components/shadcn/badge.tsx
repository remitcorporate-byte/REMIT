import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center whitespace-nowrap rounded-md px-2.5 py-0.5 text-xs font-bold transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/20',
        secondary: 'bg-secondary text-secondary-foreground ring-1 ring-inset ring-border',
        outline: 'border border-border bg-transparent text-foreground',
        success: 'bg-[#e8faf3] text-[#087454] ring-1 ring-inset ring-[#b4f1dd] dark:bg-[rgba(30,229,159,0.14)] dark:text-[#2be8a6] dark:ring-[rgba(30,229,159,0.32)]',
        warning: 'bg-[#fff4df] text-[#9a5b08] ring-1 ring-inset ring-[#efd39e] dark:bg-[rgba(246,193,99,0.14)] dark:text-[#f6c163] dark:ring-[rgba(246,193,99,0.3)]',
        destructive: 'bg-[#fee2e2] text-[#b91c1c] ring-1 ring-inset ring-[#fecaca] dark:bg-[rgba(239,68,68,0.18)] dark:text-[#fca5a5] dark:ring-[rgba(239,68,68,0.32)]',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
