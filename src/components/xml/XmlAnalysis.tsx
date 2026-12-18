import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { plural } from '../../core/text'
import type { Issue } from '../../core/types'
import { MAX_MATCHES, searchXml, type XmlSearchScope } from '../../core/xml/searchXml'
import { CodeEditor, type CodeEditorHandle } from '../editor/CodeEditor'
import type { LineMarks, LineNote } from '../editor/codemirror/lineMarks'
import { Button } from '../ui/Button'
import { Icon, type IconName } from '../ui/Icon'
import { Panel } from '../ui/Panel'
import { SegmentedControl } from '../ui/SegmentedControl'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import styles from './XmlAnalysis.module.css'

/** Avisos de uma nota, com as linhas já no texto mostrado. */
export interface AnalysisGroup {
  label?: string
  issues: Issue[]
}

interface XmlAnalysisProps {
  text: string
  onEdit: (text: string) => void
  marks: LineMarks
  groups: AnalysisGroup[]
  /** Onde o campo da linha fica na nota, ex.: "infNFe › det 3 › prod › vOutro". */
  pathAt: (line: number) => string
  stats: string[]
  /** O texto mostrado é o editado, ainda sem formatar. */
  isEditing: boolean
  onReformat?: () => void
  onClose: () => void
}

const SCOPES: { value: XmlSearchScope; label: string }[] = [
  { value: 'all', label: 'Tudo' },
  { value: 'names', label: 'Nomes dos campos' },
  { value: 'values', label: 'Valores' },
]

type SideTab = 'issues' | 'search'

const ICONS: Record<Issue['level'], IconName> = { error: 'error', warning: 'warning', info: 'info', success: 'success' }

/** Só os níveis que valem uma mensagem dentro do XML. */
const isNoted = (level: Issue['level']): level is LineNote['level'] => level !== 'success'

/** Busca que acompanha o texto: sem as linhas repetidas, uma entrada por linha. */
function linesOf(matches: { line: number }[]): { line: number; index: number; count: number }[] {
  const lines: { line: number; index: number; count: number }[] = []
  matches.forEach(({ line }, index) => {
    const last = lines.at(-1)
    if (last?.line === line) last.count++
    else lines.push({ line, index, count: 1 })
  })
  return lines
}

/** Mais que isso na lista lateral pesa e não ajuda: a busca continua com Próxima. */
const MAX_LISTED = 500

