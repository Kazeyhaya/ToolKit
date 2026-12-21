import { useMemo } from 'react'
import { buildSql, COMMAND_NAMES } from '../../core/select/buildCommand'
import type { SelectOptions, SqlCommand } from '../../core/select/options'
import type { Settings } from '../../core/settings'
import { useDatabaseStatus, useQuery } from '../../hooks/useDatabase'
import type { EditorToolProps } from '../editor/editorTool'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { QueryResult } from './QueryResult'
import { SelectBuilder } from './SelectBuilder'
import styles from './SelectTool.module.css'

const EMPTY_TEXT: Record<SqlCommand, string> = {
  select: 'Comece pelo nome da tabela.',
  update: 'Escreva a tabela e o valor novo de cada coluna.',
  insert: 'Escreva a tabela e o valor de cada coluna.',
  delete: 'Comece pelo nome da tabela.',
}

interface SelectToolProps extends Pick<EditorToolProps, 'summary' | 'outputView' | 'onOutputViewChange'> {
  settings: Settings
  state: SelectOptions
  onChange: (changes: Partial<SelectOptions>) => void
}

/** Ferramenta "Gerar SQL": um formulário que vira SELECT, UPDATE, INSERT ou DELETE. */
export function SelectTool({ settings, state, onChange, summary, outputView, onOutputViewChange }: SelectToolProps) {
  const result = useMemo(() => buildSql(state, settings), [state, settings])
  const { command } = state
  const name = COMMAND_NAMES[command]
  // UPDATE e DELETE não rodam aqui: Executar mostra as linhas que eles mudariam.
  const runnable = command === 'select' ? result.sql : (result.previewSql ?? '')
  const hasFailed = Boolean(result.blocked)
  // Só no servidor da empresa: lá o serviço do banco responde em /api.
  const database = useDatabaseStatus()
  const query = useQuery()

  const sqlPanel = (
    <OutputPanel
      title="SQL pronto"
      description="Muda enquanto você preenche. Ctrl+Enter também copia."
      editorLabel={`${name} gerado`}
      text={result.sql}
      language="sql"
      empty={
        hasFailed
          ? { icon: 'error', tone: 'error', title: `Não dá para montar o ${name}`, text: result.blocked }
          : { icon: 'code', title: `O ${name} aparece aqui`, text: EMPTY_TEXT[command] }
      }
      fileName={`${command}.sql`}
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
        {database && command !== 'insert' ? (
          <div className={styles.output}>
            {sqlPanel}
            <QueryResult
              database={database}
              sql={runnable}
              title={command === 'select' ? 'Resultado' : `Linhas que o ${name} ${command === 'update' ? 'altera' : 'apaga'}`}
              purpose={
                command === 'select'
                  ? undefined
                  : `Executar roda só o SELECT de conferência: nada é ${command === 'update' ? 'alterado' : 'apagado'}.`
              }
              blocked={result.blocked}
              state={query.state}
              onRun={() => void query.run(runnable)}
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
