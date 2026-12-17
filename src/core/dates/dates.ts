/** Contas com datas no formato AAAA-MM-DD, sempre em UTC para o horário de verão não atrapalhar. */

export type DateUnit = 'days' | 'weekdays' | 'months'

const DAY = 86_400_000

export function parseDate(text: string): Date | null {
  const [, year, month, day] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text) ?? []
  if (!year) return null
  const date = new Date(0)
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  return toIso(date) === text ? date : null
}

export const toIso = (date: Date) => date.toISOString().slice(0, 10)
export const formatDate = (date: Date) => date.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
export const weekdayOf = (date: Date) => date.toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'long' })

/** Hoje, no relógio de quem usa. */
export const today = (now = new Date()) => toIso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())))

const isWeekday = (date: Date) => date.getUTCDay() % 6 !== 0
const shift = (date: Date, days: number) => new Date(date.getTime() + days * DAY)

export interface DateDifference {
  days: number
  /** De segunda a sexta, sem descontar feriados. */
  weekdays: number
}

/** Conta do dia seguinte à primeira data até a segunda. Se ela vier antes, a conta é feita ao contrário. */
export function dateDifference(from: Date, to: Date): DateDifference {
  const [start, end] = from <= to ? [from, to] : [to, from]
  const days = Math.round((end.getTime() - start.getTime()) / DAY)
  const weeks = Math.floor(days / 7)
  let weekdays = weeks * 5
  for (let i = weeks * 7 + 1; i <= days; i++) if (isWeekday(shift(start, i))) weekdays++
  return { days, weekdays }
}

/** @param amount Negativo para subtrair. */
export function addToDate(date: Date, amount: number, unit: DateUnit): Date {
  if (unit === 'days') return shift(date, amount)
  if (unit === 'months') {
    // 31 de janeiro mais um mês é o último dia de fevereiro.
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth() + amount
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)))
  }
  let result = date
  for (let left = Math.abs(amount); left > 0; ) {
    result = shift(result, Math.sign(amount))
    if (isWeekday(result)) left--
  }
  return result
}
