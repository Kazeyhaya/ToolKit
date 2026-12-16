import { DIALECTS } from './dialects'
import { readCodes, sortCodes, type CodeList } from './generators/readCodes'
import type { Settings } from './settings'
import { toLiteral } from './sql'

export interface Comparison {
  a: CodeList
  b: CodeList
  onlyA: string[]
  onlyB: string[]
  both: string[]
}

/** Confronta duas listas com a mesma regra de zeros: 807 e 00807 são o mesmo código. */
export function compareLists(textA: string, textB: string, settings: Settings): Comparison {
  const { codeType, order } = settings.compare
  const codes = { ...settings.codes, dedupe: true }
  const read = (text: string) => readCodes(text, { codeType, separator: 'auto', header: 'auto' }, codes)

  const a = read(textA)
  const b = read(textB)
  const inA = new Set(a.codes)
  const inB = new Set(b.codes)
  return {
    a,
    b,
    onlyA: sortCodes(a.codes.filter((code) => !inB.has(code)), order),
    onlyB: sortCodes(b.codes.filter((code) => !inA.has(code)), order),
    both: sortCodes(a.codes.filter((code) => inB.has(code)), order),
  }
}

/** Texto mostrado e copiado: um código por linha, com ou sem aspas e vírgula. */
export function formatComparison(codes: string[], { compare, database }: Settings): string {
  if (compare.format === 'lines') return codes.join('\n')
  return codes.map((code) => toLiteral(code, true, DIALECTS[database.dialect])).join(',\n')
}
