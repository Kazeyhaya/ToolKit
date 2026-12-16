import { DEFAULT_SETTINGS, type XmlSettings } from '../../core/settings'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { SettingsGroup } from './SettingsGroup'

interface GroupProps {
  options: XmlSettings
  onChange: (changes: Partial<XmlSettings>) => void
}

/** Aparência do XML formatado. */
export function XmlFormatGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup
      title="Formatação"
      values={options}
      defaults={DEFAULT_SETTINGS.xml}
      fields={['indent', 'useTabs']}
      onChange={onChange}
    >
      <NumberField
        label="Recuo em espaços"
        disabled={options.useTabs}
        min={1}
        max={8}
        value={options.indent}
        onChange={(indent) => onChange({ indent })}
      />
      <CheckField
        label="Usar Tab no recuo"
        checked={options.useTabs}
        onChange={(useTabs) => onChange({ useTabs })}
      />
    </SettingsGroup>
  )
}

/** O que é conferido na nota. */
export function XmlCheckGroup({ options, onChange }: GroupProps) {
  return (
    <SettingsGroup
      title="Conferência da nota"
      values={options}
      defaults={DEFAULT_SETTINGS.xml}
      fields={['checkRules']}
      onChange={onChange}
      note="Confere a chave de acesso, CNPJ, CPF, CFOP, códigos de barras, cálculos e totais. Cadastro, NCM vigente, IBS e CBS e a validade da assinatura não são conferidos: passar aqui não garante a autorização da SEFAZ."
    >
      <CheckField
        label="Conferir regras da SEFAZ"
        checked={options.checkRules}
        onChange={(checkRules) => onChange({ checkRules })}
      />
    </SettingsGroup>
  )
}
