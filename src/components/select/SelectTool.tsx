import { useMemo } from 'react'
import { buildSelect } from '../../core/select/buildSelect'
import type { SelectOptions } from '../../core/select/options'
import type { Settings } from '../../core/settings'
import type { EditorToolProps } from '../editor/editorTool'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { SelectBuilder } from './SelectBuilder'
import styles from './SelectTool.module.css'

interface SelectToolProps extends Pick<EditorToolProps, 'summary' | 'outputView' | 'onOutputViewChange'> {
  settings: Settings
  state: SelectOptions
  onChange: (changes: Partial<SelectOptions>) => void
}

/** Ferramenta "Gerar SELECT": um formulário que vira consulta. */
export function SelectTool({ settings, state, onChange, summary, outputView, onOutputViewChange }: SelectToolProps) {
  const result = useMemo(() => buildSelect(state, settings), [state, settings])
  const hasFailed = Boolean(result.blocked)
  return (
    <>
      <div className={styles.panels}>
        <SelectBuilder options={state} onChange={onChange} />
        <OutputPanel
          title="SQL pronto"
          description="Muda enquanto você preenche. Ctrl+Enter também copia."
          editorLabel="SELECT gerado"
          text={result.sql}
          language="sql"
          empty={
            hasFailed
              ? { icon: 'error', tone: 'error', title: 'Não dá para montar o SELECT', text: result.blocked }
              : { icon: 'code', title: 'O SELECT aparece aqui', text: 'Comece pelo nome da tabela.' }
          }
          fileName="consulta.sql"
          noun="SQL"
          stats={result.stats}
          blocked={result.blocked}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: () => {} }]} />
    </>
  )
}
