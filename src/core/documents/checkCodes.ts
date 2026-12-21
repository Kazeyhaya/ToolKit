import { cleanInvisible, plural, splitLines } from '../text'
import type { Issue } from '../types'
import type { DocumentList, DocumentOptions } from './checkDocuments'
import { readGtin } from './gtin'
import { readIe, UF_LIST } from './ie'

/** Código de barras e Inscrição Estadual: um número por célula, sem descobrir o tipo pelo tamanho. */

export type CodeKind = 'gtin' | 'ie'

export type CodeReading =
  | { ok: true; code: string; wasPadded: boolean; note?: string }
  | { ok: false; code: string; reason: string }

const NAMES: Record<CodeKind, { one: string; none: string; success: string }> = {
  gtin: {
    one: 'código de barras',
    none: 'Não achei código de barras',
    success: 'Todos os códigos de barras são válidos. O cadastro na GS1 não é conferido aqui.',
  },
  ie: {
    one: 'inscrição',
    none: 'Não achei Inscrição Estadual',
    success: 'Todas as inscrições são válidas. A situação na SEFAZ não é conferida aqui.',
  },
}

/** O que pode ser o código em uma célula. Texto comum, como o nome do cliente, fica de fora. */
function candidate(kind: CodeKind, cell: string): string | null {
  const text = cell.trim()
  if (!text) return null
  if (kind === 'gtin') return /^(sem gtin|[\d\s.-]+|\d+([.,]\d+)?e\+?\d+)$/i.test(text) ? text : null
  return /^(isento|isenta|[\dPp.\-/\s]+)$/i.test(text) && /\d|isent/i.test(text) ? text : null
}

/** A sigla do estado na mesma linha, como na planilha de clientes. */
const ufOf = (cells: string[]) => cells.map((cell) => cell.trim().toUpperCase()).find((cell) => UF_LIST.includes(cell))

interface Row {
  line: number
  reading: CodeReading
}

export function checkCodes(pasted: string, kind: CodeKind, options: DocumentOptions): DocumentList {
  const rows: Row[] = []
  const withoutCode: number[] = []
  splitLines(cleanInvisible(pasted).text).forEach((content, index) => {
    if (!content.trim()) return
    const line = index + 1
    // Vírgula não separa: 7,89E+12 é um número só.
    const cells = content.split(/[\t;|]/)
    const found = cells.map((cell) => candidate(kind, cell)).filter((cell): cell is string => cell !== null)
    const uf = ufOf(cells) ?? options.uf
    rows.push(...found.map((text) => ({ line, reading: kind === 'gtin' ? readGtin(text) : readIe(text, uf) })))
    const isHeader = line === 1 && !/\d/.test(content)
    if (!found.length && !isHeader) withoutCode.push(line)
  })

  const seen = new Set<string>()
  const repeated: number[] = []
  const listed = rows.filter(({ line, reading }) => {
    const isRepeated = seen.has(reading.code)
    seen.add(reading.code)
    if (isRepeated) repeated.push(line)
    return !isRepeated || !options.dedupe
  })
  const valid = listed.filter(({ reading }) => reading.ok)
  const invalid = listed.filter(({ reading }) => !reading.ok)
  const shown = { all: listed, valid, invalid }[options.show]
  const invalidRows = rows.filter(({ reading }) => !reading.ok)
  const badLines = new Set([...invalidRows.map(({ line }) => line), ...withoutCode])

  return {
    text: shown.map(({ reading }) => writeRow(reading, options)).join('\n'),
    stats: [plural(valid.length, 'válido', 'válidos'), plural(invalid.length, 'inválido', 'inválidos')],
    issues: describe(kind, rows, withoutCode, repeated, options),
    summary: rows.length || withoutCode.length
      ? {
          items: rows.length,
          noun: kind === 'gtin' ? ['código', 'códigos'] : ['inscrição', 'inscrições'],
          duplicates: options.dedupe ? repeated.length : null,
          invalid: invalidRows.length + withoutCode.length,
          invalidLines: [...badLines].toSorted((a, b) => a - b),
        }
      : undefined,
    invalidLines: shown.flatMap(({ reading }, i) => (reading.ok ? [] : [i + 1])),
  }
}

function writeRow(reading: CodeReading, { show }: DocumentOptions): string {
  if (!reading.ok) return `${reading.code}\tInválido\t${reading.reason}`
  return show === 'valid' ? reading.code : `${reading.code}\tVálido\t${reading.note ?? ''}`
}

function describe(kind: CodeKind, rows: Row[], withoutCode: number[], repeated: number[], { dedupe }: DocumentOptions): Issue[] {
  const issues: Issue[] = []
  const reasons = new Map<string, number[]>()
  for (const { line, reading } of rows) {
    if (!reading.ok) reasons.set(reading.reason, [...(reasons.get(reading.reason) ?? []), line])
  }
  for (const [reason, lines] of reasons) {
    issues.push({ level: 'error', message: `${plural(lines.length, 'inválido', 'inválidos')}: ${reason}`, lines })
  }
  if (withoutCode.length) issues.push({ level: 'error', message: NAMES[kind].none, lines: withoutCode })
  const padded = rows.filter(({ reading }) => reading.ok && reading.wasPadded).map(({ line }) => line)
  if (padded.length) issues.push({ level: 'warning', message: 'Completei os zeros à esquerda que faltavam', lines: padded })
  const internal = rows.filter(({ reading }) => reading.ok && reading.note?.startsWith('prefixo 2')).map(({ line }) => line)
  if (internal.length) {
    issues.push({ level: 'warning', message: 'Código de uso interno da loja (prefixo 2): na NF-e, informe SEM GTIN', lines: internal })
  }
  if (repeated.length) {
    issues.push({ level: 'info', message: dedupe ? 'Deixei fora os repetidos' : `${NAMES[kind].one[0].toUpperCase()}${NAMES[kind].one.slice(1)} repetido`, lines: repeated })
  }
  if (rows.length && !reasons.size && !withoutCode.length) issues.push({ level: 'success', message: NAMES[kind].success })
  return issues
}
