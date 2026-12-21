import { cleanInvisible, plural, splitLines } from '../text'
import type { InputSummary, Issue } from '../types'

/** Tabela NCM do Siscomex, gerada por scripts/update-ncm.mjs em public/ncm.json. */
export interface NcmTable {
  /** Data da versão vigente, como 17/12/2026. */
  date: string
  /** Ato que publicou a versão, como "Resolução Gecex nº 948/2026". */
  act: string
  /** Código sem pontos e descrição. Os agrupamentos (capítulo, posição...) vêm antes dos códigos de 8 dígitos. */
  items: [code: string, description: string][]
}

export interface NcmEntry {
  /** 8 números, sem pontos. */
  code: string
  /** A descrição do próprio código, como "-- Outros". */
  description: string
  /** Da posição até o código, separada por " > ", para entender um "Outros". */
  path: string
}

/** 0201.30.00: o formato das tabelas e da TIPI. */
export const formatNcm = (code: string) =>
  code.length === 8 ? `${code.slice(0, 4)}.${code.slice(4, 6)}.${code.slice(6)}` : code

/** Sem acento e em minúsculas, para a busca achar "acucar" em "Açúcar". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export interface NcmIndex {
  table: NcmTable
  /** Só os códigos que podem ir na nota, em ordem. */
  entries: NcmEntry[]
  byCode: Map<string, NcmEntry>
  /** Agrupamentos (2 a 7 números): existem, mas não vão na nota. */
  groups: Map<string, string>
  /** Texto de busca de cada código, sem acentos. */
  folded: string[]
}

/** Monta os caminhos uma vez só: são 10 mil códigos. */
export function indexNcm(table: NcmTable): NcmIndex {
  const groups = new Map<string, string>()
  const entries: NcmEntry[] = []
  for (const [code, description] of table.items) {
    if (code.length < 8) {
      groups.set(code, description)
      continue
    }
    // O capítulo (2 números) é largo demais para ajudar: o caminho começa na posição.
    const parents = [4, 5, 6, 7].map((size) => groups.get(code.slice(0, size))).filter((text): text is string => Boolean(text))
    entries.push({ code, description, path: [...parents, description].join(' > ') })
  }
  return {
    table,
    entries,
    byCode: new Map(entries.map((entry) => [entry.code, entry])),
    groups,
    folded: entries.map((entry) => fold(`${entry.path} ${entry.code}`)),
  }
}

const MAX_RESULTS = 200

/** Procura pelo começo do código ou por palavras da descrição, em qualquer ordem. */
export function searchNcm(index: NcmIndex, query: string): { entries: NcmEntry[]; total: number } {
  const text = query.trim()
  if (!text) return { entries: [], total: 0 }
  const digits = text.replace(/[.\s-]/g, '')
  let found: NcmEntry[]
  if (/^\d+$/.test(digits)) found = index.entries.filter(({ code }) => code.startsWith(digits))
  else {
    const words = fold(text).split(/\s+/).filter(Boolean)
    found = index.entries.filter((_, position) => words.every((word) => index.folded[position].includes(word)))
  }
  return { entries: found.slice(0, MAX_RESULTS), total: found.length }
}

/* ---------- Conferir uma lista ---------- */

export type NcmReading =
  | { ok: true; code: string; entry: NcmEntry | null; note?: string }
  | { ok: false; code: string; reason: string }

/** Na NF-e, item de serviço (sem mercadoria) leva NCM 00. */
const SERVICE = '00'

