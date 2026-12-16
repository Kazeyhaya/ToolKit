import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import { KEY_LIST_GUIDE } from '../../core/modes'
import { formatKeys, type KeyListOptions } from '../../core/nfe/extractKeys'
import type { EditorView } from '../../hooks/useLayout'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary, type SummaryState } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import styles from './KeyFormatter.module.css'

interface KeyFormatterProps extends KeyListOptions {
  text: string
  onChange: (changes: Partial<KeyListOptions> & { list?: string }) => void
  onAnalyze: (key: string) => void
  summary: SummaryState
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  outputView: EditorView
  onOutputViewChange: (changes: Partial<EditorView>) => void
}

/** Tira espaços e pontuação das chaves coladas e devolve uma por linha. */
export function KeyFormatter({
  text,
  dedupe,
  onlyValid,
  onChange,
  onAnalyze,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: KeyFormatterProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const pasted = useDeferredValue(text)
  const result = useMemo(() => formatKeys(pasted, { dedupe, onlyValid }), [pasted, dedupe, onlyValid])
  const marks = useMemo(() => ({ invalid: result.invalidLines, warning: [] }), [result])
  const isSingle = result.text !== '' && !result.text.includes('\n')

  return (
    <>
      <div className={appStyles.editors} data-mode="nfe">
        <InputPanel
          ref={inputRef}
          guide={KEY_LIST_GUIDE}
          value={text}
          onChange={(list) => onChange({ list })}
          summary={result.summary}
          issues={result.issues}
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title="Chaves normalizadas"
          description="Uma por linha, com 44 dígitos. As destacadas não são válidas."
          editorLabel="Chaves normalizadas"
          text={result.text}
          language="data"
          empty={{ icon: 'key', title: 'As chaves prontas para usar aparecem aqui' }}
          fileName="chaves.txt"
          noun={isSingle ? 'chave' : 'todas'}
          actions={
            <>
              <div className={styles.options}>
                <CheckField label="Remover repetidas" checked={dedupe} onChange={(next) => onChange({ dedupe: next })} />
                <CheckField label="Só as válidas" checked={onlyValid} onChange={(next) => onChange({ onlyValid: next })} />
              </div>
              {isSingle && (
                <Button variant="outline" onClick={() => onAnalyze(result.text)}>
                  Analisar
                </Button>
              )}
            </>
          }
          stats={result.stats}
          marks={marks}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      <ResultSummary
        {...summary}
        sources={[{ issues: result.issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]}
      />
    </>
  )
}
