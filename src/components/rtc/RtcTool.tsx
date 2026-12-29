import { useMemo, useRef, useState } from 'react'
import { buildModel, type ModelCell } from '../../core/rtc/buildModel'
import { buildProducts, normalize } from '../../core/rtc/engine'
import { FIELDS, type FieldKey, type FieldSource, type RtcField } from '../../core/rtc/fields'
import { IBS_CBS_SHEET, PRODUTOS_SHEET, type ModelSheet } from '../../core/rtc/modelTemplate'
import { writeRtcModel } from '../../core/rtc/writeModel'
import { sheetDataRows, sheetHeaders, type useRtcNormalizer } from '../../hooks/useRtcNormalizer'
import { download } from '../../utils/files'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { SegmentedControl } from '../ui/SegmentedControl'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import styles from './RtcTool.module.css'

const ACCEPT = '.xlsx,.ods,.csv'
const PREVIEW_ROWS = 12

/** Os campos reunidos por grupo, na ordem em que aparecem. */
const GROUPS = FIELDS.reduce<{ group: RtcField['group']; fields: RtcField[] }[]>((groups, field) => {
  const last = groups.at(-1)
  if (last && last.group === field.group) last.fields.push(field)
  else groups.push({ group: field.group, fields: [field] })
  return groups
}, [])

/** O valor de origem de um campo virado em texto para o <select>. */
const sourceValue = (source: FieldSource) => (source.kind === 'column' ? `col:${source.index}` : source.kind)

type Preview = 'ibsCbs' | 'produtos'

