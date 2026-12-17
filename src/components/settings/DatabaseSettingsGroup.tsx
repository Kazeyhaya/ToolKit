import { DEFAULT_SETTINGS, type DatabaseSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { SelectField } from '../ui/SelectField'
import { DIALECT_OPTIONS } from './options'
import { SettingsGroup } from './SettingsGroup'

/** O que a ferramenta faz com o banco: gera um SQL novo, monta uma consulta, organiza um pronto ou adapta o comando colado. */
export type DatabaseUsage = 'generate' | 'select' | 'format' | 'convert'

const HINTS: Record<DatabaseUsage, string> = {
  generate: 'Ajusta datas, transação, escapes e o limite de itens por IN.',
  select: 'Ajusta o limite de linhas, o TRIM, as datas e o limite de itens por IN.',
  format: 'Com "Padrão SQL", os outros bancos também são tentados.',
  convert: 'Adapta o comando a este banco e avisa o que precisa de troca manual. Com "Padrão SQL", ele fica como foi escrito.',
}

interface DatabaseSettingsGroupProps {
  database: DatabaseSettings
  usage: DatabaseUsage
  onChange: (changes: Partial<DatabaseSettings>) => void
}

/** Banco de destino, comum a todos os modos. */
export function DatabaseSettingsGroup({ database, usage, onChange }: DatabaseSettingsGroupProps) {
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
        hint={HINTS[usage]}
        options={DIALECT_OPTIONS}
        value={database.dialect}
        onChange={(dialect) => onChange({ dialect })}
      />
      {(usage === 'generate' || usage === 'select') && (
        <CheckField
          label="Delimitar nomes de tabelas e colunas"
          checked={database.quoteIdentifiers}
          onChange={(quoteIdentifiers) => onChange({ quoteIdentifiers })}
        />
      )}
    </SettingsGroup>
  )
}
