import { useDeferredValue, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { indexRows, searchRows, type Grid } from '../../core/grid'
import { plural } from '../../core/text'
import { useCopy } from '../../hooks/useCopy'
import type { EditorView } from '../../hooks/useLayout'
import { downloadText } from '../../utils/files'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import type { IconName } from '../ui/Icon'
import { Panel } from '../ui/Panel'
import { CodeEditor, type CodeEditorHandle } from './CodeEditor'
import type { EditorLanguage } from './codemirror/language'
import type { LineMarks } from './codemirror/lineMarks'
import { CopyButton } from './CopyButton'
import { DataGrid } from './DataGrid'
import { EditorTools } from './EditorTools'
import { GridSearch, GridSwitch } from './GridTools'
import styles from './OutputPanel.module.css'

interface OutputPanelProps {
  title: string
  description: string
  /** Nome do editor para leitores de tela. */
  editorLabel: string
  text: string
  /** Com ele, o resultado pode ser editado. */
  onTextChange?: (text: string) => void
  language: EditorLanguage
  /** Quando o texto é uma tabela: mostra em grade, com a opção de ver o texto. */
  grid?: Grid
  /** A grade tem as cores do arquivo .xlsx, e não só os dados. */
  isSheet?: boolean
  /** Mostrado enquanto não há resultado. */
  empty: { icon: IconName; title: string; tone?: 'error'; text?: string }
  fileName: string
  /** Conteúdo do arquivo, quando não é igual ao que aparece: a tabela é copiada com Tab e baixada como CSV. */
  getFileText?: () => string
  /** No lugar do download comum, quando o arquivo não é de texto. */
  onDownload?: () => void
  /** Nome do que é copiado, ex.: "SQL". */
  noun: string
  /** Copiar é a ação principal. Falso quando o painel tem outra, como Executar. */
  isCopyPrimary?: boolean
  /** Ctrl+Enter copia este painel. Só um por tela pode ter o atalho. */
  hasShortcut?: boolean
  /** Botões antes de "Baixar" e "Copiar". */
  actions?: ReactNode
  stats: string[]
  /** Motivo que impede copiar e baixar. */
  blocked?: string
  marks?: LineMarks
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  ref?: Ref<CodeEditorHandle>
}

/** Resultado de uma ferramenta, pronto para copiar (Ctrl+Enter) ou baixar. */
export function OutputPanel({
  title,
  description,
  editorLabel,
  text,
  onTextChange,
  language,
  grid,
  isSheet,
  empty,
  fileName,
  getFileText,
  onDownload,
  noun,
  isCopyPrimary = true,
  hasShortcut = true,
  actions,
  stats,
  blocked,
  marks,
  view,
  onViewChange,
  ref,
}: OutputPanelProps) {
  const editorRef = useRef<CodeEditorHandle>(null)
  useImperativeHandle(ref, () => editorRef.current!)
  const { status, copy } = useCopy()
  const canExport = Boolean(text) && !blocked

  const hasGrid = Boolean(grid && text)
  const showsGrid = hasGrid && view.grid
  const [isExpanded, setExpanded] = useState(false)
  const [search, setSearch] = useState('')
  const searched = useDeferredValue(search)
  const isSearching = showsGrid && Boolean(searched.trim())
  // Preparar a busca é o que demora em tabelas grandes: uma vez só, e não a cada letra.
  const index = useMemo(() => (grid && isSearching ? indexRows(grid) : null), [grid, isSearching])
  const found = useMemo(() => index && searchRows(index, searched), [index, searched])
  const searchRef = useRef<HTMLInputElement>(null)

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (hasShortcut && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      if (canExport) void copy(text)
    }
    if (event.key === 'Escape' && !event.defaultPrevented) setExpanded(false)
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  return (
    <Panel
      title={title}
      description={description}
      isExpanded={isExpanded && hasGrid}
      actions={
        <>
          {actions}
          <Button
            compact
            icon="download"
            disabled={!canExport}
            onClick={onDownload ?? (() => downloadText(getFileText?.() ?? text, fileName))}
          >
            {`Baixar ${fileName.slice(fileName.lastIndexOf('.'))}`}
          </Button>
          <CopyButton
            label={`Copiar ${noun}`}
            status={status}
            disabled={!canExport}
            variant={isCopyPrimary ? 'primary' : 'outline'}
            onCopy={() => void copy(text)}
          />
        </>
      }
      footer={
        <>
          {blocked ? (
            <p className={styles.blocked} role="status">
              {blocked}
            </p>
          ) : (
            <p className={styles.stats} role={found ? 'status' : undefined}>
              {found && grid
                ? `${found.length.toLocaleString('pt-BR')} de ${plural(grid.rows.length, 'linha', 'linhas')}`
                : stats.join(' · ')}
            </p>
          )}
          {showsGrid ? (
            <GridSearch ref={searchRef} value={search} onChange={setSearch} />
          ) : (
            <EditorTools view={view} onViewChange={onViewChange} onSearch={() => editorRef.current?.openSearch()} />
          )}
          {hasGrid && (
            <GridSwitch
              isGrid={view.grid}
              onChange={(isGrid) => onViewChange({ grid: isGrid })}
              isExpanded={isExpanded}
              onExpand={setExpanded}
            />
          )}
        </>
      }
    >
      {showsGrid ? (
        <DataGrid
          label={editorLabel}
          grid={grid!}
          found={found}
          invalid={marks?.invalid}
          isSheet={isSheet}
          onSearch={() => searchRef.current?.focus()}
        />
      ) : text ? (
        <CodeEditor
          ref={editorRef}
          label={editorLabel}
          value={text}
          onChange={onTextChange}
          language={language}
          wrap={view.wrap}
          minimap={view.minimap}
          marks={marks}
        />
      ) : (
        <div className={styles.empty}>
          <EmptyState icon={empty.icon} title={empty.title} tone={empty.tone}>
            {empty.text}
          </EmptyState>
        </div>
      )}
    </Panel>
  )
}
