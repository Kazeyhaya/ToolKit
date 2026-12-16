import { useMemo } from 'react'
import { useCopy } from '../../hooks/useCopy'
import { CodeEditor } from '../editor/CodeEditor'
import { CopyButton } from '../editor/CopyButton'
import { Panel } from '../ui/Panel'

interface CompareResultProps {
  title: string
  codes: string[]
  format: (codes: string[]) => string
}

/** Um dos três resultados da comparação, com a quantidade e o botão de copiar. */
export function CompareResult({ title, codes, format }: CompareResultProps) {
  const { status, copy } = useCopy()
  const text = useMemo(() => format(codes), [codes, format])
  return (
    <Panel
      title={title}
      count={codes.length}
      actions={
        <CopyButton
          label="Copiar"
          variant="outline"
          status={status}
          disabled={!text}
          onCopy={() => void copy(text)}
        />
      }
    >
      <CodeEditor label={title} value={text} language="data" placeholder="Nenhum código" />
    </Panel>
  )
}
