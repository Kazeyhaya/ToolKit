import { useDeferredValue, useMemo, useRef, useState } from 'react'
import styles from './App.module.css'
import { ComparePanels, type ListPair } from './components/compare/ComparePanels'
import { CnpjTool } from './components/cnpj/CnpjTool'
import type { CodeEditorHandle } from './components/editor/CodeEditor'
import type { TabBehavior } from './components/editor/codemirror/setup'
import { InputPanel } from './components/editor/InputPanel'
import { SqlOutputPanel } from './components/editor/SqlOutputPanel'
import { Header } from './components/layout/Header'
import { SettingsPanel } from './components/settings/SettingsPanel'
import { ResultSummary, type SummaryState } from './components/summary/ResultSummary'
import { NfeTool } from './components/nfe/NfeTool'
import { XmlTool } from './components/xml/XmlTool'
import { compareLists, formatComparison } from './core/compare'
import { generateSql } from './core/generate'
import { getInputGuide } from './core/modes'
import type { Settings } from './core/settings'
import type { SqlMode } from './core/types'
import { useCnpjLookup } from './hooks/useCnpjLookup'
import { useLayout, type EditorView } from './hooks/useLayout'
import { useNfeToolkit } from './hooks/useNfeToolkit'
import { useWorkspace } from './hooks/useWorkspace'

const PANEL_ID = 'ferramenta'

export default function App() {
  const { settings, setMode, updateSection, resetAll } = useWorkspace()
  const { layout, setPanel, setGroupOpen, setEditorView, resetLayout } = useLayout()
  const { mode } = settings

  // Cada aba guarda o próprio texto enquanto a página está aberta.
  const [inputs, setInputs] = useState<Record<SqlMode, string>>({ in: '', update: '', format: '' })
  const [xml, setXml] = useState('')
  const cnpj = useCnpjLookup()
  const nfe = useNfeToolkit()
  const [lists, setLists] = useState<ListPair>({ a: '', b: '' })

  /** O XML é um só para as abas. Um XML novo leva a chave dele ao analisador. */
  const changeXml = (text: string) => {
    setXml(text)
    nfe.update({ invoice: 0, ...(text.trim() && { key: null }) })
  }

  // Estas abas não têm parâmetros: os dados usam a largura toda.
  const hasSettings = mode !== 'cnpj' && mode !== 'nfe'

  /** Área aberta ou recolhida, lembrada em cada aba. */
  const areaState = (title: string, isOpenAtFirst: boolean): SummaryState => {
    const key = `${mode}:${title}`
    return {
      isOpen: layout.groups[key] ?? isOpenAtFirst,
      onToggle: (isOpen) => setGroupOpen(key, isOpen),
    }
  }
  const toolProps = {
    summary: areaState('Conferência', true),
    view: layout.editors.input,
    onViewChange: (changes: Partial<EditorView>) => setEditorView('input', changes),
  }
  const outputProps = {
    outputView: layout.editors.output,
    onOutputViewChange: (changes: Partial<EditorView>) => setEditorView('output', changes),
  }

  return (
    <div className={styles.app}>
      <Header mode={mode} panelId={PANEL_ID} onModeChange={setMode} />
      <main className={styles.main} data-panel={hasSettings ? layout.panel : 'none'}>
        <div id={PANEL_ID} className={styles.workspace} role="tabpanel" aria-label="Ferramenta">
          {mode === 'compare' ? (
            <CompareTool
              settings={settings}
              lists={lists}
              onChange={(changes) => setLists((current) => ({ ...current, ...changes }))}
              {...toolProps}
            />
          ) : mode === 'xml' ? (
            <XmlTool
              settings={settings}
              input={xml}
              onChange={changeXml}
              keyArea={areaState('Chave de acesso', false)}
              onAnalyzeKey={(invoice) => {
                nfe.update({ tool: 'key', key: null, invoice })
                setMode('nfe')
              }}
              onOpenDanfe={(invoice) => {
                nfe.update({ tool: 'danfe', invoice })
                setMode('nfe')
              }}
              {...toolProps}
              {...outputProps}
            />
          ) : mode === 'nfe' ? (
            <NfeTool
              state={nfe.state}
              onChange={nfe.update}
              xml={xml}
              onXmlChange={changeXml}
              onOpenXmlTool={() => setMode('xml')}
              {...toolProps}
              {...outputProps}
            />
          ) : mode === 'cnpj' ? (
            <CnpjTool {...cnpj} />
          ) : (
            <SqlTool
              key={mode}
              mode={mode}
              settings={settings}
              input={inputs[mode]}
              onChange={(text) => setInputs((current) => ({ ...current, [mode]: text }))}
              {...toolProps}
              {...outputProps}
            />
          )}
        </div>
        {hasSettings && (
          <SettingsPanel
            settings={settings}
            size={layout.panel}
            groups={layout.groups}
            onChange={updateSection}
            onReset={() => {
              resetAll()
              resetLayout()
            }}
            onResize={setPanel}
            onGroupToggle={setGroupOpen}
          />
        )}
      </main>
    </div>
  )
}

