import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import { readTabs } from '../../core/grid'
import type { InputGuide } from '../../core/modes'
import { checkNcmList, formatNcm, searchNcm, type NcmIndex } from '../../core/ncm/ncm'
import { tabsToCsv } from '../../core/table'
import { plural } from '../../core/text'
import { useNcm } from '../../hooks/useNcm'
import type { NcmState } from '../../hooks/useUtilityTools'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ToolTabs } from '../layout/ToolTabs'
import { ResultSummary } from '../summary/ResultSummary'
import { CheckField } from '../ui/CheckField'
import { CopyValue } from '../ui/CopyValue'
import { EmptyState } from '../ui/EmptyState'
import { OptionsBar } from '../ui/OptionsBar'
import { Panel } from '../ui/Panel'
import { TextField } from '../ui/TextField'
import styles from './NcmTool.module.css'

const PANEL_ID = 'consultar-ncm'

const TABS: { value: NcmState['tab']; label: string }[] = [
  { value: 'search', label: 'Procurar' },
  { value: 'list', label: 'Conferir lista' },
]

const GUIDE: InputGuide = {
  title: 'NCMs colados',
  description: 'Cole a coluna de NCM, com ou sem pontos. O código do produto pode vir junto, em outra coluna.',
  example: 'Produto\tNCM\n07349\t1006.30.21\n00389\t22029900\n00015\t2013000\n00016\t02013099\n00017\t0201',
  placeholder: '1006.30.21\n22029900\n02013000',
}

interface NcmToolProps extends EditorToolProps {
  state: NcmState
  onChange: (changes: Partial<NcmState>) => void
}

/** Ferramenta "Consultar NCM": procura na tabela vigente e confere listas de NCM. */
export function NcmTool({ state, onChange, ...panels }: NcmToolProps) {
  const load = useNcm()
  return (
    <>
      <ToolTabs label="Consultas de NCM" options={TABS} value={state.tab} panelId={PANEL_ID} onChange={(tab) => onChange({ tab })} />
      <div id={PANEL_ID} className={styles.content} role="tabpanel" aria-label={TABS.find(({ value }) => value === state.tab)?.label}>
        {load.name !== 'ready' ? (
          <Panel title="Tabela de NCM">
            <EmptyState
              icon={load.name === 'failed' ? 'error' : 'tag'}
              tone={load.name === 'failed' ? 'error' : 'normal'}
              title={load.name === 'failed' ? 'A tabela de NCM não carregou' : 'Carregando a tabela de NCM…'}
            >
              {load.name === 'failed' ? 'Confira a conexão e abra a ferramenta de novo.' : undefined}
            </EmptyState>
          </Panel>
        ) : state.tab === 'search' ? (
          <NcmSearch index={load.index} query={state.query} onQueryChange={(query) => onChange({ query })} />
        ) : (
          <NcmList index={load.index} state={state} onChange={onChange} {...panels} />
        )}
      </div>
    </>
  )
}

function NcmSearch({ index, query, onQueryChange }: { index: NcmIndex; query: string; onQueryChange: (query: string) => void }) {
  const deferred = useDeferredValue(query)
  const { entries, total } = useMemo(() => searchNcm(index, deferred), [index, deferred])
  const source = `Tabela vigente em ${index.table.date} (${index.table.act}).`

  return (
    <Panel
      title="Procurar NCM"
      count={deferred.trim() ? total : undefined}
      description={total > entries.length ? `Mostrando os primeiros ${entries.length}. Escreva mais para filtrar.` : source}
    >
      <div className={styles.search}>
        <TextField
          label="Código ou descrição"
          placeholder="ex.: 2202.99, arroz parboilizado, pastilha de freio"
          value={query}
          onChange={onQueryChange}
        />
      </div>
      {!deferred.trim() ? (
        <EmptyState icon="tag" title="Procure pelo código ou pela descrição">
          O começo do código traz o grupo inteiro. Palavras podem vir em qualquer ordem, com ou sem acento. {source}
        </EmptyState>
      ) : !entries.length ? (
        <EmptyState icon="search" title="Nenhum NCM encontrado">
          Tente menos palavras, ou o começo do código.
        </EmptyState>
      ) : (
        <ol className={styles.results}>
          {entries.map((entry) => (
            <li key={entry.code} className={styles.result}>
              <span className={styles.code}>{formatNcm(entry.code)}</span>
              <CopyValue label={`o NCM ${formatNcm(entry.code)}, sem pontos`} value={entry.code} />
              <span className={styles.path}>{entry.path}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

interface NcmListProps extends EditorToolProps {
  index: NcmIndex
  state: NcmState
  onChange: (changes: Partial<NcmState>) => void
}

function NcmList({ index, state, onChange, summary, view, onViewChange, outputView, onOutputViewChange }: NcmListProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const deferred = useDeferredValue(state.text)
  const result = useMemo(() => checkNcmList(index, deferred, state.onlyInvalid), [index, deferred, state.onlyInvalid])
  const marks = useMemo(() => ({ invalid: result.invalidLines, warning: [] }), [result])
  const grid = useMemo(() => (result.text ? readTabs(result.text, false) : undefined), [result])

  return (
    <>
      <OptionsBar
        checks={
          <CheckField label="Só os inválidos" checked={state.onlyInvalid} onChange={(onlyInvalid) => onChange({ onlyInvalid })} />
        }
      >
        <p className={styles.source}>
          Tabela vigente em {index.table.date}: {plural(index.entries.length, 'código', 'códigos')}.
        </p>
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={GUIDE}
          value={state.text}
          onChange={(text) => onChange({ text })}
          summary={result.summary}
          issues={result.issues}
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title="Resultado"
          description="O NCM, a situação e a descrição completa, para colar de volta no Excel."
          editorLabel="NCMs conferidos"
          text={result.text}
          grid={grid}
          language="data"
          empty={
            result.summary && !result.text
              ? { icon: 'tag', title: 'Nenhum NCM inválido', text: 'Desmarque "Só os inválidos" para ver todos.' }
              : { icon: 'tag', title: 'Os NCMs conferidos aparecem aqui' }
          }
          fileName="ncm-conferido.csv"
          getFileText={() => tabsToCsv(result.text)}
          noun="lista"
          stats={result.stats}
          marks={marks}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]} />
    </>
  )
}
