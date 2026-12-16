import type { DatabaseSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { SelectField } from '../ui/SelectField'
import { DIALECT_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

interface DatabaseSettingsGroupProps {
  database: DatabaseSettings
  onChange: (changes: Partial<DatabaseSettings>) => void
}

/** Banco de destino, comum aos dois modos. */
export function DatabaseSettingsGroup({ database, onChange }: DatabaseSettingsGroupProps) {
  return (
    <SettingsGroup title="Banco de dados">
      <SelectField
        wide
        label="Banco"
        hint="Ajusta datas, transação, escapes e o limite de itens por IN."
        options={DIALECT_OPTIONS}
        value={database.dialect}
        onChange={(dialect) => onChange({ dialect })}
      />
      <CheckField
        label="Delimitar nomes de tabelas e colunas"
        checked={database.quoteIdentifiers}
        onChange={(quoteIdentifiers) => onChange({ quoteIdentifiers })}
      />
    </SettingsGroup>
  )
}
