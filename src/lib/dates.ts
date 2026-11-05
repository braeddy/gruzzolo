// Date come stringhe 'AAAA-MM-GG' nel giorno locale del telefono.

export function toDay(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function today() {
  return toDay(new Date())
}

export function fromDay(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(day: string, n: number) {
  const d = fromDay(day)
  d.setDate(d.getDate() + n)
  return toDay(d)
}

/** aggiunge mesi tenendo il giorno (31 gennaio + 1 mese = 28/29 febbraio) */
export function addMonths(day: string, n: number) {
  const d = fromDay(day)
  const wanted = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(wanted, last))
  return toDay(d)
}

/** 'AAAA-MM' */
export function monthOf(day: string) {
  return day.slice(0, 7)
}

export function shiftMonth(month: string, n: number) {
  return monthOf(addMonths(`${month}-01`, n))
}

export function endOfMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return toDay(new Date(y, m, 0))
}

export function daysInMonth(month: string) {
  return Number(endOfMonth(month).slice(8))
}

export function daysBetween(a: string, b: string) {
  return Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000)
}

const monthFmt = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' })
const monthShortFmt = new Intl.DateTimeFormat('it-IT', { month: 'short' })
const dayFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
const shortFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' })
const fullFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })

/** "ottobre 2026" */
export function monthLabel(month: string) {
  return monthFmt.format(fromDay(`${month}-01`))
}

/** "ad agosto 2027", "a marzo 2027" */
export function atMonth(month: string) {
  const label = monthLabel(month)
  return /^[ao]/.test(label) ? `ad ${label}` : `a ${label}`
}

/** "ott" */
export function monthShort(month: string) {
  return monthShortFmt.format(fromDay(`${month}-01`)).replace('.', '')
}

/** "Oggi", "Ieri" oppure "lunedì 26 ottobre" */
export function dayLabel(day: string) {
  const t = today()
  if (day === t) return 'Oggi'
  if (day === addDays(t, -1)) return 'Ieri'
  if (day === addDays(t, 1)) return 'Domani'
  const text = dayFmt.format(fromDay(day))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "26 ott" */
export function shortDate(day: string) {
  return shortFmt.format(fromDay(day)).replace('.', '')
}

/** "26 ottobre 2026" */
export function fullDate(day: string) {
  return fullFmt.format(fromDay(day))
}
