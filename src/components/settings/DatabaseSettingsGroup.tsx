import { DEFAULT_SETTINGS, type DatabaseSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { SelectField } from '../ui/SelectField'
import { DIALECT_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

interface DatabaseSettingsGroupProps {
  database: DatabaseSettings
  /** O SQL já vem pronto e só será formatado. */
  isFormatting?: boolean
  onChange: (changes: Partial<DatabaseSettings>) => void
}

/** Banco de destino, comum a todos os modos. */
export function DatabaseSettingsGroup({ database, isFormatting, onChange }: DatabaseSettingsGroupProps) {
  return (
    <SettingsGroup
      title="Banco de dados"
      values={database}
      defaults={DEFAULT_SETTINGS.database}
      fields={['dialect', 'quoteIdentifiers']}
      onChange={onChange}
    >
      <SelectField
        wide
        label="Banco"
        hint={
          isFormatting
            ? 'Com "Padrão SQL", os outros bancos também são tentados.'
            : 'Ajusta datas, transação, escapes e o limite de itens por IN.'
        }
        options={DIALECT_OPTIONS}
        value={database.dialect}
        onChange={(dialect) => onChange({ dialect })}
      />
      {!isFormatting && (
        <CheckField
          label="Delimitar nomes de tabelas e colunas"
          checked={database.quoteIdentifiers}
          onChange={(quoteIdentifiers) => onChange({ quoteIdentifiers })}
        />
      )}
    </SettingsGroup>
  )
}
