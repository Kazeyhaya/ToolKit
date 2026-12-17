import { useDeferredValue, useMemo, useRef } from 'react'
import appStyles from '../../App.module.css'
import type { InputGuide } from '../../core/modes'
import { cleanText, type CleanOptions, type LetterCase, type LineBreaks } from '../../core/texts/cleanText'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'

const GUIDE: InputGuide = {
  title: 'Texto original',
  description: 'Cole um texto ou uma coluna da planilha.',
  example: '  AÇÚCAR   CRISTAL 5KG \nCAFÉ EM PÓ  500G\n\nAÇÚCAR CRISTAL 5KG\nPÃO DE QUEIJO CONGELADO TRADICIONAL PACOTE 1KG',
}

const CASE_OPTIONS: SelectOption<LetterCase>[] = [
  { value: 'keep', label: 'Como está' },
  { value: 'upper', label: 'MAIÚSCULAS' },
  { value: 'lower', label: 'minúsculas' },
  { value: 'title', label: 'Primeira Letra Maiúscula' },
]
const BREAK_OPTIONS: SelectOption<LineBreaks>[] = [
  { value: 'keep', label: 'Manter' },
  { value: 'space', label: 'Trocar por espaço' },
  { value: 'comma', label: 'Trocar por vírgula' },
  { value: 'none', label: 'Juntar sem nada' },
]

const CHECKS: { field: 'trim' | 'accents' | 'onlyNumbers' | 'dedupe' | 'sort'; label: string }[] = [
  { field: 'trim', label: 'Tirar espaços sobrando e linhas vazias' },
  { field: 'accents', label: 'Tirar acentos' },
  { field: 'onlyNumbers', label: 'Deixar só números' },
  { field: 'dedupe', label: 'Tirar linhas repetidas' },
  { field: 'sort', label: 'Ordem alfabética' },
]

interface TextCleanerProps extends EditorToolProps {
  text: string
  options: CleanOptions
  onTextChange: (text: string) => void
  onOptionsChange: (changes: Partial<CleanOptions>) => void
}

/** Tira acentos, espaços e quebras de linha e confere se o texto cabe no campo. */
export function TextCleaner({
  text,
  options,
  onTextChange,
  onOptionsChange,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: TextCleanerProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const pasted = useDeferredValue(text)
  const result = useMemo(() => cleanText(pasted, options), [pasted, options])
  const marks = useMemo(() => ({ invalid: [], warning: result.longLines }), [result])

  return (
    <>
      <OptionsBar
        checks={CHECKS.map(({ field, label }) => (
          <CheckField
            key={field}
            label={label}
            checked={options[field]}
            onChange={(checked) => onOptionsChange({ [field]: checked })}
          />
        ))}
      >
        <SelectField
          label="Letras"
          options={CASE_OPTIONS}
          value={options.letterCase}
          onChange={(letterCase) => onOptionsChange({ letterCase })}
        />
        <SelectField
          label="Quebras de linha"
          options={BREAK_OPTIONS}
          value={options.lineBreaks}
          onChange={(lineBreaks) => onOptionsChange({ lineBreaks })}
        />
        <NumberField
          label="Tamanho do campo (0 = livre)"
          max={100000}
          value={options.maxLength}
          onChange={(maxLength) => onOptionsChange({ maxLength })}
        />
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={GUIDE}
          value={text}
          onChange={onTextChange}
          summary={result.summary}
          issues={[]}
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title="Texto limpo"
          description="A contagem fica embaixo."
          editorLabel="Texto limpo"
          text={result.text}
          language="data"
          empty={{ icon: 'text', title: 'O texto pronto aparece aqui' }}
          fileName="texto.txt"
          noun="texto"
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
