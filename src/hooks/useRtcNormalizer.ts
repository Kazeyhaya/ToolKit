import { useState } from 'react'
import { autoRecognize, FIELD_BY_KEY, FIELDS, suggestScale, type FieldKey, type FieldSource, type Mapping } from '../core/rtc/fields'
import { readWorkbook, type SheetData } from '../core/spreadsheet/readWorkbook'

/**
 * Estado do "Normalizador RTC". Fica só na memória: a planilha do cliente não é
 * salva no navegador nem sai do computador.
 */
export type RtcStatus = 'empty' | 'loading' | 'ready' | 'error'

export interface RtcState {
  fileName: string
  sheets: SheetData[]
  sheetIndex: number
  /** A primeira linha da aba é o cabeçalho. */
  hasHeader: boolean
  mapping: Mapping
  /** Campos percentuais em que o valor vem em fração e precisa de ×100. */
  scale: Partial<Record<FieldKey, boolean>>
  status: RtcStatus
  error: string
}

const emptyMapping = (): Mapping => Object.fromEntries(FIELDS.map((field) => [field.key, { kind: 'none' }])) as Mapping

const INITIAL: RtcState = {
  fileName: '',
  sheets: [],
  sheetIndex: 0,
  hasHeader: true,
  mapping: emptyMapping(),
  scale: {},
  status: 'empty',
  error: '',
}

/** Os cabeçalhos de uma aba; sem cabeçalho, nomes genéricos pelo número da coluna. */
export function sheetHeaders(sheet: SheetData | undefined, hasHeader: boolean): string[] {
  if (!sheet) return []
  if (hasHeader) return sheet.rows[0] ?? []
  const width = sheet.rows.reduce((max, row) => Math.max(max, row.length), 0)
  return Array.from({ length: width }, (_, index) => `Coluna ${index + 1}`)
}

/** As linhas de dados, sem o cabeçalho quando há um. */
export function sheetDataRows(sheet: SheetData | undefined, hasHeader: boolean): string[][] {
  if (!sheet) return []
  return hasHeader ? sheet.rows.slice(1) : sheet.rows
}

/** Reconhece as colunas pelo nome e sugere o ×100 onde a coluna vem em fração. */
function autoMap(sheet: SheetData | undefined, hasHeader: boolean): Pick<RtcState, 'mapping' | 'scale'> {
  const mapping = hasHeader ? autoRecognize(sheetHeaders(sheet, true)) : emptyMapping()
  const rows = sheetDataRows(sheet, hasHeader)
  const scale: Partial<Record<FieldKey, boolean>> = {}
  for (const field of FIELDS) {
    const source = mapping[field.key]
    if (field.percent && source.kind === 'column' && suggestScale(rows.map((row) => row[source.index] ?? ''))) {
      scale[field.key] = true
    }
  }
  return { mapping, scale }
}

export function useRtcNormalizer() {
  const [state, setState] = useState<RtcState>(INITIAL)

  const openFile = async (file: File) => {
    setState((current) => ({ ...current, status: 'loading', fileName: file.name, error: '' }))
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { sheets } = await readWorkbook(bytes)
      const withRows = sheets.filter((sheet) => sheet.rows.some((row) => row.some((cell) => cell.trim())))
      if (withRows.length === 0) throw new Error('A planilha não tem linhas para ler.')
      setState({ ...INITIAL, fileName: file.name, sheets: withRows, status: 'ready', ...autoMap(withRows[0], true) })
    } catch (error) {
      setState({
        ...INITIAL,
        fileName: file.name,
        status: 'error',
        error: error instanceof Error ? error.message : 'Não foi possível ler o arquivo.',
      })
    }
  }

  const chooseSheet = (sheetIndex: number) =>
    setState((current) => ({ ...current, sheetIndex, ...autoMap(current.sheets[sheetIndex], current.hasHeader) }))

  const setHasHeader = (hasHeader: boolean) =>
    setState((current) => ({ ...current, hasHeader, ...autoMap(current.sheets[current.sheetIndex], hasHeader) }))

  const setSource = (key: FieldKey, source: FieldSource) =>
    setState((current) => {
      const mapping = { ...current.mapping, [key]: source }
      const scale = { ...current.scale }
      // Ao ligar uma coluna percentual, sugere o ×100; ao tirar a coluna, esquece a escolha.
      if (FIELD_BY_KEY[key].percent) {
        if (source.kind === 'column') {
          const rows = sheetDataRows(current.sheets[current.sheetIndex], current.hasHeader)
          scale[key] = suggestScale(rows.map((row) => row[source.index] ?? ''))
        } else {
          delete scale[key]
        }
      }
      return { ...current, mapping, scale }
    })

  const setScale = (key: FieldKey, on: boolean) => setState((current) => ({ ...current, scale: { ...current.scale, [key]: on } }))

  const reset = () => setState(INITIAL)

  return { state, openFile, chooseSheet, setHasHeader, setSource, setScale, reset }
}
