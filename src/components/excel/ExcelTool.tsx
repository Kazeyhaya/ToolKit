import { useDeferredValue, useMemo, useRef, useState } from 'react'
import appStyles from '../../App.module.css'
import { sqlToFormula } from '../../core/excel/toFormula'
import { formulaToSql, isFormula } from '../../core/excel/toSql'
import { getInputGuide } from '../../core/modes'
import type { Settings } from '../../core/settings'
import { plural, splitLines } from '../../core/text'
import type { InputSummary, Issue } from '../../core/types'
import type { useExcelTool } from '../../hooks/useExcelTool'
import type { EditorView } from '../../hooks/useLayout'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary, type SummaryState } from '../summary/ResultSummary'
import { CellsCard } from './CellsCard'
import { ValuesCard } from './ValuesCard'

interface ExcelToolProps extends ReturnType<typeof useExcelTool> {
  settings: Settings
  summary: SummaryState
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  outputView: EditorView
  onOutputViewChange: (changes: Partial<EditorView>) => void
}

/** Ferramenta "SQL e Excel": o texto colado decide a direção da conversão. */
export function ExcelTool({
  settings,
  summary,
  input,
  choices,
  cells,
  onChange,
  onChoose,
  onFillCell,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: ExcelToolProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  // Uma fórmula ocupa uma linha só: aqui a quebra começa ligada, sem mudar as outras ferramentas.
  const [wrap, setWrap] = useState({ input: true, output: true })

  const pasted = useDeferredValue(input)
  const isEmpty = !pasted.trim()
  const fromFormula = isFormula(pasted)

  const formula = useMemo(
    () => (isEmpty || fromFormula ? null : sqlToFormula(pasted, settings.excel, choices)),
    [pasted, isEmpty, fromFormula, settings.excel, choices],
  )
  const sql = useMemo(
    () => (fromFormula ? formulaToSql(pasted, settings, cells) : null),
    [pasted, fromFormula, settings, cells],
  )
  const result = formula ?? sql
  const issues = result?.issues ?? []

  const viewProps = (area: 'input' | 'output', current: EditorView, change: typeof onViewChange) => ({
    view: { ...current, wrap: wrap[area] },
    onViewChange: ({ wrap: next, ...others }: Partial<EditorView>) => {
      if (next !== undefined) setWrap((all) => ({ ...all, [area]: next }))
      if (Object.keys(others).length) change(others)
    },
  })

  return (
    <>
      <div className={appStyles.editors} data-mode="excel">
        <InputPanel
          ref={inputRef}
          guide={getInputGuide(settings)}
          value={input}
          onChange={onChange}
          summary={isEmpty ? undefined : summarize(pasted, issues)}
          issues={issues}
          language={fromFormula ? 'formula' : 'sql'}
          {...viewProps('input', view, onViewChange)}
        />
        <OutputPanel
          title={formula ? 'Fórmula do Excel' : sql ? 'SQL pronto' : 'Resultado'}
          description="Ctrl+Enter também copia."
          editorLabel="Resultado da conversão"
          text={result?.text ?? ''}
          language={formula ? 'formula' : 'sql'}
          empty={
            issues.length
              ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o motivo em Conferência, abaixo.' }
              : {
                  icon: 'sheet',
                  title: 'A fórmula ou o SQL aparece aqui',
                  text: 'O texto que você colar decide: com = no começo é fórmula, sem ele é SQL.',
                }
          }
          fileName={formula ? 'formula.txt' : 'comando.sql'}
          noun={formula ? 'fórmula' : 'SQL'}
          stats={formula?.text ? [plural(formula.text.length, 'caractere', 'caracteres')] : (sql?.stats ?? [])}
          blocked={formula?.blocked}
          {...viewProps('output', outputView, onOutputViewChange)}
        />
      </div>
      {formula && formula.values.length > 0 && (
        <ValuesCard values={formula.values} row={settings.excel.row} onChoose={onChoose} />
      )}
      {sql && sql.cells.length > 0 && <CellsCard cells={sql.cells} values={cells} onFill={onFillCell} />}
      <ResultSummary
        {...summary}
        sources={[{ issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]}
      />
    </>
  )
}

/** Só um erro que aponta a linha está no texto colado; os demais são da conversão. */
function summarize(input: string, issues: Issue[]): InputSummary {
  const invalidLines = issues.filter(({ level }) => level === 'error').flatMap(({ lines }) => lines ?? [])
  return {
    items: splitLines(input.trimEnd()).length,
    noun: ['linha', 'linhas'],
    duplicates: null,
    invalid: invalidLines.length,
    invalidNoun: ['erro', 'erros'],
    invalidLines,
  }
}
