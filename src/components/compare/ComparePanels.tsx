import type { Ref } from 'react'
import type { Comparison } from '../../core/compare'
import { COMPARE_GUIDES } from '../../core/modes'
import type { EditorView } from '../../hooks/useLayout'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import { InputPanel } from '../editor/InputPanel'
import styles from './ComparePanels.module.css'
import { CompareResult } from './CompareResult'

export interface ListPair {
  a: string
  b: string
}

interface ComparePanelsProps {
  lists: ListPair
  onChange: (changes: Partial<ListPair>) => void
  comparison: Comparison
  /** Transforma os códigos no texto mostrado e copiado. */
  format: (codes: string[]) => string
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  aRef: Ref<CodeEditorHandle>
  bRef: Ref<CodeEditorHandle>
}

/** Duas listas em cima; embaixo, o que é só de A, de ambas e só de B. */
export function ComparePanels({
  lists,
  onChange,
  comparison,
  format,
  view,
  onViewChange,
  aRef,
  bRef,
}: ComparePanelsProps) {
  const shared = { view, onViewChange }
  return (
    <div className={styles.compare}>
      <div className={styles.row}>
        <InputPanel
          ref={aRef}
          guide={COMPARE_GUIDES.a}
          value={lists.a}
          onChange={(a) => onChange({ a })}
          summary={lists.a.trim() ? comparison.a.input : undefined}
          issues={comparison.a.issues}
          {...shared}
        />
        <InputPanel
          ref={bRef}
          guide={COMPARE_GUIDES.b}
          value={lists.b}
          onChange={(b) => onChange({ b })}
          summary={lists.b.trim() ? comparison.b.input : undefined}
          issues={comparison.b.issues}
          {...shared}
        />
      </div>
      <div className={styles.row}>
        <CompareResult title="Só em A" codes={comparison.onlyA} format={format} />
        <CompareResult title="Em ambas" codes={comparison.both} format={format} />
        <CompareResult title="Só em B" codes={comparison.onlyB} format={format} />
      </div>
    </div>
  )
}
