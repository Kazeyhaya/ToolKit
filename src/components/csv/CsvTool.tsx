import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import { processCsv, type CsvOptions, type CsvOutput } from '../../core/csv/processCsv'
import type { InputGuide } from '../../core/modes'
import type { CsvState } from '../../hooks/useUtilityTools'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { CheckField } from '../ui/CheckField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { SEPARATOR_OPTIONS } from './separatorOptions'

const GUIDE: InputGuide = {
  title: 'CSV original',
  description: 'Cole o conteúdo do arquivo, ou abra o .csv. Uma tabela copiada do Excel também serve.',
  example:
    'codigo,descricao,ncm,preco\n00389,"Açúcar cristal, 5kg",17019900,"21,90"\n00378,Café torrado 500g,09012100,"18,50"\n00157,Arroz branco 5kg,10063021\n00807,"Parafuso 3/8"" aço",73181500,"1,20"',
}

const FROM_OPTIONS: SelectOption<CsvOptions['from']>[] = [
  { value: 'auto', label: 'Descobrir sozinho' },
  ...SEPARATOR_OPTIONS,
]
const OUTPUT_OPTIONS: SelectOption<CsvOutput>[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'excel', label: 'Tabela para o Excel' },
  { value: 'json', label: 'JSON' },
]

const OUTPUTS: Record<CsvOutput, { title: string; description: string; fileName: string; noun: string }> = {
  csv: {
    title: 'CSV pronto',
    description: 'O arquivo baixado abre no Excel com os acentos certos.',
    fileName: 'dados.csv',
    noun: 'CSV',
  },
  excel: { title: 'Tabela', description: 'Em colunas, para colar no Excel. O arquivo baixado é um .csv.', fileName: 'tabela.csv', noun: 'tabela' },
  json: { title: 'JSON', description: 'Uma lista, com um objeto por linha.', fileName: 'dados.json', noun: 'JSON' },
}

type CheckOption = 'hasHeader' | 'trim' | 'quoteAll' | 'numbers'

const CHECKS: { field: CheckOption; label: string; only?: CsvOutput }[] = [
  { field: 'hasHeader', label: 'A primeira linha é o cabeçalho' },
  { field: 'trim', label: 'Tirar espaços das pontas' },
  { field: 'quoteAll', label: 'Aspas em todas as células', only: 'csv' },
  { field: 'numbers', label: 'Números sem aspas', only: 'json' },
]

interface CsvToolProps extends EditorToolProps {
  state: CsvState
  onChange: (changes: Partial<CsvState>) => void
}

/** Ferramenta "Formatar CSV": confere as colunas, troca o separador e converte. */
export function CsvTool({
  state,
  onChange,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: CsvToolProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const deferred = useDeferredValue(state)
  const result = useMemo(() => processCsv(deferred.text, deferred), [deferred])
  const { title, description, fileName, noun } = OUTPUTS[state.output]

  return (
    <>
      <OptionsBar
        checks={CHECKS.filter(({ only }) => !only || only === state.output).map(({ field, label }) => (
          <CheckField
            key={field}
            label={label}
            checked={state[field]}
            onChange={(checked) => onChange({ [field]: checked })}
          />
        ))}
      >
        <SelectField
          label="Separador atual"
          options={FROM_OPTIONS}
          value={state.from}
          onChange={(from) => onChange({ from })}
        />
        <SelectField
          label="O que gerar"
          options={OUTPUT_OPTIONS}
          value={state.output}
          onChange={(output) => onChange({ output })}
        />
        {state.output === 'csv' && (
          <SelectField
            label="Separador novo"
            options={SEPARATOR_OPTIONS}
            value={state.to}
            onChange={(to) => onChange({ to })}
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
          tab="insert"
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title={title}
          description={description}
          editorLabel={title}
          text={result.text}
          language={state.output === 'json' ? 'json' : 'data'}
          empty={
            result.summary
              ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o motivo em Conferência, abaixo.' }
              : { icon: 'table', title: 'O resultado aparece aqui' }
          }
          fileName={fileName}
          getFileText={
            state.output === 'excel'
              ? () => processCsv(deferred.text, { ...deferred, output: 'csv', to: 'semicolon', quoteAll: false }).text
              : undefined
          }
          noun={noun}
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
