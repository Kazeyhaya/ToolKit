import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import appStyles from '../../App.module.css'
import { getInputGuide } from '../../core/modes'
import type { Settings } from '../../core/settings'
import { findXmlKeys } from '../../core/nfe/xmlKey'
import { splitLines } from '../../core/text'
import type { InputSummary, Issue } from '../../core/types'
import { childElements, type XmlElement } from '../../core/xml/parseXml'
import { elementAt, sourceLines, xmlPath } from '../../core/xml/searchXml'
import type { EditorView } from '../../hooks/useLayout'
import { useXmlCheck, type XmlCheck } from '../../hooks/useXmlCheck'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { XmlKeyArea } from '../nfe/XmlKeyArea'
import { ResultSummary, type IssueSource, type SummaryState } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { XmlAnalysis } from './XmlAnalysis'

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
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  // O texto que veio de uma edição no formatado. Enquanto o original for ele, é ele que aparece,
  // como foi digitado: reformatar a cada tecla tiraria o cursor do lugar.
  const [edited, setEdited] = useState<string | null>(null)
  const isEditing = edited !== null && edited === input

  const { indent, useTabs, checkRules } = settings.xml
  const indentText = useTabs ? '\t' : ' '.repeat(indent)
  const check = useXmlCheck(useDeferredValue(input), indentText, checkRules)

  // Durante a edição, a conferência anterior continua na tela até a nova terminar: as marcas
  // acompanham o texto em vez de piscar a cada tecla.
  const [settled, setSettled] = useState(check)
  if (check !== settled && check.status !== 'checking') setSettled(check)
  const shown = isEditing && check.status === 'checking' ? settled : check

  const reading = 'reading' in check ? check.reading : null
  const malformed = check.status === 'malformed' ? check.result.issue : null
  const formattedText = reading ? (isCompact ? reading.compact : reading.formatted.text) : ''
  const text = isEditing ? input : formattedText

  const keys = useMemo(() => (reading ? findXmlKeys(reading.root, reading.invoices) : []), [reading])

  /** Linhas da conferência (no XML formatado) levadas ao texto que está na tela. */
  const layout = useMemo(() => {
    const shownReading = 'reading' in shown ? shown.reading : null
    if (!shownReading) return { toShown: (line: number) => line as number | undefined, byLine: new Map<number, XmlElement>() }
    const { formatted, source, root } = shownReading
    if (!isEditing) return { toShown: (line: number) => line as number | undefined, byLine: formatted.elements }
    const { byLine, lineOf } = sourceLines(source, root)
    return {
      toShown: (line: number) => {
        const element = formatted.elements.get(line)
        return element && lineOf.get(element)
      },
      byLine,
    }
  }, [shown, isEditing])

  const groups = useMemo(
    () =>
      groupIssues(shown).map(({ label, issues }) => ({
        label,
        issues: issues.map((issue) => ({
          ...issue,
          // O erro de escrita já aponta para o texto colado, que é o mostrado durante a edição.
          lines:
            shown.status === 'malformed'
              ? issue.lines
              : issue.lines?.flatMap((line) => layout.toShown(line) ?? []),
        })),
      })),
    [shown, layout],
  )

  const marks = useMemo(() => {
    if (isCompact && !isEditing) return { invalid: [], warning: [] }
    const issues = groups.flatMap(({ issues }) => issues)
    const linesOf = (level: Issue['level']) =>
      issues.filter((issue) => issue.level === level).flatMap((issue) => issue.lines ?? [])
    return { invalid: linesOf('error'), warning: linesOf('warning') }
  }, [groups, isCompact, isEditing])

  const textLines = useMemo(() => text.split('\n'), [text])
  const pathAt = (line: number) => {
    const element = elementAt(layout.byLine, line, textLines[line - 1] ?? '')
    return element ? xmlPath(element) : ''
  }

  const edit = (next: string) => {
    setEdited(next)
    onChange(next)
  }

  /** Organiza de novo o texto editado. O original fica como foi editado. */
  const reformat = () => {
    setEdited(null)
    setIsCompact(false)
  }

  const openAnalysis = () => {
    setIsCompact(false)
    setIsAnalyzing(true)
  }

  /** Vai à linha do formatado e seleciona o mesmo trecho no original, onde se corrige. */
  const goToLine = (line: number) => {
    flushSync(() => setIsCompact(false)) // as linhas são as do texto indentado
    const target = shown.status === 'malformed' ? line : layout.toShown(line)
    if (target) outputRef.current?.goToLine(target)
    const element = reading?.formatted.elements.get(line)
    if (element && !isEditing) inputRef.current?.select(...selectionOf(element))
  }

  const canReformat = isEditing && Boolean(reading) && input !== reading?.formatted.text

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
          description={
            isEditing
              ? 'Editando: o XML original recebe as mesmas alterações.'
              : 'Dá para alterar aqui mesmo. Ctrl+Enter também copia.'
          }
          editorLabel="XML formatado"
          text={text}
          onTextChange={edit}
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
            <>
              <Button variant="outline" icon="search" disabled={!text} onClick={openAnalysis}>
                Analisar
              </Button>
              {isEditing ? (
                <Button variant="outline" disabled={!canReformat} onClick={reformat}>
                  Formatar
                </Button>
              ) : (
                <Button variant="outline" disabled={!reading} onClick={() => setIsCompact(!isCompact)}>
                  {isCompact ? 'Ver indentado' : 'Ver em uma linha'}
                </Button>
              )}
            </>
          }
          stats={reading?.stats ?? []}
          marks={marks}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      {isAnalyzing && text && (
        <XmlAnalysis
          text={text}
          onEdit={edit}
          marks={marks}
          groups={groups}
          pathAt={pathAt}
          stats={reading?.stats ?? []}
          isEditing={isEditing}
          onReformat={canReformat ? reformat : undefined}
          onClose={() => setIsAnalyzing(false)}
        />
      )}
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
