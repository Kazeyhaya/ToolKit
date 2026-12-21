import { formatCnpj } from '../cnpj/cnpj'
import { formatCpf } from '../nfe/accessKey'
import { cleanInvisible, plural, splitLines } from '../text'
import type { InputSummary, Issue } from '../types'
import { isCnpj, isCpf } from '../xml/documents'
import { checkCodes } from './checkCodes'

/** Confere listas de CPF, CNPJ, código de barras e Inscrição Estadual coladas do Excel ou de um texto. */

export type DocumentKind = 'cpf' | 'cnpj'

export interface DocumentOptions {
  /** "auto" descobre CPF ou CNPJ pelo tamanho. Código de barras e IE são escolhidos. */
  kind: 'auto' | DocumentKind | 'gtin' | 'ie'
  /** Estado das inscrições, quando a linha não traz a sigla. "" aceita qualquer um. */
  uf: string
  show: 'all' | 'valid' | 'invalid'
  punctuation: boolean
  dedupe: boolean
}

export const DEFAULT_DOCUMENT_OPTIONS: DocumentOptions = {
  kind: 'auto',
  uf: '',
  show: 'all',
  punctuation: true,
  dedupe: false,
}

export interface DocumentList {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
  /** Linhas do resultado com documento inválido. */
  invalidLines: number[]
}

const LENGTHS: Record<DocumentKind, number> = { cpf: 11, cnpj: 14 }
const LABELS: Record<DocumentKind, string> = { cpf: 'CPF', cnpj: 'CNPJ' }
/** O Excel apaga os zeros do começo. Com menos números que isto, é outro dado. */
const MIN_LENGTH = 8

const PREFIX = /^\s*(?:cpf|cnpj)(?:\s*\/\s*(?:cpf|cnpj))?\s*[:=]?\s*/i
const ONLY_NUMBERS = /^[\d.\-/\s]+$/
const CNPJ = String.raw`[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}`
const WHOLE_CNPJ = new RegExp(`^${CNPJ}$`)
const IN_TEXT = new RegExp(String.raw`(?<![0-9A-Z])(?:${CNPJ}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?![0-9A-Z])`, 'g')

const onlyCode = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, '')

export type DocumentReading =
  | { ok: true; kind: DocumentKind; code: string; wasPadded: boolean }
  | { ok: false; code: string; reason: string }

/** @param code Sem pontuação, em maiúsculas. */
export function readDocument(code: string, expected: 'auto' | DocumentKind): DocumentReading {
  const kinds: DocumentKind[] = expected === 'auto' ? ['cpf', 'cnpj'] : [expected]
  const isValid = (kind: DocumentKind, text: string) => (kind === 'cpf' ? isCpf(text) : isCnpj(text))

  const exact = kinds.find((kind) => code.length === LENGTHS[kind] && isValid(kind, code))
  if (exact) return { ok: true, kind: exact, code, wasPadded: false }

  const canPad = /^\d+$/.test(code) && code.length >= MIN_LENGTH
  const padded = kinds
    .filter((kind) => canPad && code.length < LENGTHS[kind])
    .map((kind) => ({ kind, code: code.padStart(LENGTHS[kind], '0') }))
    .filter((option) => isValid(option.kind, option.code))
  if (padded.length === 1) return { ok: true, ...padded[0], wasPadded: true }
  if (padded.length > 1) {
    return { ok: false, code, reason: 'sem os zeros do começo, pode ser CPF ou CNPJ; escolha o documento nas opções' }
  }
  return { ok: false, code, reason: explain(code, kinds) }
}

function explain(code: string, kinds: DocumentKind[]): string {
  const kind = kinds.find((option) => LENGTHS[option] === code.length)
  if (!kind) {
    const expected = kinds.map((option) => `${LABELS[option]} tem ${LENGTHS[option]}`).join(' e ')
    return `${plural(code.length, 'caractere', 'caracteres')}, mas ${expected}`
  }
  if (/^(.)\1+$/.test(code)) return `${LABELS[kind]} com todos os números iguais`
  return `os dígitos finais do ${LABELS[kind]} não conferem`
}

export const formatDocument = (kind: DocumentKind, code: string) =>
  kind === 'cpf' ? formatCpf(code) : formatCnpj(code)

