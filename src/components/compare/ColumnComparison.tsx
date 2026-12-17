import { useDeferredValue, useMemo, useRef, useState } from 'react'
import appStyles from '../../App.module.css'
import { compareColumns, type ColumnsOutput } from '../../core/columns/compareColumns'
import { columnNumber } from '../../core/excel/references'
import type { InputGuide } from '../../core/modes'
import type { ExcelSettings } from '../../core/settings'
import { readTabs } from '../../core/grid'
import { tabsToCsv } from '../../core/table'
import type { ColumnsState } from '../../hooks/useUtilityTools'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { TextField } from '../ui/TextField'

const GUIDE: InputGuide = {
  title: 'Tabela da planilha',
  description: 'Copie do Excel com o cabeçalho. Pode ter outras colunas no meio. Um .csv também serve.',
  example:
    'NCM\tDescrição\tcClassTrib\n02013000\tPicanha bovina\t200032\n02013000\tAlcatra bovina\t200032\n30049099\tDipirona 500mg\t200032\n02013000\tMaminha bovina\t000001\n30049099\tSoro fisiológico\t200032\n96081000\tCaneta azul\t000001',
}

const OUTPUT_OPTIONS: SelectOption<ColumnsOutput>[] = [
  { value: 'groups', label: 'Só as divergências' },
  { value: 'rows', label: 'Situação de cada linha' },
  { value: 'formula', label: 'Fórmula do Excel' },
]
const OUTPUTS: Record<ColumnsOutput, { title: string; description: string; fileName: string; noun: string }> = {
  groups: {
    title: 'Divergências',
    description: 'Cada valor achado, do mais comum para o menos, e as linhas da planilha.',
    fileName: 'divergencias.csv',
    noun: 'tabela',
  },
  rows: {
    title: 'Situação das linhas',
    description: 'As linhas apontadas são as que têm outro valor.',
    fileName: 'situacao.csv',
    noun: 'tabela',
  },
  formula: {
    title: 'Fórmula do Excel',
    description: 'Faz a mesma conferência na planilha. Só usa funções que o Excel 2019 tem.',
    fileName: 'formula.txt',
    noun: 'fórmula',
  },
}
const LANGUAGE_OPTIONS: SelectOption<ExcelSettings['language']>[] = [
  { value: 'en', label: 'Inglês (TEXT, VALUE)' },
  { value: 'pt', label: 'Português (TEXTO, VALOR)' },
]
const SEPARATOR_OPTIONS: SelectOption<ExcelSettings['separator']>[] = [
  { value: 'semicolon', label: 'Ponto e vírgula' },
  { value: 'comma', label: 'Vírgula' },
]

interface ColumnComparisonProps extends EditorToolProps {
  state: ColumnsState
  onChange: (changes: Partial<ColumnsState>) => void
  excel: ExcelSettings
  onExcelChange: (changes: Partial<ExcelSettings>) => void
}

/** Confere se uma coluna se repete sempre com outra, como o NCM com o cClassTrib. */
export function ColumnComparison({
  state,
  onChange,
  excel,
  onExcelChange,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: ColumnComparisonProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const [wrapsFormula, setWrapsFormula] = useState(true)
  const deferred = useDeferredValue(state)
  const result = useMemo(() => compareColumns(deferred.text, deferred, excel), [deferred, excel])
  const { title, description, fileName, noun } = OUTPUTS[state.output]
  const isFormula = state.output === 'formula'
  const grid = useMemo(
    () => (deferred.output === 'formula' ? undefined : readTabs(result.text, true)),
    [deferred, result],
  )

  const columnOptions = result.columns.map((label, index) => ({ value: String(index), label }))
  const waiting = [{ value: '', label: 'Cole a tabela' }]
  const columnField = (label: string, field: 'base' | 'checked') => (
    <SelectField
      label={label}
      options={columnOptions.length ? columnOptions : waiting}
      value={columnOptions.length ? String(result[field]) : ''}
      // A outra coluna deixa de ser automática, para não mudar sozinha.
      onChange={(index) => index && onChange({ base: result.base, checked: result.checked, [field]: Number(index) })}
    />
  )

  return (
    <>
      <OptionsBar
        action={
          <Button
            variant="outline"
            disabled={!columnOptions.length}
            onClick={() => onChange({ base: result.checked, checked: result.base })}
          >
            Inverter colunas
          </Button>
        }
        checks={
          <>
            <CheckField
              label="A primeira linha é o cabeçalho"
              checked={state.hasHeader}
              onChange={(hasHeader) => onChange({ hasHeader })}
            />
            <CheckField
              label="Ignorar zeros à esquerda e pontos do NCM"
              checked={state.loose}
              onChange={(loose) => onChange({ loose })}
            />
          </>
        }
      >
        {columnField('Coluna base', 'base')}
        {columnField('Coluna a conferir', 'checked')}
        <SelectField
          label="O que gerar"
          options={OUTPUT_OPTIONS}
          value={state.output}
          onChange={(output) => onChange({ output })}
        />
        <NumberField
          label="Começa na linha"
          min={1}
          max={1048576}
          value={state.firstRow}
          onChange={(firstRow) => onChange({ firstRow })}
        />
        {isFormula && (
          <>
            <TextField
              label="Começa na coluna"
              value={state.firstColumn}
              invalid={!columnNumber(state.firstColumn)}
              onChange={(firstColumn) => onChange({ firstColumn: firstColumn.toUpperCase() })}
            />
            <SelectField
              label="Idioma das funções"
              options={LANGUAGE_OPTIONS}
              value={excel.language}
              onChange={(language) => onExcelChange({ language })}
            />
            <SelectField
              label="Separador"
              options={SEPARATOR_OPTIONS}
              value={excel.separator}
              onChange={(separator) => onExcelChange({ separator })}
            />
          </>
        )}
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={GUIDE}
          value={state.text}
          onChange={(text) => onChange({ text })}
          summary={result.summary}
          issues={result.issues}
          tab="insert"
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title={title}
          description={description}
          editorLabel={title}
          text={result.text}
          grid={grid}
          language={isFormula ? 'formula' : 'data'}
          empty={
            result.divergent === 0
              ? { icon: 'fileCheck', title: 'Nenhuma divergência', text: 'A coluna conferida se repete sempre igual.' }
              : result.issues.length
                ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o motivo em Conferência, abaixo.' }
                : { icon: 'compare', title: 'O resultado aparece aqui' }
          }
          fileName={fileName}
          getFileText={isFormula ? undefined : () => tabsToCsv(result.text)}
          noun={noun}
          stats={result.stats}
          blocked={isFormula && !columnNumber(state.firstColumn) ? 'Corrija a coluna inicial para copiar.' : undefined}
          view={isFormula ? { ...outputView, wrap: wrapsFormula } : outputView}
          onViewChange={({ wrap, ...others }) => {
            if (wrap !== undefined && isFormula) setWrapsFormula(wrap)
            else onOutputViewChange(wrap === undefined ? others : { ...others, wrap })
          }}
        />
      </div>
      <ResultSummary
        {...summary}
        sources={[{ issues: result.issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]}
      />
    </>
  )
}
