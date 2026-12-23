// Money is stored as integer minor units (paisa / cents). Never floats.

export type NumberFormat = 'intl' | 'lakh'

let defaults = { currency: 'PKR', format: 'intl' as NumberFormat }
export function setMoneyDefaults(currency: string, format: NumberFormat) {
  defaults = { currency, format }
}
export function baseCurrency() {
  return defaults.currency
}

const symbols: Record<string, string> = {
  PKR: 'Rs', INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED', SAR: 'SAR', CAD: 'C$', AUD: 'A$', BDT: '৳',
}
export const currencies = ['PKR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'INR', 'CAD', 'AUD', 'BDT']

export function symbol(cur = defaults.currency) {
  return symbols[cur] ?? cur
}

function group(n: bigint | number, format: NumberFormat) {
  return new Intl.NumberFormat(format === 'lakh' ? 'en-IN' : 'en-US').format(n as number)
}

/** 2500000 → "Rs 25,000"; keeps paisa only when there are some. */
export function money(minor: number | null | undefined, opts: { currency?: string; sign?: boolean; bare?: boolean; format?: NumberFormat } = {}) {
  if (minor == null || Number.isNaN(minor)) return '—'
  const cur = opts.currency ?? defaults.currency
  const fmt = opts.format ?? defaults.format
  const neg = minor < 0
  const abs = Math.abs(Math.round(minor))
  const whole = Math.floor(abs / 100)
  const frac = abs % 100
  let s = group(whole, fmt)
  if (frac) s += '.' + String(frac).padStart(2, '0')
  const sign = neg ? '−' : opts.sign && minor > 0 ? '+' : ''
  return opts.bare ? `${sign}${s}` : `${sign}${symbol(cur)} ${s}`
}

/** Short form for tight spaces: Rs 2.5L / Rs 1.2Cr, or Rs 250K / Rs 1.2M. */
export function moneyShort(minor: number | null | undefined, opts: { currency?: string; format?: NumberFormat } = {}) {
  if (minor == null) return '—'
  const cur = opts.currency ?? defaults.currency
  const fmt = opts.format ?? defaults.format
  const v = Math.abs(minor) / 100
  const neg = minor < 0 ? '−' : ''
  const trim = (x: number) => (x >= 100 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''))
  let s: string
  if (fmt === 'lakh') {
    if (v >= 1e7) s = trim(v / 1e7) + 'Cr'
    else if (v >= 1e5) s = trim(v / 1e5) + 'L'
    else if (v >= 1e3) s = trim(v / 1e3) + 'K'
    else s = trim(v)
  } else {
    if (v >= 1e9) s = trim(v / 1e9) + 'B'
    else if (v >= 1e6) s = trim(v / 1e6) + 'M'
    else if (v >= 1e3) s = trim(v / 1e3) + 'K'
    else s = trim(v)
  }
  return `${neg}${symbol(cur)} ${s}`
}

/** "25,000" / "25k" / "2.5L" / "1.2cr" / "1,250.50" → minor units, or null. */
export function parseAmount(input: string): number | null {
  const t = input.replace(/[,\s]/g, '').replace(/^(rs|pkr|\$|₹|€|£)/i, '').toLowerCase()
  if (!t) return null
  const m = t.match(/^(\d+(?:\.\d+)?)(k|l|lac|lakh|lakhs|cr|crore|m)?$/)
  if (!m) return null
  const mult = { k: 1e3, l: 1e5, lac: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, m: 1e6 }[m[2] as string] ?? 1
  // work in strings to avoid float drift: amount × mult × 100
  const [i, f = ''] = m[1].split('.')
  const paisa = BigInt(i + (f + '00').slice(0, 2)) * BigInt(mult) + BigInt(f.length > 2 ? Math.round(Number('0.' + f.slice(2)) * mult) : 0)
  const n = Number(paisa)
  return Number.isSafeInteger(n) ? n : null
}

/** minor → plain editable string "25000" or "1250.5" */
export function toInput(minor: number | null | undefined) {
  if (minor == null) return ''
  const whole = Math.trunc(minor / 100)
  const frac = Math.abs(minor % 100)
  return frac ? `${whole}.${String(frac).padStart(2, '0')}` : String(whole)
}

/** Largest-remainder split: shares always add up to the total exactly. */
export function splitByPct(total: number, pcts: number[]): number[] {
  const sum = pcts.reduce((a, b) => a + b, 0)
  if (!sum || total <= 0) return pcts.map(() => 0)
  const raw = pcts.map((p) => (total * p) / sum)
  const base = raw.map(Math.floor)
  let left = total - base.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left <= 0) break
    base[i]++
    left--
  }
  return base
}

export function pct(n: number | null | undefined, digits = 0) {
  if (n == null) return '—'
  return `${Number(n).toFixed(digits).replace(/\.0+$/, '')}%`
}
