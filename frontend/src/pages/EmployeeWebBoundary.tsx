import { LogOut, Smartphone } from 'lucide-react'

export function EmployeeWebBoundary({ onLogout }: { onLogout: () => void }) {
  return (
    <main className="employee-web-boundary">
      <img src="/paymeo-mark.svg" alt="Paymeo" style={{ width: 36, height: 36, objectFit: 'contain' }} />
      <span><Smartphone size={28} /></span>
      <h1>Employee access is mobile-only.</h1>
      <p>The Paymeo web workspace is reserved for company payroll operations. Use the Paymeo mobile app to view payments, payslips, and personal alerts.</p>
      <button className="btn-secondary" onClick={onLogout}><LogOut size={17} /> Sign out</button>
    </main>
  )
}
