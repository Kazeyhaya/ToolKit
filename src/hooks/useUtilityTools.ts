import { DEFAULT_COLUMNS_OPTIONS, type ColumnsOptions } from '../core/columns/compareColumns'
import { DEFAULT_CSV_OPTIONS, type CsvOptions } from '../core/csv/processCsv'
import { addToDate, parseDate, toIso, today, type DateUnit } from '../core/dates/dates'
import { DEFAULT_DOCUMENT_OPTIONS, type DocumentOptions } from '../core/documents/checkDocuments'
import { parseInsertTargets } from '../core/documents/insertTargets'
import { DEFAULT_TEST_DATA_OPTIONS, type TestDataOptions } from '../core/documents/testData'
import { DEFAULT_SQL_DIFF_OPTIONS, type SqlDiffOptions } from '../core/diff/compareSql'
import { DEFAULT_JSON_OPTIONS, type JsonOptions } from '../core/json/processJson'
import { createSelect } from '../core/select/options'
import { DEFAULT_TAX_INPUT } from '../core/taxes/calculate'
import type { RecalcState } from '../components/taxes/TaxTool'
import { DEFAULT_TEMPLATE_OPTIONS } from '../core/templates/templates'
import { DEFAULT_CLEAN_OPTIONS, type CleanOptions } from '../core/texts/cleanText'
import type { Conversion } from '../core/texts/convertText'
import { useStored } from './useStored'
import { useToolState } from './useToolState'

export interface SqlDiffState extends SqlDiffOptions {
  a: string
  b: string
}

export interface NcmState {
  tab: 'search' | 'list'
  query: string
  text: string
  onlyInvalid: boolean
}

export interface DocumentsState extends DocumentOptions {
  text: string
}

export interface JsonState extends JsonOptions {
  text: string
}

export interface CsvState extends CsvOptions {
  text: string
  /** Arquivo aberto: dá nome ao que é baixado. */
  fileName: string
}

export type CompareTab = 'lists' | 'columns'

/** Aba aberta em "Comparar listas" e dados da conferência de colunas. */
export interface ColumnsState extends ColumnsOptions {
  tab: CompareTab
  text: string
}

export type TextTab = 'clean' | 'convert'

export interface TextState {
  tab: TextTab
  text: string
  clean: CleanOptions
  code: string
  conversion: Conversion
  hash: string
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

const INITIAL_SQL_DIFF: SqlDiffState = { ...DEFAULT_SQL_DIFF_OPTIONS, a: '', b: '' }
const INITIAL_NCM: NcmState = { tab: 'search', query: '', text: '', onlyInvalid: false }
const INITIAL_DOCUMENTS: DocumentsState = { ...DEFAULT_DOCUMENT_OPTIONS, text: '' }
const createTestData = (): TestDataOptions => ({ ...DEFAULT_TEST_DATA_OPTIONS, seed: newSeed() })
const INITIAL_JSON: JsonState = { ...DEFAULT_JSON_OPTIONS, text: '' }
/** Abre já na planilha: o uso mais comum é levar ao Excel o CSV que o DBeaver exporta. */
const INITIAL_CSV: CsvState = { ...DEFAULT_CSV_OPTIONS, output: 'excel', text: '', fileName: '' }
const INITIAL_COLUMNS: ColumnsState = { ...DEFAULT_COLUMNS_OPTIONS, tab: 'lists', text: '' }
const INITIAL_TEXT: TextState = {
  tab: 'clean',
  text: '',
  clean: DEFAULT_CLEAN_OPTIONS,
  code: '',
  conversion: 'base64-decode',
  hash: '',
}
const createDates = (): DatesState => ({
  from: today(),
  to: toIso(addToDate(parseDate(today())!, 30, 'days')),
  start: today(),
  operation: 'add',
  amount: 30,
  unit: 'days',
})

/** Estado de "Gerar SQL", "Comparar listas" (colunas), "Validar documentos", "Dados de teste", "Formatar JSON", "Formatar CSV", "Textos e códigos" e "Calcular datas". */
export function useUtilityTools() {
  const [select, updateSelect] = useToolState(createSelect)
  const [sqlDiff, updateSqlDiff] = useToolState(INITIAL_SQL_DIFF)
  const [templates, updateTemplates] = useToolState(DEFAULT_TEMPLATE_OPTIONS)
  const [ncm, updateNcm] = useToolState(INITIAL_NCM)
  const [taxes, updateTaxes] = useToolState(DEFAULT_TAX_INPUT)
  const [recalc, updateRecalc] = useToolState<RecalcState>({ tab: 'item', edits: {}, invoice: 0 })
  const [documents, updateDocuments] = useToolState(INITIAL_DOCUMENTS)
  const [testData, updateTestData] = useToolState(createTestData)
  // A tabela e as colunas são sempre as mesmas para quem usa: ficam salvas no navegador.
  const [targets, setTargets] = useStored('sqlformater:test-data:v1', parseInsertTargets)
  const [json, updateJson] = useToolState(INITIAL_JSON)
  const [csv, updateCsv] = useToolState(INITIAL_CSV)
  const [columns, updateColumns] = useToolState(INITIAL_COLUMNS)
  const [text, updateText] = useToolState(INITIAL_TEXT)
  const [dates, updateDates] = useToolState(createDates)
  return {
    select: { state: select, onChange: updateSelect },
    sqlDiff: { state: sqlDiff, onChange: updateSqlDiff },
    templates: { state: templates, onChange: updateTemplates },
    ncm: { state: ncm, onChange: updateNcm },
    taxes: { state: taxes, onChange: updateTaxes, recalc, onRecalcChange: updateRecalc },
    documents: { state: documents, onChange: updateDocuments },
    testData: {
      state: { ...testData, targets },
      onChange: (changes: Partial<TestDataOptions>) => {
        if (changes.targets) setTargets(changes.targets)
        updateTestData(changes)
      },
    },
    json: { state: json, onChange: updateJson },
    csv: { state: csv, onChange: updateCsv },
    columns: { state: columns, onChange: updateColumns },
    text: { state: text, onChange: updateText },
    dates: { state: dates, onChange: updateDates },
  }
}
