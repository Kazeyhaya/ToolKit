import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import { readTabs } from '../../core/grid'
import { processJson, type JsonIndent, type JsonOptions, type JsonOutput } from '../../core/json/processJson'
import type { InputGuide } from '../../core/modes'
import { plural } from '../../core/text'
import type { JsonState } from '../../hooks/useUtilityTools'
import { SEPARATOR_OPTIONS } from '../csv/separatorOptions'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { CheckField } from '../ui/CheckField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'

const GUIDE: InputGuide = {
  title: 'JSON original',
  description: 'Cole o JSON, mesmo em uma linha só, ou abra o arquivo.',
  example:
    '{"total":2,"produtos":[{"codigo":"00389","descricao":"A\\u00e7\\u00facar cristal 5kg","preco":21.90,"estoque":{"loja":12,"deposito":80},"ativo":true},{"codigo":"00378","descricao":"Caf\\u00e9 em p\\u00f3 500g","preco":18.50,"estoque":{"loja":0,"deposito":35},"ativo":false}]}',
}

const OUTPUT_OPTIONS: SelectOption<JsonOutput>[] = [
  { value: 'pretty', label: 'JSON organizado' },
  { value: 'compact', label: 'JSON em uma linha' },
  { value: 'table', label: 'Tabela para o Excel' },
  { value: 'csv', label: 'CSV' },
]
const INDENT_OPTIONS: SelectOption<JsonIndent>[] = [
  { value: '2', label: '2 espaços' },
  { value: '4', label: '4 espaços' },
  { value: 'tab', label: 'Tab' },
]

type CheckOption = 'joinShort' | 'sortNames' | 'readable' | 'decimalComma' | 'withParents'

const JSON_CHECKS: { field: CheckOption; label: string }[] = [
  { field: 'readable', label: 'Mostrar acentos (\\u00e7 vira ç)' },
  { field: 'sortNames', label: 'Campos em ordem alfabética' },
]
const SHORT_CHECK = { field: 'joinShort', label: 'Grupos curtos em uma linha' } as const
const COMMA_CHECK = { field: 'decimalComma', label: 'Decimais com vírgula' } as const
const PARENTS_CHECK = { field: 'withParents', label: 'Repetir os dados de fora da lista' } as const

const DESCRIPTIONS: Record<JsonOutput, string> = {
  pretty: 'Organizado, para ler melhor.',
  compact: 'Sem espaços, para enviar ou gravar.',
  table: 'Em colunas, para colar no Excel. O arquivo baixado é um .csv.',
  csv: 'O arquivo baixado abre no Excel com os acentos certos.',
}

interface JsonToolProps extends EditorToolProps {
  state: JsonState
  onChange: (changes: Partial<JsonState>) => void
}

/** Ferramenta "Formatar JSON": organiza, valida e transforma em tabela. */
export function JsonTool({
  state,
  onChange,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: JsonToolProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const deferred = useDeferredValue(state)
  const result = useMemo(() => processJson(deferred.text, deferred), [deferred])
  const { lists, selectedList } = result
  const grid = useMemo(() => (deferred.output === 'table' ? readTabs(result.text, true) : undefined), [deferred, result])
  const hasError = Boolean(result.summary?.invalid)
  const isCsv = state.output === 'csv'
  const isTable = isCsv || state.output === 'table'
  const checks = isTable
    ? [COMMA_CHECK, ...(selectedList?.path ? [PARENTS_CHECK] : [])]
    : [...(state.output === 'pretty' ? [SHORT_CHECK] : []), ...JSON_CHECKS]

  return (
    <>
      <OptionsBar
        checks={checks.map(({ field, label }) => (
          <CheckField
            key={field}
            label={label}
            checked={state[field]}
            onChange={(checked) => onChange({ [field]: checked } as Partial<JsonOptions>)}
          />
        ))}
      >
        <SelectField
          label="O que gerar"
          options={OUTPUT_OPTIONS}
          value={state.output}
          onChange={(output) => onChange({ output })}
        />
        {state.output === 'pretty' && (
          <SelectField
            label="Recuo"
            options={INDENT_OPTIONS}
            value={state.indent}
            onChange={(indent) => onChange({ indent })}
          />
        )}
        {isCsv && (
          <SelectField
            label="Separador"
            options={SEPARATOR_OPTIONS}
            value={state.separator}
            onChange={(separator) => onChange({ separator })}
          />
        )}
        {isTable && lists.length > 1 && selectedList && (
          <SelectField
            label="Lista"
            options={lists.map(({ id, path, rows }) => ({
              value: id,
              label: `${path || 'JSON inteiro'} (${plural(rows, 'linha', 'linhas')})`,
            }))}
            value={selectedList.id}
            onChange={(list) => onChange({ list })}
          />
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
          language="json"
          accept=".json,.txt,application/json"
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title={isCsv ? 'CSV' : isTable ? 'Tabela' : 'Resultado'}
          description={DESCRIPTIONS[state.output]}
          editorLabel={isTable ? 'Tabela gerada' : 'JSON gerado'}
          text={result.text}
          grid={grid}
          language={isTable ? 'data' : 'json'}
          empty={
            hasError
              ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o erro em Conferência, abaixo.' }
              : result.summary
                ? { icon: 'braces', title: 'Esta lista está vazia' }
                : { icon: 'braces', title: 'O resultado aparece aqui' }
          }
          fileName={isCsv ? 'dados.csv' : isTable ? 'tabela.csv' : 'dados.json'}
          getFileText={
            state.output === 'table'
              ? () => processJson(deferred.text, { ...deferred, output: 'csv', separator: 'semicolon' }).text
              : undefined
          }
          noun={isCsv ? 'CSV' : isTable ? 'tabela' : 'JSON'}
          stats={result.stats}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      <ResultSummary
        {...summary}
        sources={[{ issues: result.issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]}
      />
    </>
  )
}
