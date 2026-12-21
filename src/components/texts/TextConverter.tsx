import { useRef } from 'react'
import appStyles from '../../App.module.css'
import type { InputGuide } from '../../core/modes'
import { plural, splitLines } from '../../core/text'
import type { Conversion } from '../../core/texts/convertText'
import { useConvertedText } from '../../hooks/useConvertedText'
import { downloadBytes } from '../../utils/files'
import type { CodeEditorHandle } from '../editor/CodeEditor'
import type { EditorToolProps } from '../editor/editorTool'
import { InputPanel } from '../editor/InputPanel'
import { OutputPanel } from '../editor/OutputPanel'
import { ResultSummary } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { TextField } from '../ui/TextField'

const CONVERSION_OPTIONS: SelectOption<Conversion>[] = [
  { value: 'base64-decode', label: 'Abrir Base64' },
  { value: 'base64-encode', label: 'Transformar em Base64' },
  { value: 'url-decode', label: 'Decodificar URL' },
  { value: 'url-encode', label: 'Codificar para URL' },
  { value: 'md5', label: 'Hash MD5' },
  { value: 'sha1', label: 'Hash SHA-1' },
  { value: 'sha256', label: 'Hash SHA-256' },
  { value: 'hash-check', label: 'Conferir hash' },
]

const GUIDES: Record<Conversion, Pick<InputGuide, 'description' | 'example'>> = {
  'base64-decode': {
    description: 'Cole o Base64. Se for um docZip da SEFAZ, ele é descompactado.',
    example: 'T2zDoSwgVG9vbEtpdCE=',
  },
  'base64-encode': { description: 'Cole o texto que vai virar Base64.', example: 'Olá, ToolKit!' },
  'url-decode': {
    description: 'Cole o endereço ou o trecho com códigos como %20.',
    example: 'cidade=S%C3%A3o%20Paulo&desconto=10%25',
  },
  'url-encode': {
    description: 'Cole só o valor do parâmetro, não o endereço inteiro. Cada linha é codificada à parte.',
    example: 'São Paulo & região',
  },
  md5: { description: 'Cole o texto. Tudo conta, inclusive espaços e linhas vazias.', example: 'ToolKit' },
  sha1: { description: 'Cole o texto. Tudo conta, inclusive espaços e linhas vazias.', example: 'ToolKit' },
  sha256: { description: 'Cole o texto. Tudo conta, inclusive espaços e linhas vazias.', example: 'ToolKit' },
  'hash-check': {
    description: 'Cole o texto e, ao lado, o hash a conferir. Digo se o texto gera esse hash. Hash não dá para reverter.',
    example: 'ToolKit',
  },
}

interface TextConverterProps extends EditorToolProps {
  text: string
  conversion: Conversion
  hash: string
  onTextChange: (text: string) => void
  onConversionChange: (conversion: Conversion) => void
  onHashChange: (hash: string) => void
}

/** Base64, URL e hashes. */
export function TextConverter({
  text,
  conversion,
  hash,
  onTextChange,
  onConversionChange,
  onHashChange,
  summary,
  view,
  onViewChange,
  outputView,
  onOutputViewChange,
}: TextConverterProps) {
  const inputRef = useRef<CodeEditorHandle>(null)
  const { text: output, issues, file } = useConvertedText(text, conversion, hash)
  const invalidLines = issues.filter(({ level }) => level === 'error').flatMap(({ lines }) => lines ?? [])
  const isXml = /^\s*<[?a-z]/i.test(output)
  const hasError = issues.some(({ level }) => level === 'error')

  return (
    <>
      <OptionsBar>
        <SelectField label="O que fazer" options={CONVERSION_OPTIONS} value={conversion} onChange={onConversionChange} />
        {conversion === 'hash-check' && (
          <TextField label="Hash a conferir" value={hash} placeholder="MD5, SHA-1 ou SHA-256" onChange={onHashChange} />
        )}
      </OptionsBar>
      <div className={appStyles.editors} data-mode="equal">
        <InputPanel
          ref={inputRef}
          guide={{ title: 'Texto original', ...GUIDES[conversion] }}
          value={text}
          onChange={onTextChange}
          summary={
            text
              ? {
                  items: splitLines(text).length,
                  noun: ['linha', 'linhas'],
                  duplicates: null,
                  invalid: invalidLines.length,
                  invalidNoun: ['erro', 'erros'],
                  invalidLines,
                }
              : undefined
          }
          issues={issues}
          view={view}
          onViewChange={onViewChange}
        />
        <OutputPanel
          title="Resultado"
          description={CONVERSION_OPTIONS.find(({ value }) => value === conversion)!.label}
          editorLabel="Resultado da conversão"
          text={output}
          language={isXml ? 'xml' : 'data'}
          empty={
            file
              ? { icon: 'fileCheck', title: 'O conteúdo é um arquivo', text: 'Use "Baixar arquivo" para abri-lo no seu computador.' }
              : hasError
                ? { icon: 'warning', tone: 'error', title: 'Nada foi gerado', text: 'Veja o motivo em Conferência, abaixo.' }
                : { icon: 'binary', title: 'O resultado aparece aqui' }
          }
          fileName={isXml ? 'resultado.xml' : 'resultado.txt'}
          noun="resultado"
          actions={
            file && (
              <Button variant="outline" icon="download" onClick={() => downloadBytes(file.bytes, `arquivo.${file.extension}`)}>
                Baixar arquivo
              </Button>
            )
          }
          stats={output ? [plural([...output].length, 'caractere', 'caracteres')] : []}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
      <ResultSummary {...summary} sources={[{ issues, onSelectLine: (line) => inputRef.current?.goToLine(line) }]} />
    </>
  )
}
