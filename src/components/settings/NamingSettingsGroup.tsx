import { applyNaming } from '../../core/naming'
import { DEFAULT_SETTINGS, type NamingSettings } from '../../core/settings'
import { TextField } from '../ui/TextField'
import { SettingsGroup } from './SettingsGroup'

interface NamingSettingsGroupProps {
  naming: NamingSettings
  onChange: (changes: Partial<NamingSettings>) => void
}

/** Prefixos e sufixos de tabelas e colunas, para bancos que seguem esse padrão. */
export function NamingSettingsGroup({ naming, onChange }: NamingSettingsGroupProps) {
  const table = applyNaming('table', 'tabela', naming)
  const column = applyNaming('column', 'coluna', naming)
  return (
    <SettingsGroup
      title="Prefixos e sufixos"
      defaultOpen={false}
      values={naming}
      defaults={DEFAULT_SETTINGS.naming}
      fields={['tablePrefix', 'tableSuffix', 'columnPrefix', 'columnSuffix']}
      onChange={onChange}
      note={`Os nomes saem assim: ${table}, ${column}. Quem já tem o prefixo não o recebe de novo.`}
    >
      <TextField
        label="Prefixo da tabela"
        placeholder="ex.: a_"
        value={naming.tablePrefix}
        onChange={(tablePrefix) => onChange({ tablePrefix })}
      />
      <TextField
        label="Sufixo da tabela"
        placeholder="ex.: _hist"
        value={naming.tableSuffix}
        onChange={(tableSuffix) => onChange({ tableSuffix })}
      />
      <TextField
        label="Prefixo da coluna"
        placeholder="ex.: c_"
        value={naming.columnPrefix}
        onChange={(columnPrefix) => onChange({ columnPrefix })}
      />
      <TextField
        label="Sufixo da coluna"
        placeholder="ex.: _id"
        value={naming.columnSuffix}
        onChange={(columnSuffix) => onChange({ columnSuffix })}
      />
    </SettingsGroup>
  )
}
