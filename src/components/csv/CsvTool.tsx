import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import type { NumberStyle } from '../../core/csv/columnTypes'
import { csvToSheet, processCsv, type CsvOptions, type CsvOutput } from '../../core/csv/processCsv'
import type { InputGuide } from '../../core/modes'
import { buildWorkbook } from '../../core/xlsx/workbook'
import type { CsvState } from '../../hooks/useUtilityTools'
import { download, withoutExtension } from '../../utils/files'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { SEPARATOR_OPTIONS } from './separatorOptions'

const GUIDE: InputGuide = {
  title: 'CSV original',
  description: 'Abra o .csv, como o exportado pelo DBeaver, ou cole o conteúdo dele.',
  example:
    'codigo,descricao,ncm,preco,cadastro\n00389,"Açúcar cristal, 5kg",17019900,"21,90",2026-01-15\n00378,Café torrado 500g,09012100,"18,50",2026-02-03\n00157,Arroz branco 5kg,10063021\n00807,"Parafuso 3/8"" aço",73181500,"1,20",2026-03-20',
}

const FROM_OPTIONS: SelectOption<CsvOptions['from']>[] = [
  { value: 'auto', label: 'Descobrir sozinho' },
  ...SEPARATOR_OPTIONS,
]
const OUTPUT_OPTIONS: SelectOption<CsvOutput>[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'excel', label: 'Planilha do Excel (.xlsx)' },
  { value: 'json', label: 'JSON' },
]

const NUMBER_OPTIONS: SelectOption<NumberStyle>[] = [
  { value: 'auto', label: 'Descobrir sozinho' },
  { value: 'comma', label: 'Decimal com vírgula (1.234,50)' },
  { value: 'dot', label: 'Decimal com ponto (1234.50)' },
  { value: 'text', label: 'Deixar tudo como texto' },
]

const OUTPUTS: Record<CsvOutput, { title: string; description: string; extension: string; noun: string }> = {
  csv: {
    title: 'CSV pronto',
    description: 'Baixe como .csv ou já como planilha do Excel (.xlsx).',
    extension: 'csv',
    noun: 'CSV',
  },
  excel: {
    title: 'Planilha',
    description: 'É assim que o .xlsx vai abrir, com filtro e cabeçalho fixo. Copiar leva só o texto.',
    extension: 'xlsx',
    noun: 'tabela',
  },
  json: { title: 'JSON', description: 'Uma lista, com um objeto por linha.', extension: 'json', noun: 'JSON' },
}

const firstLine = (text: string) => text.split(/\r?\n/, 1)[0]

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

/** Ferramenta "Formatar CSV": confere as colunas, troca o separador e converte em .xlsx ou JSON. */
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
  const { title, description, extension, noun } = OUTPUTS[state.output]
  const name = withoutExtension(state.fileName) || 'dados'

  const downloadSheet = async () => {
    const sheet = csvToSheet(state.text, state, name)
    if (sheet) download(await buildWorkbook(sheet), `${name}.xlsx`)
  }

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
        {state.output === 'excel' && (
          <SelectField
            label="Números e datas"
            options={NUMBER_OPTIONS}
            value={state.numberStyle}
            onChange={(numberStyle) => onChange({ numberStyle })}
          />
        )}
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={GUIDE}
          value={state.text}
          // Com outro cabeçalho, são outros dados: o nome do arquivo aberto já não serve.
          onChange={(text) => onChange({ text, ...(firstLine(text) !== firstLine(state.text) && { fileName: '' }) })}
          onOpenFile={(text, fileName) => onChange({ text, fileName })}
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
          grid={result.grid}
          isSheet
          language={state.output === 'json' ? 'json' : 'data'}
          empty={
            result.summary
              ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o motivo em Conferência, abaixo.' }
              : { icon: 'table', title: 'O resultado aparece aqui' }
          }
          fileName={`${name}.${extension}`}
          onDownload={state.output === 'excel' ? () => void downloadSheet() : undefined}
          actions={
            state.output === 'csv' && (
              <Button compact icon="sheet" disabled={!result.text} onClick={() => void downloadSheet()}>
                Baixar .xlsx
              </Button>
            )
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
