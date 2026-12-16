import type { Mode } from '../../core/types'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import styles from './PageHeader.module.css'
import { ShortcutsHelp } from './ShortcutsHelp'
import { MENU_ID } from './SideMenu'
import { ThemeSwitch } from './ThemeSwitch'
import { findTool } from './tools'

interface PageHeaderProps {
  mode: Mode
  /** Presente só com o painel de parâmetros escondido. */
  onShowSettings?: () => void
}

/** Nome da ferramenta, para que ela serve e as opções da página. */
export function PageHeader({ mode, onShowSettings }: PageHeaderProps) {
  const { label, description } = findTool(mode)
  return (
    <header className={styles.header}>
      <button type="button" className={styles.menu} popoverTarget={MENU_ID} aria-label="Ferramentas">
        <Icon name="menu" size={22} />
      </button>
      <h1 className={styles.title}>{label}</h1>
      <p className={styles.description}>{description}</p>
      <div className={styles.tools}>
        {onShowSettings && (
          <Button variant="outline" icon="sliders" onClick={onShowSettings}>
            Mostrar parâmetros
          </Button>
        )}
        <ShortcutsHelp />
        <ThemeSwitch />
      </div>
    </header>
  )
}
