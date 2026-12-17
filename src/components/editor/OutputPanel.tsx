import { useEffect, useEffectEvent, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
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
import { EditorTools } from './EditorTools'
import styles from './OutputPanel.module.css'

interface OutputPanelProps {
  title: string
  description: string
  /** Nome do editor para leitores de tela. */
  editorLabel: string
  text: string
  language: EditorLanguage
  /** Mostrado enquanto não há resultado. */
  empty: { icon: IconName; title: string; tone?: 'error'; text?: string }
  fileName: string
  /** Conteúdo do arquivo, quando não é igual ao que aparece: a tabela é copiada com Tab e baixada como CSV. */
  getFileText?: () => string
  /** No lugar do download comum, quando o arquivo não é de texto. */
  onDownload?: () => void
  /** Nome do que é copiado, ex.: "SQL". */
  noun: string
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
  language,
  empty,
  fileName,
  getFileText,
  onDownload,
  noun,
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

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      if (canExport) void copy(text)
    }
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
          <CopyButton label={`Copiar ${noun}`} status={status} disabled={!canExport} onCopy={() => void copy(text)} />
        </>
      }
      footer={
        <>
          {blocked ? (
            <p className={styles.blocked} role="status">
              {blocked}
            </p>
          ) : (
            <p className={styles.stats}>{stats.join(' · ')}</p>
          )}
          <EditorTools view={view} onViewChange={onViewChange} onSearch={() => editorRef.current?.openSearch()} />
        </>
      }
    >
      {text ? (
        <CodeEditor
          ref={editorRef}
          label={editorLabel}
          value={text}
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
