import type { EditorView } from '../../hooks/useLayout'
import type { NfeState, NfeTool as NfeToolName } from '../../hooks/useNfeToolkit'
import { ToolTabs } from '../layout/ToolTabs'
import type { SummaryState } from '../summary/ResultSummary'
import { DanfeViewer } from './DanfeViewer'
import { KeyAnalyzer } from './KeyAnalyzer'
import { KeyFormatter } from './KeyFormatter'
import styles from './NfeTool.module.css'
import { RejectionLookup } from './RejectionLookup'

const PANEL_ID = 'nfe-toolkit'

const TOOLS: { value: NfeToolName; label: string }[] = [
  { value: 'key', label: 'Analisador de chave' },
  { value: 'list', label: 'Formatador de chave' },
  { value: 'danfe', label: 'Visualizador DANFe' },
  { value: 'rejection', label: 'Rejeições' },
]

interface NfeToolProps {
  state: NfeState
  onChange: (changes: Partial<NfeState>) => void
  /** O mesmo XML de "Validar XML". */
  xml: string
  onXmlChange: (xml: string) => void
  onOpenXmlTool: () => void
  summary: SummaryState
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  outputView: EditorView
  onOutputViewChange: (changes: Partial<EditorView>) => void
}

/** Ferramenta "NF-e Toolkit": ferramentas de chave de acesso e a visualização da nota. */
export function NfeTool({ state, onChange, xml, onXmlChange, onOpenXmlTool, ...panels }: NfeToolProps) {
  return (
    <>
      <ToolTabs
        label="Ferramentas de NF-e"
        options={TOOLS}
        value={state.tool}
        panelId={PANEL_ID}
        onChange={(tool) => onChange({ tool })}
      />
      <div
        id={PANEL_ID}
        className={styles.content}
        role="tabpanel"
        aria-label={TOOLS.find(({ value }) => value === state.tool)?.label}
      >
        {state.tool === 'key' && (
          <KeyAnalyzer
            typed={state.key}
            xml={xml}
            selected={state.invoice}
            onChange={(key) => onChange({ key })}
            onXmlChange={onXmlChange}
            onSelect={(invoice) => onChange({ invoice })}
            onOpenList={(list) => onChange({ list, tool: 'list' })}
          />
        )}
        {state.tool === 'list' && (
          <KeyFormatter
            text={state.list}
            dedupe={state.dedupe}
            onlyValid={state.onlyValid}
            onChange={onChange}
            onAnalyze={(key) => onChange({ key, tool: 'key' })}
            {...panels}
          />
        )}
        {state.tool === 'danfe' && (
          <DanfeViewer
            xml={xml}
            invoice={state.invoice}
            onXmlChange={onXmlChange}
            onInvoiceChange={(invoice) => onChange({ invoice })}
            onOpenXmlTool={onOpenXmlTool}
          />
        )}
        {state.tool === 'rejection' && (
          <RejectionLookup query={state.rejection} onQueryChange={(rejection) => onChange({ rejection })} />
        )}
      </div>
    </>
  )
}
