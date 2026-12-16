import { useState } from 'react'
import type { GenerationResult } from '../../core/types'
import type { EditorView } from '../../hooks/useLayout'
import { Button } from '../ui/Button'
import { OutputPanel } from './OutputPanel'

interface SqlOutputPanelProps {
  result: GenerationResult
  fileName: string
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
}

/** SQL gerado. No UPDATE, alterna com o SELECT que mostra as linhas afetadas. */
export function SqlOutputPanel({ result, fileName, view, onViewChange }: SqlOutputPanelProps) {
  const [wantsPreview, setWantsPreview] = useState(false)
  const { previewSql, blocked } = result
  const isPreview = wantsPreview && Boolean(previewSql)
  const sql = isPreview ? (previewSql ?? '') : result.sql

  return (
    <OutputPanel
      title={isPreview ? 'SELECT de conferência' : 'SQL pronto'}
      description={
        isPreview
          ? 'Mostra as linhas que o UPDATE alteraria, com o valor atual. Execute antes do UPDATE.'
          : 'Ctrl+Enter também copia.'
      }
      editorLabel="SQL gerado"
      text={sql}
      language="sql"
      empty={
        result.issues.length
          ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o motivo em Conferência, abaixo.' }
          : { icon: 'code', title: 'O SQL aparece aqui assim que você colar os dados' }
      }
      fileName={isPreview ? 'conferencia.sql' : fileName}
      noun="SQL"
      actions={
        previewSql && (
          <Button variant="outline" onClick={() => setWantsPreview(!isPreview)}>
            {isPreview ? 'Voltar ao UPDATE' : 'Gerar SELECT de conferência'}
          </Button>
        )
      }
      stats={sql && !isPreview ? result.stats : []}
      blocked={blocked}
      view={view}
      onViewChange={onViewChange}
    />
  )
}
