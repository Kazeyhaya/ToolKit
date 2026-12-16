import type { CodeSettings, SortOrder } from '../settings'
import { checkCodeSize, formatCode, isTooLong } from '../sql'
import { plural, sample } from '../text'
import type { InputSummary, Issue } from '../types'
import { parseCodes, type InvalidReason, type InvalidToken, type ParseOptions } from './parseCodes'

export interface CodeList {
  header: string
  /** Códigos já com a regra de zeros aplicada. */
  codes: string[]
  issues: Issue[]
  input: InputSummary
}

/** Lê, valida e padroniza uma lista de códigos. Usado no IN e na comparação. */
export function readCodes(text: string, options: ParseOptions, settings: CodeSettings): CodeList {
  const parsed = parseCodes(text, options)
  const invalid = [...parsed.invalid]
  const valid: string[] = []
  for (const token of parsed.codes) {
    const code = formatCode(token.value, settings)
    if (options.codeType === 'numeric' && isTooLong(code, settings)) {
      invalid.push({ ...token, reason: 'tooLong' })
    } else valid.push(code)
  }
  const codes = settings.dedupe ? [...new Set(valid)] : valid

  const issues = describeInvalid(invalid, settings.size)
  issues.push(...checkCodeSize(codes, settings.size))
  issues.push(...describeInvisible(parsed.invisibleLines))
  if (parsed.emptyLines.length) {
    issues.push({
      level: 'info',
      message: `${plural(parsed.emptyLines.length, 'linha vazia ignorada', 'linhas vazias ignoradas')}.`,
      lines: parsed.emptyLines,
    })
  }

  return {
    header: parsed.header,
    codes,
    issues,
    input: {
      items: codes.length,
      noun: ['código', 'códigos'],
      duplicates: valid.length - codes.length,
      invalid: invalid.length,
      invalidLines: uniqueLines(invalid),
    },
  }
}

export const describeInvisible = (lines: number[]): Issue[] =>
  lines.length
    ? [
        {
          level: 'info',
          message: `Espaço invisível, comum em dados do Excel, limpo em ${plural(lines.length, 'linha', 'linhas')}.`,
          lines,
        },
      ]
    : []

export const uniqueLines = (items: { line: number }[]) =>
  [...new Set(items.map((item) => item.line))].sort((a, b) => a - b)

export function sortCodes(codes: string[], order: SortOrder): string[] {
  if (order === 'original') return codes
  const { compare } = new Intl.Collator('pt-BR', { numeric: true })
  return [...codes].sort(order === 'asc' ? compare : (a, b) => compare(b, a))
}

function describeInvalid(tokens: InvalidToken[], size: number): Issue[] {
  const causes: Record<Exclude<InvalidReason, 'scientific'>, string> = {
    tooLong: `ter mais de ${size} dígitos`,
    notNumeric: 'ter letra ou símbolo',
    innerSpace: 'ter espaço no meio',
  }
  return [...Map.groupBy(tokens, (token) => token.reason)].map(([reason, group]) => {
    const values = sample(group.map((token) => token.value))
    const lines = uniqueLines(group)
    if (reason === 'scientific') {
      return {
        level: 'error',
        message: `O Excel abreviou estes números e os dígitos se perderam: ${values}. Mude o formato da coluna para Número ou Texto e copie de novo.`,
        lines,
      }
    }
    return {
      level: 'warning',
      message: `${plural(group.length, 'item ficou', 'itens ficaram')} fora por ${causes[reason]}: ${values}`,
      lines,
    }
  })
}
