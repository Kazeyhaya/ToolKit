import { DEFAULT_SETTINGS, type InSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import {
  CODE_TYPE_OPTIONS,
  HEADER_OPTIONS,
  KEYWORD_OPTIONS,
  ORDER_OPTIONS,
  SEPARATOR_OPTIONS,
  WRAPPER_OPTIONS,
} from './options'
import { SettingsGroup } from './SettingsGroup'

interface GroupProps {
  options: InSettings
  onChange: (changes: Partial<InSettings>) => void
}

/** O que será escrito em volta da lista. */
export function InClauseGroup({ options, onChange }: GroupProps) {
  const isSelect = options.wrapper === 'select'
  return (
    <SettingsGroup
      title="Cláusula"
      values={options}
      defaults={DEFAULT_SETTINGS.in}
      fields={['wrapper', 'column', 'table', 'columns', 'negate', 'semicolon']}
      onChange={onChange}
      note="Se o nome da coluna ficar vazio, vale o que estiver na primeira linha colada."
    >
      <SelectField
        label="Gerar"
        options={WRAPPER_OPTIONS}
        value={options.wrapper}
        onChange={(wrapper) => onChange({ wrapper })}
      />
      <TextField
        label="Nome da coluna"
        placeholder="ex.: CodProd"
        value={options.column}
        onChange={(column) => onChange({ column })}
      />
      {isSelect && (
        <>
          <TextField
            label="Tabela"
            placeholder="a_produt"
            value={options.table}
            onChange={(table) => onChange({ table })}
          />
          <TextField
            label="Colunas do SELECT"
            placeholder="*"
            value={options.columns}
            onChange={(columns) => onChange({ columns })}
          />
        </>
      )}
      <CheckField
        label="Negar a lista (NOT IN)"
        checked={options.negate}
        onChange={(negate) => onChange({ negate })}
      />
      {isSelect && (
        <CheckField
          label="Terminar com ponto e vírgula"
          checked={options.semicolon}
          onChange={(semicolon) => onChange({ semicolon })}
        />
      )}
    </SettingsGroup>
  )
}

/** Como o texto colado é interpretado. */
export function InReadingGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup
      title="Leitura dos dados"
      defaultOpen={false}
      values={options}
      defaults={DEFAULT_SETTINGS.in}
      fields={['codeType', 'header', 'separator']}
      onChange={onChange}
    >
      <SelectField
        label="Tipo do código"
        options={CODE_TYPE_OPTIONS}
        value={options.codeType}
        onChange={(codeType) => onChange({ codeType })}
      />
      <SelectField
        label="Nome da coluna no texto"
        options={HEADER_OPTIONS}
        value={options.header}
        onChange={(header) => onChange({ header })}
      />
      <SelectField
        wide
        label="Separador"
        options={SEPARATOR_OPTIONS}
        value={options.separator}
        onChange={(separator) => onChange({ separator })}
      />
    </SettingsGroup>
  )
}

/** Aparência do SQL gerado. */
export function InLayoutGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup
      title="Blocos e aparência"
      values={options}
      defaults={DEFAULT_SETTINGS.in}
      fields={['splitBlocks', 'maxPerIn', 'perLine', 'order', 'keywordCase', 'indent', 'commaStart']}
      onChange={onChange}
    >
      <CheckField
        label="Quebrar em blocos unidos por OR"
        checked={options.splitBlocks}
        onChange={(splitBlocks) => onChange({ splitBlocks })}
      />
      <NumberField
        label="Códigos por bloco"
        min={1}
        max={100000}
        disabled={!options.splitBlocks}
        value={options.maxPerIn}
        onChange={(maxPerIn) => onChange({ maxPerIn })}
      />
      <NumberField
        label="Códigos por linha"
        hint="0 = todos em uma linha"
        max={200}
        value={options.perLine}
        onChange={(perLine) => onChange({ perLine })}
      />
      <SelectField
        label="Ordem"
        options={ORDER_OPTIONS}
        value={options.order}
        onChange={(order) => onChange({ order })}
      />
      <SelectField
        label="Palavras-chave"
        options={KEYWORD_OPTIONS}
        value={options.keywordCase}
        onChange={(keywordCase) => onChange({ keywordCase })}
      />
      <NumberField
        label="Recuo em espaços"
        max={16}
        value={options.indent}
        onChange={(indent) => onChange({ indent })}
      />
      <CheckField
        label="Vírgula no início da linha"
        checked={options.commaStart}
        onChange={(commaStart) => onChange({ commaStart })}
      />
    </SettingsGroup>
  )
}
