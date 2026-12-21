import { parsePresets } from '../../core/presets'
import type { Settings } from '../../core/settings'
import type { Mode } from '../../core/types'
import type { PanelSize } from '../../hooks/useLayout'
import { useStored } from '../../hooks/useStored'
import type { UpdateSection } from '../../hooks/useWorkspace'
import { Button } from '../ui/Button'
import { CodeSettingsGroup } from './CodeSettingsGroup'
import { CompareSettingsGroup } from './CompareSettingsGroup'
import { DatabaseSettingsGroup, type DatabaseUsage } from './DatabaseSettingsGroup'
import { ExcelSettingsGroup } from './ExcelSettingsGroup'
import { FormatSettingsGroup } from './FormatSettingsGroup'
import { GroupStateContext, type GroupState } from './groupState'
import { InClauseGroup, InLayoutGroup, InReadingGroup } from './InSettingsGroups'
import { NamingSettingsGroup } from './NamingSettingsGroup'
import { PresetsGroup } from './PresetsGroup'
import styles from './SettingsPanel.module.css'
import { UpdateReadingGroup, UpdateScriptGroup, UpdateTargetGroup } from './UpdateSettingsGroups'
import { XmlCheckGroup, XmlFormatGroup } from './XmlSettingsGroups'

const DATABASE_USAGE: Partial<Record<Mode, DatabaseUsage>> = {
  select: 'select',
  templates: 'select',
  format: 'format',
  excel: 'convert',
}

interface SettingsPanelProps {
  settings: Settings
  isWide: boolean
  /** Seções abertas ou fechadas pelo usuário, por "ferramenta:título". */
  groups: Record<string, boolean>
  onChange: UpdateSection
  onReset: () => void
  onResize: (size: PanelSize) => void
  onGroupToggle: (group: string, open: boolean) => void
}

/** Reúne os grupos de parâmetros da ferramenta atual. A ordem na tela é definida aqui. */
export function SettingsPanel({
  settings,
  isWide,
  groups,
  onChange,
  onReset,
  onResize,
  onGroupToggle,
}: SettingsPanelProps) {
  const { mode } = settings
  // Ficam fora de "Restaurar padrão": presets são dados do usuário e só saem pelo botão de excluir.
  const [presets, setPresets] = useStored('sqlformater:presets:v1', parsePresets)

  const groupState: GroupState = {
    isOpen: (title) => groups[`${mode}:${title}`],
    setOpen: (title, open) => onGroupToggle(`${mode}:${title}`, open),
  }
  const codes = (
    <CodeSettingsGroup
      codes={settings.codes}
      isComparing={mode === 'compare'}
      onChange={(changes) => onChange('codes', changes)}
    />
  )
  const database = (
    <DatabaseSettingsGroup
      database={settings.database}
      usage={DATABASE_USAGE[mode] ?? 'generate'}
      onChange={(changes) => onChange('database', changes)}
    />
  )
  const naming = (
    <NamingSettingsGroup naming={settings.naming} onChange={(changes) => onChange('naming', changes)} />
  )
  const inProps = {
    options: settings.in,
    onChange: (changes: Partial<Settings['in']>) => onChange('in', changes),
  }
  const updateProps = {
    options: settings.update,
    onChange: (changes: Partial<Settings['update']>) => onChange('update', changes),
  }
  const xmlProps = {
    options: settings.xml,
    onChange: (changes: Partial<Settings['xml']>) => onChange('xml', changes),
  }

  return (
    <aside className={styles.panel} aria-label="Parâmetros">
      <header className={styles.header}>
        <h2 className={styles.title}>Parâmetros</h2>
        <Button compact icon="reset" title="Volta os parâmetros de todas as ferramentas ao padrão" onClick={onReset}>
          Restaurar padrão
        </Button>
        <Button
          icon={isWide ? 'shrink' : 'expand'}
          iconOnly
          className={styles.sizeButton}
          onClick={() => onResize(isWide ? 'normal' : 'wide')}
        >
          {isWide ? 'Reduzir o painel' : 'Expandir o painel'}
        </Button>
        <Button icon="hide" iconOnly className={styles.sizeButton} onClick={() => onResize('hidden')}>
          Esconder o painel
        </Button>
      </header>
      <GroupStateContext value={groupState}>
        {/* A chave recria as seções ao trocar de ferramenta, para cada uma abrir do seu jeito. */}
        <div key={mode} className={styles.groups}>
          {(mode === 'select' || mode === 'templates') && (
            <>
              {database}
              {codes}
              <FormatSettingsGroup
                defaultOpen={false}
                options={settings.format}
                onChange={(changes) => onChange('format', changes)}
              />
              {naming}
            </>
          )}
          {mode === 'in' && (
            <>
              <InClauseGroup {...inProps} />
              {codes}
              <InLayoutGroup {...inProps} />
              {database}
              <InReadingGroup {...inProps} />
              {naming}
            </>
          )}
          {mode === 'update' && (
            <>
              <PresetsGroup
                presets={presets}
                options={settings.update}
                onPresetsChange={setPresets}
                onLoad={updateProps.onChange}
              />
              <UpdateTargetGroup {...updateProps} />
              <UpdateScriptGroup {...updateProps} />
              <UpdateReadingGroup {...updateProps} />
              {codes}
              {database}
              {naming}
            </>
          )}
          {mode === 'format' && (
            <>
              <FormatSettingsGroup
                options={settings.format}
                onChange={(changes) => onChange('format', changes)}
              />
              {database}
            </>
          )}
          {mode === 'excel' && (
            <>
              <ExcelSettingsGroup
                options={settings.excel}
                onChange={(changes) => onChange('excel', changes)}
              />
              <FormatSettingsGroup
                title="Formatação do SQL"
                note="Na fórmula, o comando fica em uma linha só: valem as maiúsculas de palavras-chave e funções. Os outros campos valem para o SQL que sai de uma fórmula."
                defaultOpen={false}
                options={settings.format}
                onChange={(changes) => onChange('format', changes)}
              />
              {database}
            </>
          )}
          {mode === 'compare' && (
            <>
              <CompareSettingsGroup
                options={settings.compare}
                onChange={(changes) => onChange('compare', changes)}
              />
              {codes}
            </>
          )}
          {mode === 'xml' && (
            <>
              <XmlFormatGroup {...xmlProps} />
              <XmlCheckGroup {...xmlProps} />
            </>
          )}
        </div>
      </GroupStateContext>
    </aside>
  )
}
