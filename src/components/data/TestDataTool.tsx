import { useMemo } from 'react'
import { targetOf, type InsertTarget } from '../../core/documents/insertTargets'
import { NCM_TABLE_DATE, PRODUCT_GROUPS } from '../../core/documents/products'
import {
  catalogOf,
  columnText,
  generateTestData,
  MAX_AMOUNT,
  type TestDataKind,
  type TestDataOptions,
} from '../../core/documents/testData'
import { readTabs } from '../../core/grid'
import { tabsToCsv } from '../../core/table'
import { plural } from '../../core/text'
import { UF_CODES } from '../../core/xml/documents'
import { newSeed } from '../../hooks/useUtilityTools'
import type { EditorToolProps } from '../editor/editorTool'
import { OutputPanel } from '../editor/OutputPanel'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { OptionsBar } from '../ui/OptionsBar'
import { SelectField, type SelectOption } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import { ColumnCopy } from './ColumnCopy'
import { InsertColumns } from './InsertColumns'
import styles from './TestDataTool.module.css'

const KIND_OPTIONS: SelectOption<TestDataKind>[] = [
  { value: 'person', label: 'Pessoas' },
  { value: 'company', label: 'Empresas' },
  { value: 'product', label: 'Produtos' },
  { value: 'ncm', label: 'NCM' },
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
]
const FORMAT_OPTIONS: SelectOption<TestDataOptions['format']>[] = [
  { value: 'table', label: 'Lista para o Excel' },
  { value: 'insert', label: 'INSERT do SQL' },
]
const UF_OPTIONS: SelectOption<string>[] = [
  { value: '', label: 'Qualquer um' },
  ...Object.keys(UF_CODES)
    .toSorted()
    .map((uf) => ({ value: uf, label: uf })),
]

const GROUP_OPTIONS: SelectOption<TestDataOptions['group']>[] = [
  { value: '', label: 'Todos' },
  ...PRODUCT_GROUPS.map((group) => ({ value: group, label: group })),
]

interface TestDataToolProps extends Pick<EditorToolProps, 'outputView' | 'onOutputViewChange'> {
  state: TestDataOptions
  onChange: (changes: Partial<TestDataOptions>) => void
}

/** Ferramenta "Dados de teste": documentos, pessoas e empresas fictícios, produtos e NCM. */
export function TestDataTool({ state, onChange, outputView, onOutputViewChange }: TestDataToolProps) {
  const { text, rows, columns, data } = useMemo(() => generateTestData(state), [state])
  const hasAddress = state.kind === 'person' || state.kind === 'company'
  const hasCnpj = state.kind === 'cnpj' || state.kind === 'company'
  const hasNcm = state.kind === 'product' || state.kind === 'ncm'
  const isInsert = state.format === 'insert'
  const grid = useMemo(
    () => (!isInsert && columns.length > 1 ? readTabs(text, true) : undefined),
    [isInsert, columns, text],
  )
  const target = targetOf(state.targets, state.kind)
  const changeTarget = (changes: Partial<InsertTarget>) =>
    onChange({ targets: { ...state.targets, [state.kind]: { ...target, ...changes } } })

  return (
    <>
      <OptionsBar
        action={
          <Button variant="outline" icon="reset" onClick={() => onChange({ seed: newSeed() })}>
            Gerar outros
          </Button>
        }
        checks={
          <>
            {hasNcm ? (
              <CheckField
                label="NCM com pontos (0201.30.00)"
                checked={state.ncmDots}
                onChange={(ncmDots) => onChange({ ncmDots })}
              />
            ) : (
              <CheckField
                label="Escrever com pontuação"
                checked={state.punctuation}
                onChange={(punctuation) => onChange({ punctuation })}
              />
            )}
            {hasCnpj && (
              <CheckField
                label="CNPJ com letras (formato novo)"
                checked={state.letters}
                onChange={(letters) => onChange({ letters })}
              />
            )}
          </>
        }
      >
        <SelectField label="O que gerar" options={KIND_OPTIONS} value={state.kind} onChange={(kind) => onChange({ kind })} />
        <NumberField
          label="Quantidade"
          min={1}
          max={state.kind === 'ncm' ? catalogOf('ncm', state.group).length : MAX_AMOUNT}
          value={state.amount}
          onChange={(amount) => onChange({ amount })}
        />
        {hasNcm && (
          <SelectField label="Grupo" options={GROUP_OPTIONS} value={state.group} onChange={(group) => onChange({ group })} />
        )}
        {hasAddress && (
          <SelectField label="Estado" options={UF_OPTIONS} value={state.uf} onChange={(uf) => onChange({ uf })} />
        )}
        <SelectField
          label="Formato"
          options={FORMAT_OPTIONS}
          value={state.format}
          onChange={(format) => onChange({ format })}
        />
        {isInsert && <TextField label="Tabela" value={target.table} onChange={(table) => changeTarget({ table })} />}
      </OptionsBar>
      {isInsert && (
        <InsertColumns columns={columns} names={target.columns} onChange={(names) => changeTarget({ columns: names })} />
      )}
      {!isInsert && columns.length > 1 && rows > 0 && (
        <ColumnCopy columns={columns} getText={(column) => columnText(data, column)} />
      )}
      <div className={styles.result}>
        <OutputPanel
          title="Dados fictícios"
          description={
            hasNcm
              ? `NCMs da tabela oficial de ${NCM_TABLE_DATE}.${isInsert ? '' : ' No Excel, deixe as colunas de código e NCM no formato Texto antes de colar.'}`
              : 'Sorteados, só para testes. Os documentos passam na validação, mas um número pode coincidir com um real.'
          }
          editorLabel="Dados de teste"
          text={text}
          grid={grid}
          language={isInsert ? 'sql' : 'data'}
          empty={{
            icon: 'dice',
            title: 'Os dados aparecem aqui',
            text: isInsert ? 'Escreva o nome de pelo menos uma coluna.' : undefined,
          }}
          fileName={isInsert ? 'dados-de-teste.sql' : 'dados-de-teste.csv'}
          getFileText={isInsert ? undefined : () => tabsToCsv(text)}
          noun="dados"
          stats={[plural(rows, 'registro', 'registros')]}
          view={outputView}
          onViewChange={onOutputViewChange}
        />
      </div>
    </>
  )
}
