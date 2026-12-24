import { useEffect, useState } from 'react'
import { api, formatDate, formatNaira } from '@/api'
import { Button } from '@/components/shadcn/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/shadcn/dialog'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/shadcn/input-otp'
import { toast } from '@/components/shadcn/sonner'
import type { Payroll } from '@/types'

type ApprovalCodeDialogProps = {
  payroll: Pick<Payroll, 'id' | 'totalAmount' | 'serviceFee' | 'totalDebit' | 'employeeCount' | 'scheduledDate' | 'note'> | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onApproved: () => void
}

export function ApprovalCodeDialog({ payroll, open, onOpenChange, onApproved }: ApprovalCodeDialogProps) {
  const [step, setStep] = useState<'confirm' | 'otp'>('confirm')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setStep('confirm')
      setCode('')
      setError('')
      setLoading(false)
    }
  }, [open, payroll?.id])

  if (!payroll) return null

  const requestApproval = async () => {
    setLoading(true)
    setError('')
    try {
      const challenge = await api.approvalCode(payroll.id)
      if (challenge.required) {
        setStep('otp')
        toast.info('Approval code sent to your email.')
      } else {
        await api.approvePayroll(payroll.id)
        toast.success('Payroll approved.')
        onOpenChange(false)
        onApproved()
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not start payroll approval'
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const confirmWithCode = async () => {
    const trimmed = code.trim()
    if (!/^\d{6}$/.test(trimmed)) {
      setError('Enter the 6-digit approval code sent to your email.')
      return
    }
    setLoading(true)
    setError('')
    try {
      await api.approvePayroll(payroll.id, trimmed)
      toast.success('Payroll approved.')
      onOpenChange(false)
      onApproved()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid approval code'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {step === 'confirm' ? (
          <>
            <DialogHeader>
              <DialogTitle>Approve payroll run</DialogTitle>
              <DialogDescription>
                Approving reserves funds in the company wallet and schedules transfers for release.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Take-home pay</span>
                <strong className="tabular-nums">{formatNaira(payroll.totalAmount)}</strong>
              </div>
              {payroll.serviceFee > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Paymeo fee</span>
                  <strong className="tabular-nums">{formatNaira(payroll.serviceFee)}</strong>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-b border-border pb-2">
                <span className="text-muted-foreground">Total from wallet</span>
                <strong className="tabular-nums">{formatNaira(payroll.totalDebit)}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Employees</span>
                <strong>{payroll.employeeCount} people</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Payday</span>
                <strong>{formatDate(payroll.scheduledDate)}</strong>
              </div>
              {payroll.note ? (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Label</span>
                  <strong>{payroll.note}</strong>
                </div>
              ) : null}
            </div>
            {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                Cancel
              </Button>
              <Button type="button" onClick={requestApproval} disabled={loading}>
                {loading ? 'Checking...' : 'Continue to approve'}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Enter 6-digit approval code</DialogTitle>
              <DialogDescription>
                Check your email for the one-time approval code for this {formatNaira(payroll.totalDebit)} payroll run.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-3 py-3">
              <InputOTP maxLength={6} value={code} onChange={(val) => { setCode(val); setError('') }}>
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
              <Button type="button" variant="link" size="sm" onClick={requestApproval} disabled={loading}>
                Resend approval code
              </Button>
            </div>
            {error ? <p className="text-center text-sm font-medium text-destructive">{error}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                Cancel
              </Button>
              <Button type="button" onClick={confirmWithCode} disabled={loading || code.trim().length < 6}>
                {loading ? 'Approving...' : 'Approve payroll'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
