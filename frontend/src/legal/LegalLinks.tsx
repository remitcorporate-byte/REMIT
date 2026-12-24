/** Opens in a new tab where leaving the page would lose what someone has typed. */
export function LegalLinks({ className, newTab = false }: { className?: string; newTab?: boolean }) {
  const target = newTab ? { target: '_blank', rel: 'noopener' } : {}
  return (
    <nav className={className} aria-label="Legal">
      <a href="/privacy" {...target}>Privacy</a>
      <a href="/cookies" {...target}>Cookies</a>
      <a href="/terms" {...target}>Terms</a>
    </nav>
  )
}
