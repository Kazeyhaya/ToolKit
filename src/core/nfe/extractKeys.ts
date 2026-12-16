import { plural, sample } from '../text'
import type { InputSummary, Issue } from '../types'
import { analyzeKey, cleanKey, explainLength, hasKeyFormat, hasValidDigit, KEY_LENGTH, type KeyAnalysis } from './accessKey'

/** Números menores que isto são datas, CNPJs e protocolos em volta da chave, não chaves cortadas. */
const MIN_PARTIAL = 20

/** CNPJ com letras: só reconhecido quando as 44 posições seguem o formato oficial. */
const WITH_LETTERS =
  /(?<![0-9A-Z])(?:\d[^0-9A-Z]{0,3}){6}(?:[0-9A-Z][^0-9A-Z]{0,3}){12}(?:\d[^0-9A-Z]{0,3}){25}\d(?![0-9A-Z])/gi

/** Trecho que só tem números e separadores. */
const NUMBER_RUN = /\d(?:[^\p{L}]*\d)?/gu

export interface FoundKey extends KeyAnalysis {
  /** Linha do texto colado em que a chave começa. */
  line: number
}

export interface KeyExtraction {
  /** Na ordem em que aparecem. Inclui as que têm tamanho errado. */
  keys: FoundKey[]
  /** Números curtos demais para serem uma chave. */
  ignored: string[]
}

interface Piece {
  digits: string
  offset: number
}

/**
 * Acha as chaves em um texto qualquer. Só junta o que está separado por espaço,
 * pontuação ou quebra de linha: nenhum dígito é criado, trocado ou descartado em silêncio.
 */
export function extractKeys(text: string): KeyExtraction {
  const pieces: Piece[] = []

  // As chaves com letras saem primeiro. Um texto do mesmo tamanho fica no lugar, para as posições não mudarem.
  const source = text.replace(WITH_LETTERS, (match, offset: number) => {
    const digits = cleanKey(match)
    if (!/[A-Z]/.test(digits) || !hasKeyFormat(digits)) return match
    pieces.push({ digits, offset })
    return 'x'.repeat(match.length)
  })

  for (const run of source.matchAll(NUMBER_RUN)) pieces.push(...readRun(run[0], run.index))
  pieces.sort((a, b) => a.offset - b.offset)

  const keys: FoundKey[] = []
  const ignored: string[] = []
  const today = new Date()
  let line = 1
  let position = 0
  for (const { digits, offset } of pieces) {
    if (digits.length < MIN_PARTIAL) {
      ignored.push(digits)
      continue
    }
    for (; position < offset; position++) if (text[position] === '\n') line++
    keys.push({ ...analyzeKey(digits, today), line })
  }
  return { keys, ignored }
}

/** Separa as chaves de um trecho numérico: pode haver várias, ou uma só quebrada em linhas. */
function readRun(run: string, start: number): Piece[] {
  const pieces = [...run.matchAll(/[^\n\r,;|\t]+/g)].flatMap(({ 0: text, index }) => {
    const digits = onlyDigits(text)
    if (digits.length <= KEY_LENGTH || digits.length % KEY_LENGTH === 0) return [{ digits, offset: start + index }]
    // Há outro número na mesma linha: a chave é procurada entre os espaços.
    const words = [...text.matchAll(/\S+/g)].map((word) => ({
      digits: onlyDigits(word[0]),
      offset: start + index + word.index,
    }))
    return joinKeys(words)
  })
  return joinKeys(pieces)
}

const onlyDigits = (text: string) => text.replace(/\D/g, '')

/** Junta pedaços seguidos que somam 44 dígitos. O que não fecha uma chave fica como veio. */
function joinKeys(all: Piece[]): Piece[] {
  const pieces = all.filter(({ digits }) => digits)
  const result: Piece[] = []
  for (let index = 0; index < pieces.length; ) {
    const { digits, offset } = pieces[index]
    const isSequence = digits.length > KEY_LENGTH && digits.length % KEY_LENGTH === 0
    if (isSequence) {
      for (let i = 0; i < digits.length; i += KEY_LENGTH) result.push({ digits: digits.slice(i, i + KEY_LENGTH), offset })
      index++
      continue
    }
    const end = findEnd(pieces, index)
    result.push({ digits: join(pieces, index, end), offset })
    index = end
  }
  return result
}

