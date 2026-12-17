import type { EditorView } from '../../hooks/useLayout'
import type { SummaryState } from '../summary/ResultSummary'

/** O que toda ferramenta com dois editores recebe da página. */
export interface EditorToolProps {
  summary: SummaryState
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  outputView: EditorView
  onOutputViewChange: (changes: Partial<EditorView>) => void
}
