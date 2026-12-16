import type { InSettings, ListSeparator } from '../settings'
import {
  cleanInvisible,
  extractScientific,
  looksLikeHeader,
  splitLines,
  stripMatchingQuotes,
  stripQuotes,
} from '../text'
import type { Token } from '../types'

/**
 * A quebra de linha sempre separa; isto define o que mais separa dentro da linha.
 * O espaço invisível (U+00A0) fica de fora: no meio de um código ele é sujeira, e
 * separar ali criaria dois códigos errados.
 */
const SEPARATORS: Record<ListSeparator, RegExp | null> = {
  auto: /[ \t\f\v,;]+/,
  line: null,
  comma: /,/,
  semicolon: /;/,
  tab: /\t/,
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_.]*$/

export type InvalidReason = 'notNumeric' | 'innerSpace' | 'scientific' | 'tooLong'

export interface InvalidToken extends Token {
  reason: InvalidReason
}

export interface ParsedCodes {
  header: string
  codes: Token[]
  invalid: InvalidToken[]
  /** Linhas vazias entre os códigos. A última, que o Excel sempre cola, não conta. */
  emptyLines: number[]
  /** Linhas com espaço invisível, já limpas. */
  invisibleLines: number[]
}

export type ParseOptions = Pick<InSettings, 'codeType' | 'separator' | 'header'>

/** Lê a lista colada e separa cabeçalho, códigos válidos e itens inválidos. */
export function parseCodes(input: string, options: ParseOptions): ParsedCodes {
  const separator = SEPARATORS[options.separator]
  const isText = options.codeType === 'text'
  const unquote = isText ? stripMatchingQuotes : stripQuotes
  const tokens: Token[] = []
  const invalid: InvalidToken[] = []
  const emptyLines: number[] = []

  splitLines(input.trimEnd()).forEach((text, index) => {
    const line = index + 1
    if (!text.trim()) {
      emptyLines.push(line)
      return
    }
    const { rest, found } = extractScientific(text)
    for (const value of found) invalid.push({ value, line, reason: 'scientific' })
    for (const part of separator ? rest.split(separator) : [rest]) {
      const value = unquote(cleanInvisible(part).text.trim()).trim()
      if (value) tokens.push({ value, line })
    }
  })

  const header = hasHeader(tokens, options) ? tokens[0].value : ''
  const items = header ? tokens.slice(1) : tokens
  const codes: Token[] = []
  for (const token of items) {
    if (isText || /^\d+$/.test(token.value)) codes.push(token)
    else invalid.push({ ...token, reason: /^\d+( +\d+)+$/.test(token.value) ? 'innerSpace' : 'notNumeric' })
  }
  return { header, codes, invalid, emptyLines, invisibleLines: cleanInvisible(input).lines }
}

function hasHeader(tokens: Token[], { header, codeType }: ParseOptions): boolean {
  if (!tokens.length || header === 'no') return false
  if (header === 'yes') return true
  const first = tokens[0].value
  if (!IDENTIFIER.test(first)) return false
  if (codeType === 'numeric') return true
  // Com códigos alfanuméricos, o primeiro item também pode ser um código.
  return looksLikeHeader(first, tokens.slice(1).map((token) => token.value))
}