export function readNcm(index: NcmIndex, text: string): NcmReading {
  const code = text.replace(/[.\s-]/g, '')
  if (code === SERVICE) return { ok: true, code, entry: null, note: 'serviço: a NF-e aceita 00 para item sem mercadoria' }
  if (!/^\d+$/.test(code)) return { ok: false, code: text.trim(), reason: 'NCM só tem números' }
  // 7 números: o Excel apagou o zero do começo (capítulos 01 a 09).
  const full = code.length === 7 && index.byCode.has(`0${code}`) ? `0${code}` : code
  if (full.length === 8) {
    const entry = index.byCode.get(full)
    if (entry) return { ok: true, code: full, entry, note: full === code ? undefined : 'completei o zero que o Excel apagou' }
    const group = [7, 6, 5, 4].map((size) => full.slice(0, size)).find((prefix) => index.groups.has(prefix))
    return {
      ok: false,
      code: full,
      reason: group ? `não existe na tabela vigente; procure os que começam com ${group}` : 'não existe na tabela vigente',
    }
  }
  if (index.groups.has(full)) {
    return { ok: false, code: full, reason: `${full.length} números: é um agrupamento; na nota o NCM tem 8` }
  }
  return { ok: false, code: full, reason: `${full.length} números, mas o NCM tem 8` }
}

export interface NcmList {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
  invalidLines: number[]
}

/** Uma célula com cara de NCM: 8 números, com ou sem pontos, ou 7 quando o Excel apagou o zero. */
const NCM_CELL = /^(\d{4}\.?\d{2}\.?\d{2}|\d{2,8}|00)$/

export function checkNcmList(index: NcmIndex, pasted: string, onlyInvalid: boolean): NcmList {
  if (!pasted.trim()) return { text: '', stats: [], issues: [], summary: undefined, invalidLines: [] }
  const rows: { line: number; reading: NcmReading }[] = []
  const withoutNcm: number[] = []
  splitLines(cleanInvisible(pasted).text).forEach((content, position) => {
    if (!content.trim()) return
    const line = position + 1
    const cells = content
      .split(/[\t;|,]/)
      .map((cell) => cell.trim())
      .filter((cell) => NCM_CELL.test(cell))
    // Com várias colunas de números (código do produto, NCM), vale a que tem jeito de NCM.
    const best = cells.find((cell) => cell.replaceAll('.', '').length >= 7) ?? (cells.length === 1 ? cells[0] : undefined)
    if (best) rows.push({ line, reading: readNcm(index, best) })
    else if (!(line === 1 && !/\d/.test(content))) withoutNcm.push(line)
  })

  const shown = onlyInvalid ? rows.filter(({ reading }) => !reading.ok) : rows
  const invalid = rows.filter(({ reading }) => !reading.ok)
  const reasons = new Map<string, number[]>()
  for (const { line, reading } of invalid) {
    if (!reading.ok) {
      const key = reading.reason.replace(/; procure os que começam com \d+$/, '')
      reasons.set(key, [...(reasons.get(key) ?? []), line])
    }
  }
  const issues: Issue[] = [...reasons].map(([reason, lines]) => ({
    level: 'error',
    message: `${plural(lines.length, 'inválido', 'inválidos')}: ${reason}`,
    lines,
  }))
  if (withoutNcm.length) issues.push({ level: 'error', message: 'Não achei NCM', lines: withoutNcm })
  const padded = rows.filter(({ reading }) => reading.ok && reading.note?.startsWith('completei')).map(({ line }) => line)
  if (padded.length) issues.push({ level: 'warning', message: 'Completei o zero à esquerda que o Excel apagou', lines: padded })
  if (rows.length && !invalid.length && !withoutNcm.length) {
    issues.push({ level: 'success', message: `Todos existem na tabela vigente em ${index.table.date}.` })
  }
  const badLines = [...new Set([...invalid.map(({ line }) => line), ...withoutNcm])].toSorted((a, b) => a - b)
  return {
    text: shown
      .map(({ reading }) =>
        reading.ok
          ? `${formatNcm(reading.code)}\tVálido\t${reading.entry?.path ?? reading.note ?? ''}`
          : `${reading.code}\tInválido\t${reading.reason}`,
      )
      .join('\n'),
    stats: [plural(rows.length - invalid.length, 'válido', 'válidos'), plural(invalid.length, 'inválido', 'inválidos')],
    issues,
    summary: { items: rows.length, noun: ['NCM', 'NCMs'], duplicates: null, invalid: badLines.length, invalidLines: badLines },
    invalidLines: shown.flatMap(({ reading }, i) => (reading.ok ? [] : [i + 1])),
  }
}
