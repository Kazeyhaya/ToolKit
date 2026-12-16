import { DEFAULT_SETTINGS, type UpdateSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import {
  CONFLICT_OPTIONS,
  DECIMAL_OPTIONS,
  DELIMITER_OPTIONS,
  EMPTY_OPTIONS,
  HEADER_OPTIONS,
  KEYWORD_OPTIONS,
  SOURCE_OPTIONS,
  STYLE_OPTIONS,
  VALUE_TYPE_OPTIONS,
} from './options'
import { SettingsGroup } from './SettingsGroup'

interface GroupProps {
  options: UpdateSettings
  onChange: (changes: Partial<UpdateSettings>) => void
}

/** Como o texto colado é interpretado. */
export function UpdateReadingGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup
      title="Dados colados"
      values={options}
      defaults={DEFAULT_SETTINGS.update}
      fields={['source', 'ncmDots', 'keyColumn', 'valueColumn', 'delimiter', 'header', 'empty']}
      onChange={onChange}
    >
      <SelectField
        wide
        label="O que foi colado"
        options={SOURCE_OPTIONS}
        value={options.source}
        onChange={(source) => onChange({ source })}
      />
      {options.source === 'ncm' ? (
        <CheckField
          label="Tirar pontos do NCM"
          checked={!options.ncmDots}
          onChange={(checked) => onChange({ ncmDots: !checked })}
        />
      ) : (
        <ColumnFields options={options} onChange={onChange} />
      )}
    </SettingsGroup>
  )
}

function ColumnFields({ options, onChange }: GroupProps) {
  return (
    <>
      <NumberField
        label="Coluna do código"
        min={1}
        max={50}
        value={options.keyColumn}
        onChange={(keyColumn) => onChange({ keyColumn })}
      />
      <NumberField
        label="Coluna do valor"
        min={1}
        max={50}
        value={options.valueColumn}
        onChange={(valueColumn) => onChange({ valueColumn })}
      />
      <SelectField
        label="Separador"
        options={DELIMITER_OPTIONS}
        value={options.delimiter}
        onChange={(delimiter) => onChange({ delimiter })}
      />
      <SelectField
        label="Cabeçalho"
        options={HEADER_OPTIONS}
        value={options.header}
        onChange={(header) => onChange({ header })}
      />
      <SelectField
        wide
        label="Valor vazio"
        options={EMPTY_OPTIONS}
        value={options.empty}
        onChange={(empty) => onChange({ empty })}
      />
    </>
  )
}

/** Tabela, campos e condições do UPDATE. */
export function UpdateTargetGroup({ options, onChange }: GroupProps) {
  const defaults = DEFAULT_SETTINGS.update
  const isFieldMissing = !options.valueField.trim()
  return (
    <SettingsGroup
      title="Destino"
      values={options}
      defaults={defaults}
      fields={['table', 'ncmField', 'valueField', 'keyField', 'valueType', 'decimal', 'extraSet', 'extraWhere']}
      onChange={onChange}
    >
      <TextField
        wide
        label="Tabela"
        placeholder={defaults.table}
        value={options.table}
        onChange={(table) => onChange({ table })}
      />
      {options.source === 'ncm' ? (
        <TextField
          label="Campo do NCM"
          placeholder={defaults.ncmField}
          value={options.ncmField}
          onChange={(ncmField) => onChange({ ncmField })}
        />
      ) : (
        <TextField
          label="Campo do valor"
          placeholder="ex.: c_descr"
          hint={isFieldMissing ? 'Obrigatório para copiar' : undefined}
          invalid={isFieldMissing}
          value={options.valueField}
          onChange={(valueField) => onChange({ valueField })}
        />
      )}
      <TextField
        label="Campo do código"
        placeholder={defaults.keyField}
        value={options.keyField}
        onChange={(keyField) => onChange({ keyField })}
      />
      {options.source === 'columns' && (
        <SelectField
          wide={options.valueType !== 'number'}
          label="Tipo do valor"
          options={VALUE_TYPE_OPTIONS}
          value={options.valueType}
          onChange={(valueType) => onChange({ valueType })}
        />
      )}
      {options.source === 'columns' && options.valueType === 'number' && (
        <SelectField
          label="Separador decimal"
          options={DECIMAL_OPTIONS}
          value={options.decimal}
          onChange={(decimal) => onChange({ decimal })}
        />
      )}
      <TextField
        wide
        label="Outros campos no SET"
        placeholder="d_alter = getdate()"
        value={options.extraSet}
        onChange={(extraSet) => onChange({ extraSet })}
      />
      <TextField
        wide
        label="Condição extra no WHERE"
        placeholder="c_filial = '01'"
        value={options.extraWhere}
        onChange={(extraWhere) => onChange({ extraWhere })}
      />
    </SettingsGroup>
  )
}

/** Estrutura e segurança do script gerado. */
export function UpdateScriptGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup
      title="Script"
      values={options}
      defaults={DEFAULT_SETTINGS.update}
      fields={['transaction', 'style', 'conflict', 'keywordCase', 'previewSelect', 'semicolon']}
      onChange={onChange}
    >
      <CheckField
        label="Envolver em transação"
        checked={options.transaction}
        onChange={(transaction) => onChange({ transaction })}
      />
      <SelectField
        wide
        label="Formato"
        hint={options.style === 'join' ? 'Um UPDATE a cada 1000 linhas. Só no SQL Server.' : undefined}
        options={STYLE_OPTIONS}
        value={options.style}
        onChange={(style) => onChange({ style })}
      />
      <SelectField
        wide
        label="Código repetido com valor diferente"
        options={CONFLICT_OPTIONS}
        value={options.conflict}
        onChange={(conflict) => onChange({ conflict })}
      />
      <SelectField
        wide
        label="Palavras-chave"
        options={KEYWORD_OPTIONS}
        value={options.keywordCase}
        onChange={(keywordCase) => onChange({ keywordCase })}
      />
      <CheckField
        label="Incluir o SELECT de conferência no script"
        checked={options.previewSelect}
        onChange={(previewSelect) => onChange({ previewSelect })}
      />
      <CheckField
        label="Terminar com ponto e vírgula"
        checked={options.semicolon}
        onChange={(semicolon) => onChange({ semicolon })}
      />
    </SettingsGroup>
  )
}
