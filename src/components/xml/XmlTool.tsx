import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import appStyles from '../../App.module.css'
import { getInputGuide } from '../../core/modes'
import type { Settings } from '../../core/settings'
import { findXmlKeys } from '../../core/nfe/xmlKey'
import { splitLines } from '../../core/text'
import type { InputSummary, Issue } from '../../core/types'
import { childElements, type XmlElement } from '../../core/xml/parseXml'
import type { EditorView } from '../../hooks/useLayout'
import { useXmlCheck, type XmlCheck } from '../../hooks/useXmlCheck'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { XmlKeyArea } from '../nfe/XmlKeyArea'
import { ResultSummary, type IssueSource, type SummaryState } from '../summary/ResultSummary'
import { Button } from '../ui/Button'

interface XmlToolProps {
  settings: Settings
  summary: SummaryState
  input: string
  onChange: (input: string) => void
  /** Comparação da chave de acesso, aberta ou recolhida. */
  keyArea: SummaryState
  onAnalyzeKey: (index: number) => void
  onOpenDanfe: (invoice: number) => void
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  outputView: EditorView
  onOutputViewChange: (changes: Partial<EditorView>) => void
}

const NO_ISSUES: Issue[] = []

/** Ferramenta "Validar XML": formata, confere o esquema da NF-e e as regras da SEFAZ. */
export function XmlTool({
  settings,
  summary,
  input,
  onChange,
  keyArea,
  onAnalyzeKey,
  onOpenDanfe,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: XmlToolProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const outputRef = useRef<CodeEditorHandle>(null)
  const [isCompact, setIsCompact] = useState(false)

  const { indent, useTabs, checkRules } = settings.xml
  const indentText = useTabs ? '\t' : ' '.repeat(indent)
  const check = useXmlCheck(useDeferredValue(input), indentText, checkRules)

  const reading = 'reading' in check ? check.reading : null
  const malformed = check.status === 'malformed' ? check.result.issue : null
  const text = reading ? (isCompact ? reading.compact : reading.formatted.text) : ''

  const keys = useMemo(() => (reading ? findXmlKeys(reading.root, reading.invoices) : []), [reading])

  const marks = useMemo(() => {
    const issues = check.status === 'done' ? allIssues(check) : []
    const linesOf = (level: Issue['level']) =>
      issues.filter((issue) => issue.level === level).flatMap((issue) => issue.lines ?? [])
    return isCompact ? { invalid: [], warning: [] } : { invalid: linesOf('error'), warning: linesOf('warning') }
  }, [check, isCompact])

  /** Vai à linha do formatado e seleciona o mesmo trecho no original, onde se corrige. */
  const goToLine = (line: number) => {
    flushSync(() => setIsCompact(false)) // as linhas são as do texto indentado
    outputRef.current?.goToLine(line)
    const element = reading?.formatted.elements.get(line)
    if (element) inputRef.current?.select(...selectionOf(element))
  }

  return (
    <>
      <div className={appStyles.editors} data-mode="xml">
        <InputPanel
          ref={inputRef}
          guide={getInputGuide(settings)}
          value={input}
          onChange={onChange}
          summary={summarize(check, input)}
          issues={NO_ISSUES}
          language="xml"
          tab="indent"
          indent={indentText}
          accept=".xml,.txt,text/xml,application/xml"
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          ref={outputRef}
          title="XML formatado"
          description="Ctrl+Enter também copia."
          editorLabel="XML formatado"
          text={text}
          language="xml"
          empty={
            malformed
              ? {
                  icon: 'warning',
                  tone: 'error',
                  title: 'Não dá para formatar um XML mal escrito',
                  text: 'Veja o motivo em Conferência, abaixo.',
                }
              : { icon: 'fileCheck', title: 'O XML organizado aparece aqui assim que você colar o original' }
          }
          fileName="formatado.xml"
          noun="XML"
          actions={
            <Button variant="outline" disabled={!reading} onClick={() => setIsCompact(!isCompact)}>
              {isCompact ? 'Ver indentado' : 'Ver em uma linha'}
            </Button>
          }
          stats={reading?.stats ?? []}
          marks={marks}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      {keys.length > 0 && (
        <XmlKeyArea keys={keys} {...keyArea} onAnalyze={onAnalyzeKey} onOpenDanfe={onOpenDanfe} />
      )}
      <ResultSummary
        {...summary}
        size="large"
        sources={groupIssues(check).map((group) => ({
          ...group,
          // O erro de escrita aponta para o original; os demais, para o formatado.
          onSelectLine: (line) => (malformed ? inputRef.current?.goToLine(line) : goToLine(line)),
        }))}
      />
    </>
  )
}

type DoneCheck = Extract<XmlCheck, { status: 'done' }>

const allIssues = ({ report }: DoneCheck) => [
  ...report.issues,
  ...report.invoices.flatMap(({ issues }) => issues),
]

/** Avisos na ordem em que aparecem, com o número da nota quando há mais de uma. */
function groupIssues(check: XmlCheck): Omit<IssueSource, 'onSelectLine'>[] {
  switch (check.status) {
    case 'empty':
      return []
    case 'malformed':
      return [{ issues: [check.result.issue] }]
    case 'checking':
      return [{ issues: [{ level: 'info', message: 'Conferindo o XML...' }] }]
    case 'failed':
      return [
        {
          issues: [
            {
              level: 'error',
              message: 'O XML foi formatado, mas não consegui carregar o validador. Recarregue a página e cole de novo.',
            },
          ],
        },
      ]
    case 'done': {
      const { issues: general, invoices } = check.report
      const isLot = invoices.length > 1
      return [
        ...invoices.map(({ label, issues }) => ({ label: isLot ? label : undefined, issues })),
        { issues: general },
      ]
    }
  }
}

/** Totais da faixa abaixo do XML colado. */
function summarize(check: XmlCheck, input: string): InputSummary | undefined {
  if (check.status === 'empty') return undefined
  const base = { items: splitLines(input).length, noun: ['linha', 'linhas'] as [string, string], duplicates: null }
  if (check.status === 'malformed') {
    return { ...base, invalid: 1, invalidLines: check.result.issue.lines ?? [], invalidNoun: ERROR_NOUN }
  }
  // Os demais erros apontam para o XML formatado: o original costuma ter uma linha só.
  const errors = check.status === 'done' ? allIssues(check).filter(({ level }) => level === 'error') : []
  return { ...base, invalid: errors.length, invalidLines: [], invalidNoun: ERROR_NOUN }
}

const ERROR_NOUN: [string, string] = ['erro', 'erros']

/** Um campo é selecionado inteiro; um grupo, só o nome, para não marcar a nota toda. */
function selectionOf(element: XmlElement): [from: number, to: number] {
  const isGroup = childElements(element).length > 0
  return [element.start, isGroup ? element.start + element.name.length + 1 : element.end]
}
