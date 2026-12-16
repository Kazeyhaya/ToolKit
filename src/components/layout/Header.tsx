import type { Mode } from '../../core/types'
import styles from './Header.module.css'
import { ShortcutsHelp } from './ShortcutsHelp'
import { ThemeSwitch } from './ThemeSwitch'
import { ToolTabs } from './ToolTabs'

interface HeaderProps {
  mode: Mode
  panelId: string
  onModeChange: (mode: Mode) => void
}

export function Header({ mode, panelId, onModeChange }: HeaderProps) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>Formatador de SQL</h1>
      <ToolTabs mode={mode} panelId={panelId} onChange={onModeChange} />
      <div className={styles.tools}>
        <ShortcutsHelp />
        <ThemeSwitch />
      </div>
    </header>
  )
}
