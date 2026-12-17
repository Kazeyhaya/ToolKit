import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import { checkDocuments, type DocumentOptions } from '../../core/documents/checkDocuments'
import { readTabs } from '../../core/grid'
import { tabsToCsv } from '../../core/table'
import type { InputGuide } from '../../core/modes'
import type { DocumentsState } from '../../hooks/useUtilityTools'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { CheckField } from '../ui/CheckField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'

const GUIDE: InputGuide = {
  title: 'Documentos colados',
  description: 'Cole CPF e CNPJ, com ou sem pontuação. Pode ser uma coluna ou várias da planilha.',
  example:
    'Documento\n529.982.247-25\n11.222.333/0001-81\n12ABC34501DE35\n529.982.247-26\nJoão da Silva\t111.444.777-35\n11.222.333/0001-8',
  placeholder: '529.982.247-25\n11.222.333/0001-81\n12.ABC.345/01DE-35',
}

const KIND_OPTIONS: SelectOption<DocumentOptions['kind']>[] = [
  { value: 'auto', label: 'CPF e CNPJ' },
  { value: 'cpf', label: 'Só CPF' },
  { value: 'cnpj', label: 'Só CNPJ' },
]
const SHOW_OPTIONS: SelectOption<DocumentOptions['show']>[] = [
  { value: 'all', label: 'Todos, com a situação' },
  { value: 'valid', label: 'Só os válidos' },
  { value: 'invalid', label: 'Só os inválidos, com o motivo' },
]

interface DocumentsToolProps extends EditorToolProps {
  state: DocumentsState
  onChange: (changes: Partial<DocumentsState>) => void
}

/** Ferramenta "Validar documentos": confere os dígitos de listas de CPF e CNPJ. */
export function DocumentsTool({
  state,
  onChange,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: DocumentsToolProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const deferred = useDeferredValue(state)
  const result = useMemo(() => checkDocuments(deferred.text, deferred), [deferred])
  const marks = useMemo(() => ({ invalid: result.invalidLines, warning: [] }), [result])
  // Só os códigos, sem a situação, é uma lista: em grade não ganharia nada.
  const grid = useMemo(() => (result.text.includes('\t') ? readTabs(result.text, false) : undefined), [result])
  const hasFilteredAll = Boolean(result.summary) && !result.text

  return (
    <>
      <OptionsBar
        checks={
          <>
            <CheckField
              label="Escrever com pontuação"
              checked={state.punctuation}
              onChange={(punctuation) => onChange({ punctuation })}
            />
            <CheckField label="Remover repetidos" checked={state.dedupe} onChange={(dedupe) => onChange({ dedupe })} />
          </>
        }
      >
        <SelectField label="Documento" options={KIND_OPTIONS} value={state.kind} onChange={(kind) => onChange({ kind })} />
        <SelectField label="Mostrar" options={SHOW_OPTIONS} value={state.show} onChange={(show) => onChange({ show })} />
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={GUIDE}
          value={state.text}
          onChange={(text) => onChange({ text })}
          summary={result.summary}
          issues={result.issues}
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title="Resultado"
          description="Em colunas, para colar de volta no Excel."
          editorLabel="Documentos conferidos"
          text={result.text}
          grid={grid}
          language="data"
          empty={
            hasFilteredAll
              ? { icon: 'idCheck', title: 'Nenhum documento neste filtro', text: 'Troque a opção "Mostrar" para ver os outros.' }
              : { icon: 'idCheck', title: 'Os documentos conferidos aparecem aqui' }
          }
          fileName="documentos.csv"
          getFileText={() => tabsToCsv(result.text)}
          noun="lista"
          stats={result.stats}
          marks={marks}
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
