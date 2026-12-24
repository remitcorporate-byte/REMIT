import { formatNairaExact } from './api'
import { labelFor } from './labels'
import type { Payroll, PayrollEmployee } from './types'

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

const longDate = (value: string | Date) => new Intl.DateTimeFormat('en-NG', { dateStyle: 'long' }).format(new Date(value))

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function underThousand(n: number): string {
  if (n >= 100) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${underThousand(n % 100)}` : ''}`
  if (n >= 20) return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`
  return ONES[n]
}

function wholeInWords(n: number): string {
  if (n === 0) return 'zero'
  const parts: string[] = []
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']] as const) {
    if (n >= size) parts.push(`${underThousand(Math.floor(n / size) % 1000)} ${name}`)
    n %= size
  }
  if (n && n < 100 && parts.length) return `${parts.join(', ')} and ${underThousand(n)}`
  if (n) parts.push(underThousand(n))
  return parts.join(', ')
}

/** 73778000 kobo reads "Seven hundred and thirty-seven thousand, seven hundred and eighty naira". */
export function amountInWords(kobo: number) {
  const words = `${wholeInWords(Math.floor(kobo / 100))} naira${kobo % 100 ? `, ${underThousand(kobo % 100)} kobo` : ''}`
  return words[0].toUpperCase() + words.slice(1)
}

const STYLES = `
  @page{size:A4;margin:0}
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;background:#e9eef5;color:#0f2854;font:14px/1.45 "Manrope Variable",Manrope,Arial,sans-serif}
  h1,h2,p,dl,dd{margin:0}
  .bar{position:sticky;top:0;z-index:1;display:flex;justify-content:flex-end;padding:14px 24px;background:#fff;border-bottom:1px solid #d5dfeb}
  .bar button{height:42px;padding:0 20px;border:0;border-radius:9px;background:#0461e5;color:#fff;font:inherit;font-weight:700;cursor:pointer}
  .bar button:focus-visible{outline:3px solid #9cc4ff;outline-offset:2px}
  .sheet{display:flex;flex-direction:column;width:100%;max-width:794px;min-height:1122px;margin:28px auto;background:#fff;box-shadow:0 18px 50px rgba(15,40,84,.14)}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding:44px 52px 30px}
  .top h1{font-size:25px;line-height:1.2;font-weight:800;letter-spacing:-.02em}
  .top p{margin-top:4px;color:#586a83;font-size:12.5px}
  .title{text-align:right;white-space:nowrap}
  .title strong{font-size:17px}
  .hero{margin:0 52px;padding:28px 30px;border-radius:16px;background:#0f2854;color:#fff}
  .hero-row{display:flex;justify-content:space-between;align-items:flex-start;gap:20px}
  .hero span{color:#b9cbe6;font-size:13px}
  .net{display:block;margin-top:3px;font-size:42px;line-height:1.15;font-weight:800;letter-spacing:-.035em}
  .words{margin-top:6px;color:#dbe6f6;font-size:13px}
  .status{flex:none;padding:5px 13px;border-radius:99px;font-size:12.5px;font-weight:700}
  .paid{background:#2be8a6;color:#063f2d}.waiting{background:#ffe2a8;color:#5e3c00}.failed{background:#ffd0d0;color:#7f1717}
  .split{display:flex;gap:3px;height:10px;margin-top:24px}
  .split i{border-radius:3px}
  .key{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:11px}
  .key span{display:flex;align-items:center;gap:7px;color:#dbe6f6;font-size:12px}
  .key i{width:9px;height:9px;border-radius:3px}
  .facts{display:grid;grid-template-columns:repeat(3,1fr);gap:20px 26px;padding:30px 52px}
  .facts dt{color:#586a83;font-size:12px}
  .facts dd{margin-top:2px;font-weight:700;overflow-wrap:anywhere}
  .columns{display:grid;grid-template-columns:1fr 1fr;margin:0 52px;border:1px solid #d5dfeb;border-radius:14px}
  .columns.one{grid-template-columns:1fr}
  .columns section{display:flex;flex-direction:column;padding:22px 24px}
  .columns section+section{border-left:1px solid #d5dfeb}
  h2{font-size:15px;font-weight:800}
  .line{display:flex;justify-content:space-between;gap:16px;padding-top:12px}
  .line span{color:#465874}
  .line b,.sum{font-variant-numeric:tabular-nums}
  .line b{font-weight:650;white-space:nowrap}
  .sum{margin-top:auto;padding-top:20px}
  .sum div{display:flex;justify-content:space-between;gap:16px;padding-top:13px;border-top:1px solid #d5dfeb;font-weight:800}
  .pension{display:flex;justify-content:space-between;align-items:center;gap:24px;margin:16px 52px 0;padding:18px 24px;border-radius:14px;background:#e8faf3}
  .pension p{margin-top:3px;color:#31594c;font-size:12.5px}
  .pension strong{font-size:19px;white-space:nowrap}
  .foot{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin:auto 52px 0;padding:20px 0 36px;border-top:1px solid #d5dfeb;color:#586a83;font-size:11.5px}
  .above-foot{height:32px}
  .foot b{color:#0f2854;overflow-wrap:anywhere}
  .mark{display:flex;flex:none;align-items:center;gap:8px;font-weight:700;color:#0f2854}
  .mark img{width:24px;height:22px;object-fit:contain}
  @media print{body{background:#fff}.bar{display:none}.sheet{max-width:none;min-height:297mm;margin:0;box-shadow:none}.hero,.columns,.pension{break-inside:avoid}}
  @media screen and (max-width:640px){
    .sheet{min-height:0;margin:0}.top,.facts{padding-left:20px;padding-right:20px}.top{padding-top:26px}
    .hero,.columns,.pension,.foot{margin-left:20px;margin-right:20px}.hero{padding:22px 20px}.net{font-size:31px}
    .facts,.columns{grid-template-columns:1fr 1fr}.columns{grid-template-columns:1fr}
    .columns section+section{border-left:0;border-top:1px solid #d5dfeb}.foot{flex-direction:column;align-items:flex-start}
  }`

const STATUS = {
  SUCCESS: ['Paid', 'paid'],
  PENDING: ['Not paid yet', 'waiting'],
  FAILED: ['Payment failed', 'failed'],
  REVERSED: ['Payment reversed', 'failed'],
} satisfies Record<PayrollEmployee['status'], [string, string]>

export function payslipHtml(payroll: Payroll, rowId: string, head = ''): string | null {
  const row = payroll.payrollEmployees?.find((item) => item.id === rowId)
  if (!row) return null
  const { employee } = row
  const name = `${employee.firstName} ${employee.lastName}`
  const [status, statusClass] = STATUS[row.status]
  // Runs made before deductions existed, and people who may not see salaries, have only the amount paid.
  const gross = row.grossAmount
  const hasBreakdown = typeof gross === 'number'
  const deductions = (
    [
      ['PAYE tax', row.payeAmount || 0, '#ffb020'],
      ['Employee pension (8%)', row.employeePension || 0, '#2be8a6'],
    ] as Array<[string, number, string]>
  ).filter(([, amount]) => amount > 0)
  const held = deductions.reduce((sum, [, amount]) => sum + amount, 0)
  const line = (label: string, amount: number) =>
    `<div class="line"><span>${escapeHtml(label)}</span><b>${escapeHtml(formatNairaExact(amount))}</b></div>`
  const sum = (label: string, amount: number) =>
    `<div class="sum"><div><span>${label}</span><span>${escapeHtml(formatNairaExact(amount))}</span></div></div>`
  const parts: typeof deductions = [['Take-home pay', row.amount, '#4b93ff'], ...deductions]

  const facts: Array<[string, string | null | undefined]> = [
    ['Employee', name],
    ['Position', employee.position],
    ['Department', employee.department],
    ['Pay schedule', employee.paymentFrequency && labelFor(employee.paymentFrequency)],
    ['Bank account', `${employee.bankName} ****${employee.accountNumberLast4 || '****'}`],
    ['Tax ID', employee.taxId],
    ['Pension provider', employee.pensionProvider],
    ['Pension number', employee.pensionPin],
  ]

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Payslip - ${escapeHtml(name)} - ${escapeHtml(longDate(payroll.scheduledDate))}</title><style>${head}${STYLES}</style></head><body>
  <div class="bar"><button type="button" id="print">Print or save as PDF</button></div>
  <main class="sheet">
    <header class="top">
      <div><h1>${escapeHtml(payroll.company?.name)}</h1>${payroll.company?.address ? `<p>${escapeHtml(payroll.company.address)}</p>` : ''}</div>
      <div class="title"><strong>Payslip</strong><p>Payday ${escapeHtml(longDate(payroll.scheduledDate))}</p></div>
    </header>
    <section class="hero">
      <div class="hero-row">
        <div><span>Take-home pay</span><strong class="net">${escapeHtml(formatNairaExact(row.amount))}</strong></div>
        <b class="status ${statusClass}">${status}</b>
      </div>
      <p class="words">${escapeHtml(amountInWords(row.amount))}</p>
      ${
        deductions.length
          ? `<div class="split">${parts.map(([, amount, color]) => `<i style="flex:${amount} 0 0;background:${color}"></i>`).join('')}</div>
        <div class="key">${parts.map(([label, , color]) => `<span><i style="background:${color}"></i>${escapeHtml(label)}</span>`).join('')}</div>`
          : ''
      }
    </section>
    <dl class="facts">${facts
      .filter(([, value]) => value)
      .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`)
      .join('')}</dl>
    ${
      hasBreakdown
        ? `<div class="columns">
      <section><h2>Earnings</h2>${line('Salary before deductions', gross)}${sum('Total earnings', gross)}</section>
      <section><h2>Deductions</h2>${
        deductions.map(([label, amount]) => line(label, amount)).join('') || '<div class="line"><span>Nothing was taken from this salary</span></div>'
      }${sum('Total deductions', held)}</section>
    </div>`
        : ''
    }
    ${
      row.employerPension
        ? `<section class="pension"><div><h2>Company pension contribution (10%)</h2><p>Paid by the company on top of the salary. With the employee's share, ${escapeHtml(
            formatNairaExact(row.employerPension + (row.employeePension || 0)),
          )} is due to the pension account.</p></div><strong>${escapeHtml(formatNairaExact(row.employerPension))}</strong></section>`
        : ''
    }
    <div class="above-foot"></div>
    <footer class="foot">
      <div>${
        row.transaction?.paystackReference ? `<p>Payment reference <b>${escapeHtml(row.transaction.paystackReference)}</b></p>` : ''
      }<p>Created on ${escapeHtml(longDate(new Date()))}</p></div>
      <div class="mark"><img src="${window.location.origin}/paymeo-mark.svg" alt="">Paid through Paymeo</div>
    </footer>
  </main></body></html>`
}

/** The app's own font files, so the payslip's window can use them too. */
function fontFaces() {
  return [...document.styleSheets]
    .flatMap((sheet) => {
      try {
        const base = sheet.href || window.location.href
        return [...sheet.cssRules]
          .filter((rule) => rule instanceof CSSFontFaceRule)
          .map((rule) => rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_match, url: string) => `url("${new URL(url, base).href}")`))
      } catch {
        return [] // Another site's stylesheet cannot be read.
      }
    })
    .join('')
}

/** Opens the payslip in its own tab, ready to read, print or save. False if the browser blocked the tab. */
export function openPayslip(payroll: Payroll, rowId: string) {
  const html = payslipHtml(payroll, rowId, fontFaces())
  const win = html ? window.open('', '_blank') : null
  if (!html || !win) return false
  win.document.write(html)
  win.document.close()
  win.document.getElementById('print')?.addEventListener('click', () => win.print())
  return true
}
