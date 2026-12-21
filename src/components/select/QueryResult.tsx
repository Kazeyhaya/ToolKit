import { useMemo } from 'react'
import { describeFailure, resultToGrid, resultToSheet } from '../../core/database/query'
import type { DatabaseStatus } from '../../core/database/types'
import { writeForExcel } from '../../core/table'
import { plural } from '../../core/text'
import { buildWorkbook } from '../../core/xlsx/workbook'
import type { QueryState } from '../../hooks/useDatabase'
import type { EditorView } from '../../hooks/useLayout'
import { download } from '../../utils/files'
import { OutputPanel } from '../editor/OutputPanel'
import { Button } from '../ui/Button'

interface QueryResultProps {
  database: DatabaseStatus
  /** O SELECT que Executar roda: o da tela ou o de conferência de um UPDATE ou DELETE. */
  sql: string
  title?: string
  /** O que Executar mostra, antes da primeira vez. */
  purpose?: string
  /** Motivo que impede executar, o mesmo que impede copiar. */
  blocked?: string
  state: QueryState
  onRun: () => void
  onCancel: () => void
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
}

const count = (value: number) => value.toLocaleString('pt-BR')

/** As linhas que o SELECT devolve no banco de teste, em grade, como no Excel. */
export function QueryResult({
  database,
  sql,
  title = 'Resultado',
  purpose,
  blocked,
  state,
  onRun,
  onCancel,
  view,
  onViewChange,
}: QueryResultProps) {
  const result = state.name === 'done' ? state.result : null
  const grid = useMemo(() => (result?.columns.length ? resultToGrid(result) : undefined), [result])
  const text = useMemo(
    () => (grid ? writeForExcel({ header: grid.columns.map(({ name }) => name), rows: grid.rows }).text : ''),
    [grid],
  )

  const isRunning = state.name === 'running'
  const isStale = state.name !== 'idle' && state.sql !== sql
  const limit = `Até ${count(database.maxRows)} linhas e ${database.timeoutSeconds} segundos.`

  const description = isRunning
    ? `Executando no banco ${database.database}…`
    : isStale
      ? 'O SQL mudou depois de executar. Clique em Executar para atualizar.'
      : result?.truncated
        ? `O banco tem mais de ${count(result.rows.length)} linhas. Use LIMIT ou filtre no WHERE.`
        : `Só leitura, no banco ${database.database}. ${limit}`

  const empty =
    state.name === 'failed'
      ? {
          icon: 'error' as const,
          tone: 'error' as const,
          title: 'O banco não executou',
          text: describeFailure(state.failure, state.sql),
        }
      : isRunning
        ? { icon: 'database' as const, title: 'Executando…', text: `O banco cancela depois de ${database.timeoutSeconds} segundos.` }
        : result
          ? { icon: 'check' as const, title: 'O comando rodou e não devolve linhas', text: result.command }
          : {
              icon: 'database' as const,
              title: 'Clique em Executar para ver as linhas',
              text: purpose ? `${purpose} ${limit}` : limit,
            }

  const stats = result?.columns.length
    ? [
        result.truncated ? `primeiras ${count(result.rows.length)} linhas` : plural(result.rows.length, 'linha', 'linhas'),
        plural(result.columns.length, 'coluna', 'colunas'),
        `${count(result.ms)} ms`,
      ]
    : []

  const downloadSheet = async () => {
    if (result) download(await buildWorkbook(resultToSheet(result, 'Resultado')), 'resultado.xlsx')
  }

  return (
    <OutputPanel
      title={title}
      description={description}
      editorLabel="Linhas devolvidas pelo banco"
      text={text}
      grid={grid}
      language="data"
      empty={empty}
      fileName="resultado.xlsx"
      onDownload={() => void downloadSheet()}
      noun="tabela"
      isCopyPrimary={false}
      hasShortcut={false}
      stats={stats}
      view={view}
      onViewChange={onViewChange}
      actions={
        isRunning ? (
          <Button variant="outline" icon="stop" onClick={onCancel}>
            Cancelar
          </Button>
        ) : (
          <Button variant="primary" icon="play" disabled={!sql || Boolean(blocked)} title={blocked} onClick={onRun}>
            Executar
          </Button>
        )
      }
    />
  )
}
