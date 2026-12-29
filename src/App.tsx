import { useDeferredValue, useMemo, useRef, useState } from 'react'
import styles from './App.module.css'
import type { ListPair } from './components/compare/ComparePanels'
import { CompareTool } from './components/compare/CompareTool'
import { CnpjTool } from './components/cnpj/CnpjTool'
import { CsvTool } from './components/csv/CsvTool'
import { DocumentsTool } from './components/data/DocumentsTool'
import { TestDataTool } from './components/data/TestDataTool'
import { DatesTool } from './components/dates/DatesTool'
import { ExcelTool } from './components/excel/ExcelTool'
import { JsonTool } from './components/json/JsonTool'
import type { CodeEditorHandle } from './components/editor/CodeEditor'
import type { TabBehavior } from './components/editor/codemirror/setup'
import { InputPanel } from './components/editor/InputPanel'
import { SqlOutputPanel } from './components/editor/SqlOutputPanel'
import { HelpPage } from './components/help/HelpPage'
import { HomePage } from './components/home/HomePage'
import { PageHeader } from './components/layout/PageHeader'
import { SideMenu } from './components/layout/SideMenu'
import { SettingsPanel } from './components/settings/SettingsPanel'
import { ResultSummary, type SummaryState } from './components/summary/ResultSummary'
import { ReleasesTool } from './components/releases/ReleasesTool'
import { RtcTool } from './components/rtc/RtcTool'
import { SelectTool } from './components/select/SelectTool'
import { NcmTool } from './components/ncm/NcmTool'
import { SqlDiffTool } from './components/diff/SqlDiffTool'
import { TaxTool } from './components/taxes/TaxTool'
import { TemplatesTool } from './components/templates/TemplatesTool'
import { NfeTool } from './components/nfe/NfeTool'
import { TextTool } from './components/texts/TextTool'
import { XmlTool } from './components/xml/XmlTool'
import { generateSql } from './core/generate'
import { getInputGuide } from './core/modes'
import type { Settings } from './core/settings'
import type { Mode, SqlMode } from './core/types'
import { useCnpjLookup } from './hooks/useCnpjLookup'
import { useExcelTool } from './hooks/useExcelTool'
import { useLayout, type EditorView } from './hooks/useLayout'
import { useNfeToolkit } from './hooks/useNfeToolkit'
import { useRtcNormalizer } from './hooks/useRtcNormalizer'
import { useUtilityTools } from './hooks/useUtilityTools'
import { useWorkspace } from './hooks/useWorkspace'

/** As outras têm poucas opções, no alto da própria tela, e usam a largura toda. */
const MODES_WITH_SETTINGS: readonly Mode[] = ['select', 'templates', 'in', 'update', 'format', 'excel', 'compare', 'xml']

