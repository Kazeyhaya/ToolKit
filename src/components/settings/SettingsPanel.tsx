import type { Settings } from '../../core/settings'
import type { UpdateSection } from '../../hooks/useSettings'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { CodeSettingsGroup } from './CodeSettingsGroup'
import { DatabaseSettingsGroup } from './DatabaseSettingsGroup'
import { InClauseGroup, InLayoutGroup, InReadingGroup } from './InSettingsGroups'
import styles from './SettingsPanel.module.css'
import { UpdateReadingGroup, UpdateScriptGroup, UpdateTargetGroup } from './UpdateSettingsGroups'

interface SettingsPanelProps {
  settings: Settings
  onChange: UpdateSection
  onReset: () => void
}

/** Reúne os grupos de parâmetros do modo atual. A ordem na tela é definida aqui. */
export function SettingsPanel({ settings, onChange, onReset }: SettingsPanelProps) {
  const codes = (
    <CodeSettingsGroup codes={settings.codes} onChange={(changes) => onChange('codes', changes)} />
  )
  const database = (
    <DatabaseSettingsGroup
      database={settings.database}
      onChange={(changes) => onChange('database', changes)}
    />
  )
  const inProps = {
    options: settings.in,
    onChange: (changes: Partial<Settings['in']>) => onChange('in', changes),
  }
  const updateProps = {
    options: settings.update,
    onChange: (changes: Partial<Settings['update']>) => onChange('update', changes),
  }

  return (
    <Panel
      title="Parâmetros"
      actions={
        <Button icon="reset" onClick={onReset}>
          Restaurar padrão
        </Button>
      }
    >
      <div className={styles.groups}>
        {settings.mode === 'in' ? (
          <>
            {codes}
            <InClauseGroup {...inProps} />
            <InLayoutGroup {...inProps} />
            <InReadingGroup {...inProps} />
            {database}
          </>
        ) : (
          <>
            <UpdateReadingGroup {...updateProps} />
            <UpdateTargetGroup {...updateProps} />
            {codes}
            <UpdateScriptGroup {...updateProps} />
            {database}
          </>
        )}
      </div>
    </Panel>
  )
}
