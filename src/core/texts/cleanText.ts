import { cleanInvisible, plural, splitLines } from '../text'
import type { InputSummary, Issue } from '../types'

/** Arruma textos e listas antes de levar para o banco ou para a planilha. */

export type LetterCase = 'keep' | 'upper' | 'lower' | 'title'
export type LineBreaks = 'keep' | 'space' | 'comma' | 'none'

export interface CleanOptions {
  letterCase: LetterCase
  lineBreaks: LineBreaks
  /** Tamanho do campo no banco. 0 = não conferir. */
  maxLength: number
  trim: boolean
  accents: boolean
  onlyNumbers: boolean
  dedupe: boolean
  sort: boolean
}

export const DEFAULT_CLEAN_OPTIONS: CleanOptions = {
  letterCase: 'keep',
  lineBreaks: 'keep',
  maxLength: 0,
  trim: true,
  accents: false,
  onlyNumbers: false,
  dedupe: false,
  sort: false,
}

export interface CleanResult {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
  /** Linhas do resultado que passam do tamanho. */
  longLines: number[]
}

/** Ficam em minúsculas no meio de um nome. */
const SMALL_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

const toTitle = (line: string) =>
  line
    .toLocaleLowerCase('pt-BR')
    .replace(/[\p{L}\p{M}\d]+/gu, (word: string, index: number) =>
      index > 0 && SMALL_WORDS.has(word) ? word : word[0].toLocaleUpperCase('pt-BR') + word.slice(1),
    )

const CASES: Record<LetterCase, (line: string) => string> = {
  keep: (line) => line,
  upper: (line) => line.toLocaleUpperCase('pt-BR'),
  lower: (line) => line.toLocaleLowerCase('pt-BR'),
  title: toTitle,
}

const SEPARATORS: Record<LineBreaks, string> = { keep: '\n', space: ' ', comma: ', ', none: '' }

const removeAccents = (line: string) => line.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC')

/** "ã" conta como um caractere, mesmo quando vem escrito com dois códigos. */
const lengthOf = (text: string) => [...text.normalize('NFC')].length

export function cleanText(input: string, options: CleanOptions): CleanResult {
  if (!input) return { text: '', stats: [], issues: [], summary: undefined, longLines: [] }

  const invisible = cleanInvisible(input)
  let lines = splitLines(options.trim ? invisible.text : input)
  if (options.trim) lines = lines.map((line) => line.replace(/ {2,}/g, ' ').replace(/ *\t */g, '\t').trim())
  if (options.accents) lines = lines.map(removeAccents)
  if (options.onlyNumbers) lines = lines.map((line) => line.replace(/\D/g, ''))
  if (options.trim) lines = lines.filter(Boolean)
  lines = lines.map(CASES[options.letterCase])

  const before = lines.length
  if (options.dedupe) lines = [...new Set(lines)]
  const removed = before - lines.length
  if (options.sort) lines = lines.toSorted((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))

  const text = lines.join(SEPARATORS[options.lineBreaks])
  const sizes = splitLines(text).map(lengthOf)
  const longLines = options.maxLength ? sizes.flatMap((size, i) => (size > options.maxLength ? [i + 1] : [])) : []

  const issues: Issue[] = []
  const limit = plural(options.maxLength, 'caractere', 'caracteres')
  if (longLines.length) {
    const count = plural(longLines.length, 'linha passa', 'linhas passam')
    issues.push({ level: 'warning', message: `${count} de ${limit} no resultado, em destaque.` })
  } else if (options.maxLength) {
    issues.push({ level: 'success', message: `Todas as linhas cabem em ${limit}.` })
  }
  if (options.trim && invisible.lines.length) {
    issues.push({ level: 'info', message: 'Tirei espaços invisíveis', lines: invisible.lines })
  }
  if (removed) issues.push({ level: 'info', message: `Tirei ${plural(removed, 'linha repetida', 'linhas repetidas')}.` })

  return {
    text,
    stats: [
      plural(
        sizes.reduce((total, size) => total + size, 0),
        'caractere',
        'caracteres',
      ),
      plural(text.match(/[\p{L}\p{M}\d]+/gu)?.length ?? 0, 'palavra', 'palavras'),
      plural(text ? sizes.length : 0, 'linha', 'linhas'),
      `maior linha: ${sizes.reduce((max, size) => Math.max(max, size), 0).toLocaleString('pt-BR')}`,
    ],
    issues,
    summary: {
      items: splitLines(input).length,
      noun: ['linha', 'linhas'],
      duplicates: options.dedupe ? removed : null,
      invalid: null,
      invalidLines: [],
    },
    longLines,
  }
}
