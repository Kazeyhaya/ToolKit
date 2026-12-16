import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { GenerationResult } from '../../core/types'
import { useCopy } from '../../hooks/useCopy'
import type { EditorView } from '../../hooks/useLayout'
import { downloadText } from '../../utils/files'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { CodeEditor, type CodeEditorHandle } from './CodeEditor'
import { CopyButton } from './CopyButton'
import { EditorTools } from './EditorTools'
import styles from './OutputPanel.module.css'

interface OutputPanelProps {
  result: GenerationResult
  fileName: string
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
}

/** SQL gerado, pronto para copiar (Ctrl+Enter) ou baixar. */
export function OutputPanel({ result, fileName, view, onViewChange }: OutputPanelProps) {
  const editorRef = useRef<CodeEditorHandle>(null)
  const { status, copy } = useCopy()
  const [wantsPreview, setWantsPreview] = useState(false)

  const { previewSql, blocked } = result
  const isPreview = wantsPreview && Boolean(previewSql)
  const sql = isPreview ? (previewSql ?? '') : result.sql
  const canExport = Boolean(sql) && !blocked

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      if (canExport) void copy(sql)
    }
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  return (
    <Panel
      title={isPreview ? 'SELECT de conferência' : 'SQL pronto'}
      description={
        isPreview
          ? 'Mostra as linhas que o UPDATE alteraria, com o valor atual. Execute antes do UPDATE.'
          : 'Ctrl+Enter copia de qualquer lugar da tela.'
      }
      actions={
        <>
          {previewSql && (
            <Button variant="outline" onClick={() => setWantsPreview(!isPreview)}>
              {isPreview ? 'Voltar ao UPDATE' : 'Gerar SELECT de conferência'}
            </Button>
          )}
          <Button
            icon="download"
            disabled={!canExport}
            onClick={() => downloadText(sql, isPreview ? 'conferencia.sql' : fileName)}
          >
            Baixar .sql
          </Button>
          <CopyButton label="Copiar SQL" status={status} disabled={!canExport} onCopy={() => void copy(sql)} />
        </>
      }
      footer={
        <>
          {blocked ? (
            <p className={styles.blocked} role="status">
              {blocked}
            </p>
          ) : (
            <p className={styles.stats}>{sql && !isPreview ? result.stats.join(' · ') : ''}</p>
          )}
          <EditorTools view={view} onViewChange={onViewChange} onSearch={() => editorRef.current?.openSearch()} />
        </>
      }
    >
      <CodeEditor
        ref={editorRef}
        label="SQL gerado"
        value={sql}
        language="sql"
        placeholder={
          result.issues.length
            ? 'Nada foi gerado. Veja o motivo em Conferência, abaixo.'
            : 'O SQL aparece aqui assim que você colar os dados.'
        }
        wrap={view.wrap}
        minimap={view.minimap}
      />
    </Panel>
  )
}
