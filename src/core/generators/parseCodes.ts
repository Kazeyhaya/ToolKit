import type { InSettings, ListSeparator } from '../settings'
import {
  extractScientific,
  looksLikeHeader,
  splitLines,
  stripMatchingQuotes,
  stripQuotes,
} from '../text'
import type { Token } from '../types'

/** A quebra de linha sempre separa; isto define o que mais separa dentro da linha. */
const SEPARATORS: Record<ListSeparator, RegExp | null> = {
  auto: /[\s,;]+/,
  line: null,
  comma: /,/,
  semicolon: /;/,
  tab: /\t/,
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_.]*$/

export interface ParsedCodes {
  header: string
  codes: Token[]
  ignored: Token[]
  /** Números abreviados pelo Excel, impossíveis de recuperar. */
  scientific: Token[]
}

type ParseOptions = Pick<InSettings, 'codeType' | 'separator' | 'header'>

/** Lê a lista colada e separa cabeçalho, códigos válidos e itens ignorados. */
export function parseCodes(input: string, options: ParseOptions): ParsedCodes {
  const separator = SEPARATORS[options.separator]
  const unquote = options.codeType === 'text' ? stripMatchingQuotes : stripQuotes
  const tokens: Token[] = []
  const scientific: Token[] = []

  splitLines(input).forEach((text, index) => {
    const line = index + 1
    const { rest, found } = extractScientific(text)
    for (const value of found) scientific.push({ value, line })
    for (const part of separator ? rest.split(separator) : [rest]) {
      const value = unquote(part.trim()).trim()
      if (value) tokens.push({ value, line })
    }
  })

  const header = hasHeader(tokens, options) ? tokens[0].value : ''
  const items = header ? tokens.slice(1) : tokens
  if (options.codeType === 'text') return { header, codes: items, ignored: [], scientific }

  const isNumeric = (token: Token) => /^\d+$/.test(token.value)
  return {
    header,
    codes: items.filter(isNumeric),
    ignored: items.filter((token) => !isNumeric(token)),
    scientific,
  }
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