const join = (pieces: Piece[], start: number, end: number) =>
  pieces
    .slice(start, end)
    .map(({ digits }) => digits)
    .join('')

/** Até onde vai a chave que começa neste pedaço. Sem chave, só o próprio pedaço. */
function findEnd(pieces: Piece[], start: number): number {
  // Um número solto antes da chave também pode somar 44 com parte dela: prefere a que confere.
  let skipped = 0
  for (let next = start; next < pieces.length && skipped < KEY_LENGTH; skipped += pieces[next++].digits.length) {
    const end = endOfKey(pieces, next)
    if (end && hasValidDigit(join(pieces, next, end))) return next === start ? end : start + 1
  }
  return endOfKey(pieces, start) ?? start + 1
}

function endOfKey(pieces: Piece[], start: number): number | null {
  let length = 0
  for (let index = start; index < pieces.length && length < KEY_LENGTH; index++) {
    length += pieces[index].digits.length
    if (length === KEY_LENGTH) return index + 1
  }
  return null
}

/* ---------- Lista normalizada ---------- */

export interface KeyListOptions {
  dedupe: boolean
  onlyValid: boolean
}

export interface KeyList {
  /** Uma chave de 44 posições por linha. */
  text: string
  /** Linhas do resultado com uma chave que não é válida. */
  invalidLines: number[]
  issues: Issue[]
  summary?: InputSummary
  stats: string[]
}

/** Monta a lista e explica cada problema encontrado. */
export function formatKeys(pasted: string, { dedupe, onlyValid }: KeyListOptions): KeyList {
  if (!pasted.trim()) return { text: '', invalidLines: [], issues: [], stats: [] }
  const { keys, ignored } = extractKeys(pasted)

  const seen = new Set<string>()
  const repeated = new Set<FoundKey>()
  for (const item of keys) {
    if (seen.has(item.key)) repeated.add(item)
    seen.add(item.key)
  }
  const invalid = keys.filter(({ status }) => status !== 'valid')
  const output = keys.filter((item) => {
    if (dedupe && repeated.has(item)) return false
    return onlyValid ? item.status === 'valid' : item.status !== 'format'
  })

  const issues: Issue[] = []
  const valid = keys.length - invalid.length
  if (valid) issues.push({ level: 'success', message: `${plural(valid, 'chave válida', 'chaves válidas')}.` })
  for (const [message, lines] of groupByReason(invalid)) issues.push({ level: 'error', message, lines })
  if (repeated.size) {
    issues.push({
      level: 'info',
      message: `${plural(repeated.size, 'chave repetida', 'chaves repetidas')}${dedupe ? ', fora do resultado' : ''}.`,
      lines: linesOf([...repeated]),
    })
  }
  if (!keys.length) issues.push({ level: 'error', message: 'Não encontrei nenhuma chave de acesso no texto colado.' })
  if (ignored.length) {
    issues.push({ level: 'info', message: `Números curtos demais para ser uma chave, ignorados: ${sample(ignored)}.` })
  }

  return {
    text: output.map(({ key }) => key).join('\n'),
    invalidLines: output.flatMap(({ status }, index) => (status === 'valid' ? [] : [index + 1])),
    issues,
    summary: {
      items: keys.length,
      noun: ['chave', 'chaves'],
      duplicates: dedupe ? repeated.size : null,
      invalid: invalid.length,
      invalidNoun: ['inválida', 'inválidas'],
      invalidLines: linesOf(invalid),
    },
    stats: output.length ? [plural(output.length, 'chave', 'chaves')] : [],
  }
}

const linesOf = (keys: FoundKey[]) => [...new Set(keys.map(({ line }) => line))]

function groupByReason(keys: FoundKey[]): [message: string, lines: number[]][] {
  const groups = new Map<string, FoundKey[]>()
  for (const item of keys) {
    const message =
      item.key.length === KEY_LENGTH
        ? item.reason
        : `Formato incorreto: a chave ${explainLength(item.key.length)}. Ela ficou fora do resultado.`
    groups.set(message, [...(groups.get(message) ?? []), item])
  }
  return [...groups].map(([message, items]) => [message, linesOf(items)])
}
