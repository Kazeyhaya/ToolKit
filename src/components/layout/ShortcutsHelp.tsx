import { Icon } from '../ui/Icon'
import styles from './ShortcutsHelp.module.css'

const SHORTCUTS: [keys: string, action: string][] = [
  ['Ctrl+Enter', 'Copiar o SQL'],
  ['Ctrl+F', 'Localizar'],
  ['Ctrl+H', 'Localizar e substituir'],
  ['Alt+G', 'Ir para uma linha'],
  ['Ctrl+D', 'Selecionar a próxima ocorrência'],
  ['Ctrl+Clique', 'Acrescentar outro cursor'],
  ['Alt+Arrastar', 'Selecionar um bloco de colunas'],
  ['Clique no número', 'Selecionar a linha; arraste para várias'],
  ['Alt+↑ ou ↓', 'Mover a linha'],
  ['Ctrl+] ou [', 'Aumentar ou diminuir o recuo'],
  ['Tab', 'Recuar, na aba Formatar SQL'],
  ['Ctrl+/', 'Comentar a linha de SQL'],
  ['Esc e depois Tab', 'Sair do editor pelo teclado'],
]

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