/** Ferramenta "Normalizador RTC": planilha do cliente → modelo de importação do iCompany. */
export function RtcTool({
  state,
  openFile,
  chooseSheet,
  setHasHeader,
  setSource,
  setScale,
  reset,
}: ReturnType<typeof useRtcNormalizer>) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview>('ibsCbs')

  const sheet = state.sheets[state.sheetIndex]
  const headers = useMemo(() => sheetHeaders(sheet, state.hasHeader), [sheet, state.hasHeader])

  const result = useMemo(() => {
    if (state.status !== 'ready') return null
    const products = buildProducts(sheetDataRows(sheet, state.hasHeader), state.mapping, state.scale)
    return normalize(products)
  }, [state.status, sheet, state.hasHeader, state.mapping, state.scale])

  const model = useMemo(() => (result ? buildModel(result) : null), [result])
  const missing = FIELDS.filter((field) => field.required && state.mapping[field.key].kind === 'none')
  const exceptions = result ? result.ncms.reduce((total, ncm) => total + ncm.exceptions.length, 0) : 0

  const columnOptions: SelectOption<string>[] = [
    { value: 'none', label: '— não usar' },
    { value: 'fixed', label: 'Valor fixo para todos' },
    ...headers.map((header, index) => ({ value: `col:${index}`, label: header.trim() || `Coluna ${index + 1}` })),
  ]

  const changeSource = (key: FieldKey, value: string) => {
    if (value === 'none') setSource(key, { kind: 'none' })
    else if (value === 'fixed') {
      const current = state.mapping[key]
      setSource(key, { kind: 'fixed', value: current.kind === 'fixed' ? current.value : '' })
    } else setSource(key, { kind: 'column', index: Number(value.slice(4)) })
  }

  const chooseFile = () => fileRef.current?.click()

  const onFile = (file: File | undefined) => {
    if (file) void openFile(file)
  }

  const baixar = async () => {
    if (result) download(await writeRtcModel(result), 'modelo-tributacao.xlsx')
  }

  return (
    <div className={styles.tool}>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className={styles.file}
        onChange={(event) => {
          onFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {state.status !== 'ready' ? (
        <div
          className={styles.drop}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            onFile(event.dataTransfer.files?.[0])
          }}
        >
          <EmptyState
            icon={state.status === 'error' ? 'error' : 'wand'}
            tone={state.status === 'error' ? 'error' : 'normal'}
            title={
              state.status === 'loading'
                ? `Lendo ${state.fileName}…`
                : state.status === 'error'
                  ? state.error
                  : 'Abra a planilha de tributação do cliente'
            }
            actions={
              state.status !== 'loading' && (
                <Button variant="primary" icon="upload" onClick={chooseFile}>
                  {state.status === 'error' ? 'Escolher outro arquivo' : 'Abrir planilha'}
                </Button>
              )
            }
          >
            {state.status !== 'error' &&
              'Aceita .xlsx, .ods e .csv. O ToolKit reconhece as colunas, gera as abas IBS_CBS e Produtos e você baixa o modelo do iCompany. Nada é salvo nem sai do computador.'}
          </EmptyState>
        </div>
      ) : (
        <div className={styles.workspace}>
          <section className={styles.source} aria-label="Arquivo">
            <div className={styles.fileInfo}>
              <Icon name="sheet" size={18} />
              <span className={styles.fileName} title={state.fileName}>
                {state.fileName}
              </span>
              <span className={styles.count}>{sheetDataRows(sheet, state.hasHeader).length} linhas</span>
            </div>
            <div className={styles.sourceOptions}>
              {state.sheets.length > 1 && (
                <SelectField
                  label="Aba"
                  value={String(state.sheetIndex)}
                  options={state.sheets.map((item, index) => ({ value: String(index), label: item.name }))}
                  onChange={(value) => chooseSheet(Number(value))}
                />
              )}
              <CheckField label="A primeira linha é o cabeçalho" checked={state.hasHeader} onChange={setHasHeader} />
              <Button icon="upload" onClick={chooseFile}>
                Trocar arquivo
              </Button>
              <Button icon="clear" variant="quiet" onClick={reset}>
                Limpar
              </Button>
            </div>
          </section>

          <section className={styles.mapping} aria-label="De-para das colunas">
            <h2 className={styles.sectionTitle}>De-para das colunas</h2>
            <p className={styles.sectionHint}>
              Diga de onde sai cada campo do modelo. As colunas reconhecidas pelo nome já vêm ligadas. Ligue o ×100 quando a alíquota
              vier em fração (0,009 em vez de 0,9).
            </p>
            {GROUPS.map(({ group, fields }) => (
              <fieldset key={group} className={styles.group}>
                <legend>{group}</legend>
                {fields.map((field) => {
                  const source = state.mapping[field.key]
                  return (
                    <div key={field.key} className={styles.fieldRow}>
                      <SelectField
                        label={field.required ? `${field.label} *` : field.label}
                        value={sourceValue(source)}
                        options={columnOptions}
                        onChange={(value) => changeSource(field.key, value)}
                      />
                      {source.kind === 'fixed' && (
                        <TextField
                          label="Valor"
                          value={source.value}
                          placeholder="igual para todas as linhas"
                          onChange={(value) => setSource(field.key, { kind: 'fixed', value })}
                        />
                      )}
                      {field.percent && source.kind === 'column' && (
                        <CheckField
                          label="×100 (vem em fração)"
                          checked={state.scale[field.key] ?? false}
                          onChange={(on) => setScale(field.key, on)}
                        />
                      )}
                    </div>
                  )
                })}
              </fieldset>
            ))}
          </section>

          {missing.length > 0 && (
            <p className={styles.warning} role="status">
              <Icon name="warning" size={16} />
              Falta ligar: {missing.map((field) => field.label).join(', ')}. Escolha a coluna ou um valor fixo para gerar o modelo.
            </p>
          )}

          {result && model && (
            <section className={styles.result} aria-label="Prévia do modelo">
              <div className={styles.stats}>
                <Stat value={result.products.length} label="produtos" />
                <Stat value={result.ncms.length} label="NCMs (aba IBS_CBS)" />
                <Stat value={result.rules.length} label="combinações" />
                <Stat value={exceptions} label="exceções por produto" />
              </div>

              <div className={styles.previewHead}>
                <SegmentedControl
                  label="Aba para pré-visualizar"
                  value={preview}
                  options={[
                    { value: 'ibsCbs', label: 'IBS_CBS' },
                    { value: 'produtos', label: 'Produtos' },
                  ]}
                  onChange={setPreview}
                />
                <Button
                  variant="primary"
                  icon="download"
                  disabled={missing.length > 0 || result.products.length === 0}
                  onClick={() => void baixar()}
                >
                  Baixar modelo (.xlsx)
                </Button>
              </div>

              <PreviewTable
                sheet={preview === 'ibsCbs' ? IBS_CBS_SHEET : PRODUTOS_SHEET}
                rows={preview === 'ibsCbs' ? model.ibsCbs : model.produtos}
              />
            </section>
          )}
        </div>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className={styles.stat}>
      <strong>{value.toLocaleString('pt-BR')}</strong>
      <span>{label}</span>
    </div>
  )
}

/** Mostra uma célula do modelo: porcentagem como %, texto como está, vazio em branco. */
function formatCell(value: ModelCell, kind: 'text' | 'percent'): string {
  if (value === '') return ''
  if (kind === 'percent' && typeof value === 'number') return `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`
  return String(value)
}

function PreviewTable({ sheet, rows }: { sheet: ModelSheet; rows: ModelCell[][] }) {
  if (rows.length === 0) return <p className={styles.empty}>Nenhuma linha para esta aba.</p>
  const shown = rows.slice(0, PREVIEW_ROWS)
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {sheet.columns.map((column, index) => (
              <th key={index}>{column.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {sheet.columns.map((column, index) => (
                <td key={index} data-kind={column.kind}>
                  {formatCell(row[index] ?? '', column.kind)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > shown.length && (
        <p className={styles.more}>+ {(rows.length - shown.length).toLocaleString('pt-BR')} linhas no arquivo</p>
      )}
    </div>
  )
}
