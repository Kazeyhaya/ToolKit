import { useDeferredValue, useMemo, useRef } from 'react'
import { compareLists, formatComparison } from '../../core/compare'
import type { Settings } from '../../core/settings'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { ResultSummary } from '../summary/ResultSummary'
import { ComparePanels, type ListPair } from './ComparePanels'

interface ListComparisonProps extends Pick<EditorToolProps, 'summary' | 'view' | 'onViewChange'> {
  settings: Settings
  lists: ListPair
  onChange: (changes: Partial<ListPair>) => void
}

/** Duas listas coladas: o que está só em uma e o que está nas duas. */
export function ListComparison({ settings, summary, lists, onChange, view, onViewChange }: ListComparisonProps) {
  const aRef = useRef<CodeEditorHandle>(null)
  const bRef = useRef<CodeEditorHandle>(null)
  const deferred = useDeferredValue(lists)
  const comparison = useMemo(() => compareLists(deferred.a, deferred.b, settings), [deferred, settings])
  const format = useMemo(() => (codes: string[]) => formatComparison(codes, settings), [settings])

  return (
    <>
      <ComparePanels
        lists={lists}
        onChange={onChange}
        comparison={comparison}
        format={format}
        view={view}
        onViewChange={onViewChange}
        aRef={aRef}
        bRef={bRef}
      />
      <ResultSummary
        {...summary}
        sources={[
          { label: 'Lista A', issues: comparison.a.issues, onSelectLine: (line) => aRef.current?.goToLine(line) },
          { label: 'Lista B', issues: comparison.b.issues, onSelectLine: (line) => bRef.current?.goToLine(line) },
        ]}
      />
    </>
  )
}
