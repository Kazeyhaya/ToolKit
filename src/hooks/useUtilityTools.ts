import { addToDate, parseDate, toIso, today, type DateUnit } from '../core/dates/dates'
import { DEFAULT_DOCUMENT_OPTIONS, type DocumentOptions } from '../core/documents/checkDocuments'
import { DEFAULT_TEST_DATA_OPTIONS, type TestDataOptions } from '../core/documents/testData'
import { DEFAULT_CLEAN_OPTIONS, type CleanOptions } from '../core/texts/cleanText'
import type { Conversion } from '../core/texts/convertText'
import { useToolState } from './useToolState'

export interface DocumentsState extends DocumentOptions {
  text: string
}

export type TextTab = 'clean' | 'convert'

export interface TextState {
  tab: TextTab
  text: string
  clean: CleanOptions
  code: string
  conversion: Conversion
}

export interface DatesState {
  from: string
  to: string
  start: string
  operation: 'add' | 'subtract'
  amount: number
  unit: DateUnit
}

/** Cada semente gera uma lista diferente de dados de teste. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 32)

const INITIAL_DOCUMENTS: DocumentsState = { ...DEFAULT_DOCUMENT_OPTIONS, text: '' }
const createTestData = (): TestDataOptions => ({ ...DEFAULT_TEST_DATA_OPTIONS, seed: newSeed() })
const INITIAL_TEXT: TextState = {
  tab: 'clean',
  text: '',
  clean: DEFAULT_CLEAN_OPTIONS,
  code: '',
  conversion: 'base64-decode',
}
const createDates = (): DatesState => ({
  from: today(),
  to: toIso(addToDate(parseDate(today())!, 30, 'days')),
  start: today(),
  operation: 'add',
  amount: 30,
  unit: 'days',
})

/** Estado de "Validar documentos", "Dados de teste", "Textos e códigos" e "Calcular datas". */
export function useUtilityTools() {
  const [documents, updateDocuments] = useToolState(INITIAL_DOCUMENTS)
  const [testData, updateTestData] = useToolState(createTestData)
  const [text, updateText] = useToolState(INITIAL_TEXT)
  const [dates, updateDates] = useToolState(createDates)
  return {
    documents: { state: documents, onChange: updateDocuments },
    testData: { state: testData, onChange: updateTestData },
    text: { state: text, onChange: updateText },
    dates: { state: dates, onChange: updateDates },
  }
}
