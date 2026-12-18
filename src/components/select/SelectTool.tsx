import { useMemo } from 'react'
import { buildSelect } from '../../core/select/buildSelect'
import type { SelectOptions } from '../../core/select/options'
import type { Settings } from '../../core/settings'
import { useDatabaseStatus, useQuery } from '../../hooks/useDatabase'
import type { EditorToolProps } from '../editor/editorTool'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { QueryResult } from './QueryResult'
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
  // Só no servidor da empresa: lá o serviço do banco responde em /api.
  const database = useDatabaseStatus()
  const query = useQuery()

  const sqlPanel = (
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
  )

  return (
    <>
      <div className={styles.panels}>
        <SelectBuilder options={state} onChange={onChange} />
        {database ? (
          <div className={styles.output}>
            {sqlPanel}
            <QueryResult
              database={database}
              sql={result.sql}
              blocked={result.blocked}
              state={query.state}
              onRun={() => void query.run(result.sql)}
              onCancel={query.cancel}
              view={outputView}
              onViewChange={onOutputViewChange}
            />
          </div>
        ) : (
          sqlPanel
        )}
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: () => {} }]} />
    </>
  )
}
