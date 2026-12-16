import { useEffect, useEffectEvent } from 'react'
import { useCopy, type CopyStatus } from '../../hooks/useCopy'
import { downloadText } from '../../utils/files'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { SqlViewer } from './SqlViewer'

const COPY_LABELS: Record<CopyStatus, string> = {
  idle: 'Copiar SQL',
  copied: 'Copiado',
  failed: 'Não foi possível copiar',
}

interface OutputPanelProps {
  sql: string
  fileName: string
}

/** SQL gerado, pronto para copiar (Ctrl+Enter) ou baixar. */
export function OutputPanel({ sql, fileName }: OutputPanelProps) {
  const { status, copy } = useCopy()

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      void copy(sql)
    }
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  return (
    <Panel
      title="SQL pronto"
      description="Ctrl+Enter copia de qualquer lugar da tela."
      actions={
        <>
          <Button icon="download" disabled={!sql} onClick={() => downloadText(sql, fileName)}>
            Baixar .sql
          </Button>
          <Button
            variant="primary"
            icon={status === 'copied' ? 'check' : 'copy'}
            disabled={!sql}
            aria-live="polite"
            onClick={() => void copy(sql)}
          >
            {COPY_LABELS[status]}
          </Button>
        </>
      }
    >
      <SqlViewer sql={sql} />
    </Panel>
  )
}