export default function App() {
  const { settings, setMode, updateSection, resetAll } = useWorkspace()
  const { layout, setMenuCollapsed, setPanel, setGroupOpen, setEditorView, resetLayout } = useLayout()
  const { mode } = settings

  // Cada ferramenta guarda o próprio texto enquanto a página está aberta.
  const [inputs, setInputs] = useState<Record<SqlMode, string>>({ in: '', update: '', format: '' })
  const [xml, setXml] = useState('')
  const excel = useExcelTool()
  const cnpj = useCnpjLookup()
  const nfe = useNfeToolkit()
  const rtc = useRtcNormalizer()
  const [lists, setLists] = useState<ListPair>({ a: '', b: '' })
  const utilities = useUtilityTools()

  /** O XML é um só para as ferramentas. Um XML novo leva a chave dele ao analisador. */
  const changeXml = (text: string) => {
    setXml(text)
    nfe.update({ invoice: 0, ...(text.trim() && { key: null }) })
  }

  const isComparingColumns = mode === 'compare' && utilities.columns.state.tab === 'columns'
  const hasSettings = MODES_WITH_SETTINGS.includes(mode) && !isComparingColumns
  const isPanelHidden = layout.panel === 'hidden'
  const showsPanel = hasSettings && !isPanelHidden

  /** Área aberta ou recolhida, lembrada em cada ferramenta. */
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
    <div className={styles.app} data-menu={layout.isMenuCollapsed ? 'collapsed' : 'full'}>
      <SideMenu
        mode={mode}
        isCollapsed={layout.isMenuCollapsed}
        openGroups={layout.groups}
        onModeChange={setMode}
        onCollapse={setMenuCollapsed}
        onToggleGroup={setGroupOpen}
      />
      <div className={styles.page}>
        <PageHeader
          mode={mode}
          onShowSettings={hasSettings && isPanelHidden ? () => setPanel('normal') : undefined}
          onOpenHelp={() => setMode('help')}
        />
        <main className={styles.main} data-panel={showsPanel ? layout.panel : 'none'}>
          <div className={styles.workspace}>
            {mode === 'home' ? (
              <HomePage onOpenTool={setMode} />
            ) : mode === 'select' ? (
              <SelectTool {...utilities.select} settings={settings} {...toolProps} {...outputProps} />
            ) : mode === 'compare' ? (
              <CompareTool
                settings={settings}
                lists={lists}
                onListsChange={(changes) => setLists((current) => ({ ...current, ...changes }))}
                columns={utilities.columns.state}
                onColumnsChange={utilities.columns.onChange}
                onExcelChange={(changes) => updateSection('excel', changes)}
                {...toolProps}
                {...outputProps}
              />
            ) : mode === 'excel' ? (
              <ExcelTool {...excel} settings={settings} {...toolProps} {...outputProps} />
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
            ) : mode === 'templates' ? (
              <TemplatesTool {...utilities.templates} settings={settings} {...toolProps} {...outputProps} />
            ) : mode === 'sqldiff' ? (
              <SqlDiffTool {...utilities.sqlDiff} settings={settings} {...toolProps} {...outputProps} />
            ) : mode === 'taxes' ? (
              <TaxTool
                {...utilities.taxes}
                xml={xml}
                onXmlChange={changeXml}
                onOpenXmlTool={() => setMode('xml')}
                summary={toolProps.summary}
              />
            ) : mode === 'ncm' ? (
              <NcmTool {...utilities.ncm} {...toolProps} {...outputProps} />
            ) : mode === 'rtc' ? (
              <RtcTool {...rtc} />
            ) : mode === 'cnpj' ? (
              <CnpjTool {...cnpj} />
            ) : mode === 'documents' ? (
              <DocumentsTool {...utilities.documents} {...toolProps} {...outputProps} />
            ) : mode === 'testdata' ? (
              <TestDataTool {...utilities.testData} {...outputProps} />
            ) : mode === 'json' ? (
              <JsonTool {...utilities.json} {...toolProps} {...outputProps} />
            ) : mode === 'csv' ? (
              <CsvTool {...utilities.csv} {...toolProps} {...outputProps} />
            ) : mode === 'text' ? (
              <TextTool {...utilities.text} {...toolProps} {...outputProps} />
            ) : mode === 'dates' ? (
              <DatesTool {...utilities.dates} />
            ) : mode === 'releases' ? (
              <ReleasesTool />
            ) : mode === 'help' ? (
              <HelpPage onOpenTool={setMode} />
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
          {showsPanel && (
            <SettingsPanel
              settings={settings}
              isWide={layout.panel === 'wide'}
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

/** Ferramentas que transformam um texto em SQL. */
function SqlTool({ mode, settings, summary, input, onChange, view, onViewChange, outputView, onOutputViewChange }: SqlToolProps) {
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
        <SqlOutputPanel result={result} fileName={FILE_NAMES[mode]} view={outputView} onViewChange={onOutputViewChange} />
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]} />
    </>
  )
}