interface ToolProps {
  settings: Settings
  summary: SummaryState
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
}

const FILE_NAMES: Record<SqlMode, string> = {
  in: 'lista-in.sql',
  update: 'updates.sql',
  format: 'formatado.sql',
}

/** No UPDATE, o Tab separa as colunas; no SQL, recua; na lista, passa ao próximo controle. */
const TAB_BEHAVIOR: Record<SqlMode, TabBehavior> = { in: 'focus', update: 'insert', format: 'indent' }

interface SqlToolProps extends ToolProps {
  mode: SqlMode
  input: string
  onChange: (input: string) => void
  outputView: EditorView
  onOutputViewChange: (changes: Partial<EditorView>) => void
}

/** Abas que transformam um texto em SQL. */
function SqlTool({
  mode,
  settings,
  summary,
  input,
  onChange,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: SqlToolProps) {
  const inputRef = useRef<CodeEditorHandle>(null)

  // Com listas grandes, a digitação continua fluida enquanto o SQL é recalculado.
  const deferredInput = useDeferredValue(input)
  const result = useMemo(() => generateSql(deferredInput, settings), [deferredInput, settings])
  const { indent, useTabs } = settings.format

  return (
    <>
      <div className={styles.editors} data-mode={mode}>
        <InputPanel
          ref={inputRef}
          guide={getInputGuide(settings)}
          value={input}
          onChange={onChange}
          summary={result.input}
          issues={result.issues}
          language={mode === 'format' ? 'sql' : 'data'}
          tab={TAB_BEHAVIOR[mode]}
          indent={useTabs ? '\t' : ' '.repeat(indent)}
          view={view}
          onViewChange={onViewChange}
        />
        <SqlOutputPanel
          result={result}
          fileName={FILE_NAMES[mode]}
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

interface CompareToolProps extends ToolProps {
  lists: ListPair
  onChange: (changes: Partial<ListPair>) => void
}

function CompareTool({ settings, summary, lists, onChange, view, onViewChange }: CompareToolProps) {
  const aRef = useRef<CodeEditorHandle>(null)
  const bRef = useRef<CodeEditorHandle>(null)
  const deferred = useDeferredValue(lists)
  const comparison = useMemo(() => compareLists(deferred.a, deferred.b, settings), [deferred, settings])
  const format = useMemo(() => (codes: string[]) => formatComparison(codes, settings), [settings])

  return (
    <>
      <ComparePanels
        lists={lists}
        onChange={onChange}
        comparison={comparison}
        format={format}
        view={view}
        onViewChange={onViewChange}
        aRef={aRef}
        bRef={bRef}
      />
      <ResultSummary
        {...summary}
        sources={[
          { label: 'Lista A', issues: comparison.a.issues, onSelectLine: (line) => aRef.current?.goToLine(line) },
          { label: 'Lista B', issues: comparison.b.issues, onSelectLine: (line) => bRef.current?.goToLine(line) },
        ]}
      />
    </>
  )
}