/** Documentos de uma célula, que pode ter só o número ou um texto com ele no meio. */
function findInCell(cell: string): string[] {
  const text = cell.replace(PREFIX, '').trim().toUpperCase()
  if (ONLY_NUMBERS.test(text) || WHOLE_CNPJ.test(text)) return [onlyCode(text)]
  return (text.match(IN_TEXT) ?? []).map(onlyCode)
}

interface Row {
  line: number
  reading: DocumentReading
}

export function checkDocuments(pasted: string, options: DocumentOptions): DocumentList {
  if (!pasted.trim()) return { text: '', stats: [], issues: [], summary: undefined, invalidLines: [] }
  if (options.kind === 'gtin' || options.kind === 'ie') return checkCodes(pasted, options.kind, options)
  const kind = options.kind

  const rows: Row[] = []
  const withoutDocument: number[] = []
  let ignored = 0
  splitLines(cleanInvisible(pasted).text).forEach((content, index) => {
    if (!content.trim()) return
    const line = index + 1
    const codes = content.split(/[\t;,|]/).flatMap(findInCell).filter(Boolean)
    const readings = codes.map((code) => readDocument(code, kind))
    const hasValid = readings.some(({ ok }) => ok)
    // Ao lado de um documento válido, um número de outro tamanho é telefone, CEP, código...
    const kept = readings.filter(
      ({ ok, code }) => ok || !hasValid || Object.values(LENGTHS).includes(code.length),
    )
    ignored += readings.length - kept.length
    rows.push(...kept.map((reading) => ({ line, reading })))
    const isHeader = line === 1 && !/\d/.test(content)
    if (!kept.length && !isHeader) withoutDocument.push(line)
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
  const badLines = new Set([...invalidRows.map(({ line }) => line), ...withoutDocument])
  return {
    text: shown.map(({ reading }) => writeRow(reading, options)).join('\n'),
    stats: [plural(valid.length, 'válido', 'válidos'), plural(invalid.length, 'inválido', 'inválidos')],
    issues: describe({ rows, withoutDocument, repeated, ignored }, options),
    summary: {
      items: rows.length,
      noun: ['documento', 'documentos'],
      duplicates: options.dedupe ? repeated.length : null,
      invalid: invalidRows.length + withoutDocument.length,
      invalidLines: [...badLines].toSorted((a, b) => a - b),
    },
    invalidLines: shown.flatMap(({ reading }, i) => (reading.ok ? [] : [i + 1])),
  }
}

/** Colunas separadas por Tab, para colar de volta no Excel. */
function writeRow(reading: DocumentReading, { show, punctuation }: DocumentOptions): string {
  if (!reading.ok) return `${reading.code}\tInválido\t${reading.reason}`
  const code = punctuation ? formatDocument(reading.kind, reading.code) : reading.code
  return show === 'valid' ? code : `${code}\tVálido\t${LABELS[reading.kind]}`
}

interface Findings {
  rows: Row[]
  withoutDocument: number[]
  repeated: number[]
  ignored: number
}

function describe({ rows, withoutDocument, repeated, ignored }: Findings, { dedupe }: DocumentOptions): Issue[] {
  const issues: Issue[] = []
  const reasons = new Map<string, number[]>()
  for (const { line, reading } of rows) {
    if (!reading.ok) reasons.set(reading.reason, [...(reasons.get(reading.reason) ?? []), line])
  }
  for (const [reason, lines] of reasons) {
    issues.push({ level: 'error', message: `${plural(lines.length, 'inválido', 'inválidos')}: ${reason}`, lines })
  }
  if (withoutDocument.length) {
    issues.push({ level: 'error', message: 'Não achei CPF nem CNPJ', lines: withoutDocument })
  }
  const padded = rows.filter(({ reading }) => reading.ok && reading.wasPadded).map(({ line }) => line)
  if (padded.length) {
    issues.push({ level: 'warning', message: 'Completei os zeros à esquerda que faltavam', lines: padded })
  }
  if (repeated.length) {
    issues.push({ level: 'info', message: dedupe ? 'Deixei fora os repetidos' : 'Documentos repetidos', lines: repeated })
  }
  if (ignored) {
    const count = plural(ignored, 'número que não parece', 'números que não parecem')
    issues.push({ level: 'info', message: `Ignorei ${count} CPF nem CNPJ.` })
  }
  if (rows.length && !reasons.size && !withoutDocument.length) {
    issues.push({
      level: 'success',
      message: 'Todos os números são válidos. A situação na Receita não é conferida aqui.',
    })
  }
  return issues
}
