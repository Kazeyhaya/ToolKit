import { functionName, type ExcelFunction } from '../excel/functions'
import type { ExcelSettings } from '../settings'
import type { Issue } from '../types'
import type { DataRow } from './compareColumns'
import { isDottedNcm } from './normalize'

/**
 * Fórmula que faz a conferência na própria planilha.
 * Sem LET e FILTER, que o Excel 2019 não tem. INDEX e REPT dispensam o Ctrl+Shift+Enter.
 */

interface FormulaTarget {
  /** Letras das colunas. */
  base: string
  checked: string
  /** Primeira e última linha de dados na planilha. */
  first: number
  last: number
  rows: DataRow[]
  loose: boolean
}

/** Com mais dígitos que isso, o Excel arredonda o número. */
const MAX_DIGITS = 15

export function writeDivergenceFormula(target: FormulaTarget, excel: ExcelSettings): { text: string; issues: Issue[] } {
  const { base, checked, first, last, rows, loose } = target
  const separator = excel.separator === 'semicolon' ? ';' : ','
  const call = (name: ExcelFunction, ...args: string[]) =>
    `${functionName(name, excel.language)}(${args.join(separator)})`
  const isPortuguese = excel.language === 'pt'
  const issues: Issue[] = []

  /** Deixa a célula, ou cada célula da coluna, pronta para comparar. */
  const prepare = (cells: string[]) => {
    const hasDots = loose && cells.some(isDottedNcm) && cells.every((cell) => isDottedNcm(cell) || !cell.includes('.'))
    const codes = hasDots ? cells.map((cell) => cell.replaceAll('.', '')) : cells
    // Completar com zeros só é seguro em códigos: um decimal seria arredondado.
    const isCode = (code: string) => !code || new RegExp(`^\\d{1,${MAX_DIGITS}}$`).test(code) || /[A-DF-Z]/i.test(code)
    const canPad = loose && codes.every(isCode)
    if (loose && !canPad) {
      issues.push({
        level: 'warning',
        message: 'A coluna tem decimais ou números longos. Nela, a fórmula compara o texto como está: 389 e 00389 contam como diferentes.',
      })
    }
    return (source: string) => {
      let result = call('SUBSTITUTE', call('SUBSTITUTE', source, call('CHAR', '160'), '""'), `"'"`, '""')
      if (hasDots) result = call('SUBSTITUTE', result, '"."', '""')
      result = call('TRIM', result)
      return canPad ? call('TEXT', result, `"${'0'.repeat(MAX_DIGITS)}"`) : result
    }
  }
  const prepareBase = prepare(rows.map((row) => row.base))
  const prepareChecked = prepare(rows.map((row) => row.checked))

  const rangeOf = (column: string) => `$${column}$${first}:$${column}$${last}`
  const [thisBase, thisChecked] = [prepareBase(`$${base}${first}`), prepareChecked(`$${checked}${first}`)]
  const allChecked = prepareChecked(rangeOf(checked))
  const isDifferent = `(${prepareBase(rangeOf(base))}=${thisBase})*(${allChecked}<>"")*(${allChecked}<>${thisChecked})`
  const numbers = call('INDEX', call('REPT', call('ROW', rangeOf(base)), isDifferent), '0', '0')
  const list = call('TEXTJOIN', '", "', isPortuguese ? 'VERDADEIRO' : 'TRUE', numbers)
  const result = call('IF', `${call('SUMPRODUCT', isDifferent)}>0`, `"DIVERGENTE - LINHAS: "&${list}`, '"OK"')
  const isIncomplete = call('OR', `${thisBase}=""`, `${thisChecked}=""`)
  return { text: `=${call('IF', isIncomplete, '""', result)}`, issues }
}
