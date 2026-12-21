import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import { checkDocuments, type DocumentOptions } from '../../core/documents/checkDocuments'
import { UF_LIST } from '../../core/documents/ie'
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

const DOCUMENT_GUIDE: InputGuide = {
  title: 'Documentos colados',
  description: 'Cole CPF e CNPJ, com ou sem pontuação. Pode ser uma coluna ou várias da planilha.',
  example:
    'Documento\n529.982.247-25\n11.222.333/0001-81\n12ABC34501DE35\n529.982.247-26\nJoão da Silva\t111.444.777-35\n11.222.333/0001-8',
  placeholder: '529.982.247-25\n11.222.333/0001-81\n12.ABC.345/01DE-35',
}

const GTIN_GUIDE: InputGuide = {
  title: 'Códigos de barras colados',
  description: 'Cole a coluna do EAN ou GTIN. O nome do produto pode vir junto, em outra coluna.',
  example: 'Produto\tEAN\nArroz 5kg\t7891234567895\nFeijão 1kg\t7891234567890\nCaixa com 12\t17891234567892\nPão francês\t2000123000008\nSem código\tSEM GTIN\nExcel\t7,89123E+12',
  placeholder: '7891234567895\n17891234567892\nSEM GTIN',
}

const IE_GUIDE: InputGuide = {
  title: 'Inscrições coladas',
  description: 'Cole a Inscrição Estadual. Com a coluna do estado na mesma linha, cada uma é conferida pela regra do seu estado.',
  example: 'UF\tIE\nSP\t110.042.490.114\nMG\t062.307.904/0081\nPR\t123.45678-50\nSP\tISENTO',
  placeholder: 'SP\t110.042.490.114\nMG\t0623079040081',
}

const GUIDES: Record<DocumentOptions['kind'], InputGuide> = {
  auto: DOCUMENT_GUIDE,
  cpf: DOCUMENT_GUIDE,
  cnpj: DOCUMENT_GUIDE,
  gtin: GTIN_GUIDE,
  ie: IE_GUIDE,
}

const KIND_OPTIONS: SelectOption<DocumentOptions['kind']>[] = [
  { value: 'auto', label: 'CPF e CNPJ' },
  { value: 'cpf', label: 'Só CPF' },
  { value: 'cnpj', label: 'Só CNPJ' },
  { value: 'gtin', label: 'Código de barras' },
  { value: 'ie', label: 'Inscrição Estadual' },
]
const IE_UF_OPTIONS: SelectOption<string>[] = [
  { value: '', label: 'Pela linha ou qualquer um' },
  ...UF_LIST.toSorted().map((uf) => ({ value: uf, label: uf })),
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

/** Ferramenta "Validar documentos": confere os dígitos de listas de CPF, CNPJ, código de barras e Inscrição Estadual. */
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
  const isPersonal = state.kind === 'auto' || state.kind === 'cpf' || state.kind === 'cnpj'

  return (
    <>
      <OptionsBar
        checks={
          <>
            {isPersonal && (
              <CheckField
                label="Escrever com pontuação"
                checked={state.punctuation}
                onChange={(punctuation) => onChange({ punctuation })}
              />
            )}
            <CheckField label="Remover repetidos" checked={state.dedupe} onChange={(dedupe) => onChange({ dedupe })} />
          </>
        }
      >
        <SelectField label="Documento" options={KIND_OPTIONS} value={state.kind} onChange={(kind) => onChange({ kind })} />
        {state.kind === 'ie' && (
          <SelectField label="Estado" options={IE_UF_OPTIONS} value={state.uf} onChange={(uf) => onChange({ uf })} />
        )}
        <SelectField label="Mostrar" options={SHOW_OPTIONS} value={state.show} onChange={(show) => onChange({ show })} />
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={GUIDES[state.kind]}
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