/** O XML inteiro em tela cheia, com os avisos dentro do texto, busca e ida direta a uma linha. */
export function XmlAnalysis({
  text,
  onEdit,
  marks,
  groups,
  pathAt,
  stats,
  isEditing,
  onReformat,
  onClose,
}: XmlAnalysisProps) {
  const editorRef = useRef<CodeEditorHandle>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<XmlSearchScope>('all')
  const [position, setPosition] = useState(0)
  const [lineText, setLineText] = useState('')
  const [cursor, setCursor] = useState(1)
  const [tab, setTab] = useState<SideTab>('issues')

  const searched = useDeferredValue(query)
  const matches = useMemo(() => searchXml(text, searched, scope), [text, searched, scope])
  const lines = useMemo(() => text.split('\n'), [text])
  const current = matches[Math.min(position, matches.length - 1)]

  const notes = useMemo(
    () =>
      groups.flatMap(({ label, issues }) =>
        issues.flatMap(({ level, message, lines: issueLines = [] }) =>
          isNoted(level) ? issueLines.map((line) => ({ line, level, text: label ? `${label}: ${message}` : message })) : [],
        ),
      ),
    [groups],
  )
  const editorMarks = useMemo<LineMarks>(
    () => ({
      ...marks,
      notes,
      found: matches.map(({ from, to }) => [from, to]),
      current: current && [current.from, current.to],
    }),
    [marks, notes, matches, current],
  )

  const counts = useMemo(() => {
    const all = groups.flatMap(({ issues }) => issues)
    return { errors: all.filter(({ level }) => level === 'error').length, warnings: all.filter(({ level }) => level === 'warning').length }
  }, [groups])

  const goToMatch = (index: number) => {
    if (!matches.length) return
    const next = (index + matches.length) % matches.length
    setPosition(next)
    editorRef.current?.select(matches[next].from, matches[next].to)
  }

  const goToLine = (line: number) => editorRef.current?.goToLine(Math.min(Math.max(1, line), lines.length))

  const changeQuery = (value: string) => {
    setQuery(value)
    setPosition(0)
    if (value.trim()) setTab('search')
  }

  const handleSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    goToMatch(position + (event.shiftKey ? -1 : 1))
  }

  const handleLineKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const line = Number.parseInt(lineText, 10)
    if (line > 0) goToLine(line)
  }

  // Ao procurar outra coisa, o editor já mostra o primeiro resultado. Editar o texto não mexe na rolagem.
  const showFirst = useEffectEvent(() => {
    if (matches[0]) editorRef.current?.select(matches[0].from, matches[0].to)
  })
  useEffect(() => showFirst(), [searched, scope])

  // Esc fecha; Ctrl+F procura aqui, e não na busca do editor, que não lista os resultados.
  const handleKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault()
      event.stopPropagation()
      searchRef.current?.focus()
      searchRef.current?.select()
    } else if (event.key === 'Escape' && !event.defaultPrevented) onClose()
  })

  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => handleKey(event)
    document.addEventListener('keydown', listener, true)
    searchRef.current?.focus()
    return () => document.removeEventListener('keydown', listener, true)
  }, [])

  const found = searched.trim()
    ? matches.length
      ? `${(Math.min(position, matches.length - 1) + 1).toLocaleString('pt-BR')} de ${matches.length.toLocaleString('pt-BR')}${matches.length >= MAX_MATCHES ? '+' : ''}`
      : 'Nada encontrado'
    : ''

  const path = pathAt(cursor)

  return (
    <Panel
      title="Análise do XML"
      description={
        isEditing
          ? 'Editando: o XML original recebe as mesmas alterações. Alterar uma nota assinada invalida a assinatura.'
          : 'O XML inteiro, com os avisos da Conferência embaixo de cada linha. Dá para alterar aqui mesmo.'
      }
      isExpanded
      actions={
        <>
          {onReformat && (
            <Button variant="outline" icon="code" onClick={onReformat}>
              Formatar
            </Button>
          )}
          <Button variant="outline" icon="minimize" onClick={onClose}>
            Fechar (Esc)
          </Button>
        </>
      }
      footer={
        <p className={styles.status}>
          <span>{`Linha ${cursor.toLocaleString('pt-BR')}`}</span>
          {path && <span className={styles.path}>{path}</span>}
          <span className={styles.stats}>{stats.join(' · ')}</span>
        </p>
      }
    >
      <div className={styles.layout}>
        <div className={styles.main}>
          <div className={styles.toolbar}>
            <div className={styles.query}>
              <TextField
                ref={searchRef}
                label="Procurar no XML"
                placeholder="Ex.: vOutro, 2.22, 1701"
                value={query}
                onChange={changeQuery}
                onKeyDown={handleSearchKey}
              />
            </div>
            <div className={styles.scope}>
              <SelectField label="Procurar em" value={scope} options={SCOPES} onChange={setScope} />
            </div>
            <div className={styles.navigation}>
              <span className={styles.found} role="status">
                {found}
              </span>
              <Button iconOnly icon="chevron" className={styles.up} disabled={!matches.length} onClick={() => goToMatch(position - 1)}>
                Anterior (Shift+Enter)
              </Button>
              <Button iconOnly icon="chevron" disabled={!matches.length} onClick={() => goToMatch(position + 1)}>
                Próxima (Enter)
              </Button>
            </div>
            <div className={styles.line}>
              <TextField
                label="Ir para a linha"
                placeholder={`1 a ${lines.length.toLocaleString('pt-BR')}`}
                value={lineText}
                onChange={(value) => setLineText(value.replace(/\D/g, ''))}
                onKeyDown={handleLineKey}
              />
            </div>
          </div>
          <div className={styles.editor}>
            <CodeEditor
              ref={editorRef}
              label="XML em análise"
              value={text}
              onChange={onEdit}
              language="xml"
              marks={editorMarks}
              onCursorLine={setCursor}
            />
          </div>
        </div>

        <aside className={styles.side} aria-label="Avisos e resultados">
          <div className={styles.tabs}>
            <SegmentedControl<SideTab>
              label="Lista ao lado"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'issues', label: `Conferência (${counts.errors + counts.warnings})` },
                { value: 'search', label: `Busca (${matches.length.toLocaleString('pt-BR')})` },
              ]}
            />
          </div>
          {tab === 'issues' ? (
            <IssueList groups={groups} counts={counts} onSelectLine={goToLine} pathAt={pathAt} />
          ) : (
            <SearchList
              query={searched}
              lines={linesOf(matches)}
              text={lines}
              pathAt={pathAt}
              currentLine={current?.line}
              onSelect={goToMatch}
            />
          )}
        </aside>
      </div>
    </Panel>
  )
}

