import { useDeferredValue, useMemo } from 'react'
import { compareSql, type SqlDiffOptions } from '../../core/diff/compareSql'
import type { InputGuide } from '../../core/modes'
import type { Settings } from '../../core/settings'
import type { SqlDiffState } from '../../hooks/useUtilityTools'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { CheckField } from '../ui/CheckField'
import { OptionsBar } from '../ui/OptionsBar'
import styles from './SqlDiffTool.module.css'

const GUIDES: Record<'a' | 'b', InputGuide> = {
  a: {
    title: 'SQL A',
    description: 'Cole a primeira versão, como a que está no sistema.',
    example: "select c_codigo, c_descri from a_produt\nwhere c_codigo in ('07349', '00389') and c_ativo = 'S'\norder by c_descri",
  },
  b: {
    title: 'SQL B',
    description: 'Cole a segunda versão, como a que você alterou.',
    example:
      "SELECT c_codigo,\n       c_descri,\n       c_codncm\nFROM a_produt\nWHERE c_codigo IN ('07349', '00389')\n  AND c_ativo = 'N'\nORDER BY c_descri",
  },
}

interface SqlDiffToolProps extends EditorToolProps {
  settings: Settings
  state: SqlDiffState
  onChange: (changes: Partial<SqlDiffState>) => void
}

/** Ferramenta "Comparar SQL": o que mudou de um SQL para o outro, linha a linha. */
export function SqlDiffTool({ settings, state, onChange, summary, view, onViewChange, outputView, onOutputViewChange }: SqlDiffToolProps) {
  const deferred = useDeferredValue(state)
  const result = useMemo(() => compareSql(deferred.a, deferred.b, deferred, settings), [deferred, settings])
  const marks = useMemo(() => ({ invalid: result.removedLines, warning: [], added: result.addedLines }), [result])
  const option = (key: keyof SqlDiffOptions) => (checked: boolean) => onChange({ [key]: checked })
  const shared = { language: 'sql' as const, summary: undefined, issues: [], view, onViewChange }

  return (
    <>
      <OptionsBar
        checks={
          <>
            <CheckField label="Organizar antes de comparar" checked={state.organize} onChange={option('organize')} />
            <CheckField label="Ignorar maiúsculas" checked={state.ignoreCase} onChange={option('ignoreCase')} />
            <CheckField label="Só as mudanças" checked={state.onlyChanges} onChange={option('onlyChanges')} />
          </>
        }
      >
        <p className={styles.legend}>
          <span className={styles.removed}>- só no A</span>
          <span className={styles.added}>+ só no B</span>
        </p>
      </OptionsBar>
      <div className={styles.compare}>
        <div className={styles.row}>
          <InputPanel guide={GUIDES.a} value={state.a} onChange={(a) => onChange({ a })} {...shared} />
          <InputPanel guide={GUIDES.b} value={state.b} onChange={(b) => onChange({ b })} {...shared} />
        </div>
        <OutputPanel
          title="Diferenças"
          description={
            state.organize
              ? 'Os dois SQLs organizados do mesmo jeito: espaços e quebras de linha não contam.'
              : 'Linha a linha, como foram colados. Espaços nas pontas não contam.'
          }
          editorLabel="Diferenças entre os SQLs"
          text={result.text}
          language="sql"
          empty={{ icon: 'diff', title: 'As diferenças aparecem aqui', text: 'Cole os dois SQLs.' }}
          fileName="diferencas.txt"
          noun="diferenças"
          isCopyPrimary={false}
          stats={result.stats}
          marks={marks}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: () => {} }]} />
    </>
  )
}
