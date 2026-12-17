import { Icon } from '../ui/Icon'
import { SHORTCUTS } from './shortcuts'
import styles from './ShortcutsHelp.module.css'

/** Lista de atalhos, aberta pelo cabeçalho. */
export function ShortcutsHelp() {
  return (
    <>
      <button type="button" className={styles.trigger} popoverTarget="atalhos" aria-label="Atalhos" title="Atalhos">
        <Icon name="keyboard" size={18} />
        <span>Atalhos</span>
      </button>
      <div id="atalhos" popover="auto" className={styles.popover}>
        <h2>Atalhos dos editores</h2>
        <dl>
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys}>
              <dt>{keys}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  )
}