interface IssueListProps {
  groups: AnalysisGroup[]
  counts: { errors: number; warnings: number }
  pathAt: (line: number) => string
  onSelectLine: (line: number) => void
}

function IssueList({ groups, counts, pathAt, onSelectLine }: IssueListProps) {
  const filled = groups.filter(({ issues }) => issues.length)
  if (!filled.length) return <p className={styles.none}>Nenhum aviso na Conferência.</p>
  return (
    <div className={styles.list}>
      <p className={styles.summary}>
        {[plural(counts.errors, 'erro', 'erros'), plural(counts.warnings, 'ponto de atenção', 'pontos de atenção')].join(' · ')}
      </p>
      {filled.map(({ label, issues }, groupIndex) => (
        <section key={label ?? groupIndex} aria-label={label ?? 'Avisos'}>
          {label && <h3 className={styles.group}>{label}</h3>}
          <ul>
            {issues.map((issue, index) => (
              <li key={index} className={styles.issue} data-level={issue.level}>
                <Icon name={ICONS[issue.level]} />
                <div>
                  <p>{issue.message}</p>
                  {issue.lines?.map((line) => (
                    <button key={line} type="button" className={styles.lineLink} onClick={() => onSelectLine(line)}>
                      {`Linha ${line.toLocaleString('pt-BR')}`}
                      {pathAt(line) && <span>{pathAt(line)}</span>}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

interface SearchListProps {
  query: string
  lines: { line: number; index: number; count: number }[]
  text: string[]
  pathAt: (line: number) => string
  currentLine?: number
  onSelect: (index: number) => void
}

function SearchList({ query, lines, text, pathAt, currentLine, onSelect }: SearchListProps) {
  if (!query.trim()) return <p className={styles.none}>Escreva o que procurar: o nome de um campo, um valor ou parte dele.</p>
  if (!lines.length) return <p className={styles.none}>{`Nada encontrado com "${query.trim()}".`}</p>
  return (
    <div className={styles.list}>
      <p className={styles.summary}>
        {plural(lines.length, 'linha', 'linhas')}
        {lines.length > MAX_LISTED && `: mostrando as primeiras ${MAX_LISTED}`}
      </p>
      <ul>
        {lines.slice(0, MAX_LISTED).map(({ line, index, count }) => (
          <li key={line}>
            <button
              type="button"
              className={styles.result}
              aria-current={line === currentLine || undefined}
              onClick={() => onSelect(index)}
            >
              <span className={styles.number}>{line.toLocaleString('pt-BR')}</span>
              <span className={styles.snippet}>
                <code>{text[line - 1]?.trim().slice(0, 160)}</code>
                <span>
                  {pathAt(line)}
                  {count > 1 && ` · ${count} vezes`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
