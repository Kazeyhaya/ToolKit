import { useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import type { InputGuide } from '../../core/modes'
import type { InputSummary, Issue } from '../../core/types'
import type { EditorView } from '../../hooks/useLayout'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { CodeEditor, type CodeEditorHandle } from './CodeEditor'
import type { EditorLanguage } from './codemirror/language'
import type { TabBehavior } from './codemirror/setup'
import { EditorTools } from './EditorTools'
import { FileButton } from './FileButton'
import { InputStatus } from './InputStatus'

interface InputPanelProps {
  guide: InputGuide
  value: string
  onChange: (value: string) => void
  summary: InputSummary | undefined
  issues: Issue[]
  language?: EditorLanguage
  tab?: TabBehavior
  indent?: string
  /** Tipos de arquivo aceitos em "Abrir arquivo". */
  accept?: string
  /** Ao abrir um arquivo. Sem isto, só o conteúdo importa. */
  onOpenFile?: (text: string, fileName: string) => void
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  ref?: Ref<CodeEditorHandle>
}

/** Onde os dados são colados ou carregados de um arquivo. */
export function InputPanel({
  guide,
  value,
  onChange,
  summary,
  issues,
  language = 'data',
  tab,
  indent,
  accept,
  onOpenFile,
  view,
  onViewChange,
  ref,
}: InputPanelProps) {
  const editorRef = useRef<CodeEditorHandle>(null)
  useImperativeHandle(ref, () => editorRef.current!)

  const marks = useMemo(
    () => ({
      invalid: summary?.invalidLines ?? [],
      warning: issues.filter((issue) => issue.level === 'warning').flatMap((issue) => issue.lines ?? []),
    }),
    [summary, issues],
  )

  return (
    <Panel
      title={guide.title}
      description={guide.description}
      actions={
        <>
          {!value && <Button onClick={() => onChange(guide.example)}>Usar exemplo</Button>}
          <FileButton compact accept={accept} onLoad={onOpenFile ?? onChange} />
          {value && (
            <Button
              compact
              icon="clear"
              onClick={() => {
                editorRef.current?.goToLine(1) // o botão some: o cursor fica pronto para colar de novo
                onChange('')
              }}
            >
              Limpar
            </Button>
          )}
        </>
      }
      footer={
        <>
          <InputStatus summary={summary} onSelectLine={(line) => editorRef.current?.goToLine(line)} />
          <EditorTools view={view} onViewChange={onViewChange} onSearch={() => editorRef.current?.openSearch()} />
        </>
      }
    >
      <CodeEditor
        ref={editorRef}
        label={guide.title}
        value={value}
        onChange={onChange}
        language={language}
        tab={tab}
        indent={indent}
        placeholder={guide.placeholder ?? guide.example}
        wrap={view.wrap}
        minimap={view.minimap}
        marks={marks}
      />
    </Panel>
  )
}
