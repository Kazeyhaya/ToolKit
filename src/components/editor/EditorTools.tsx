import type { EditorView } from '../../hooks/useLayout'
import { Button } from '../ui/Button'
import styles from './EditorTools.module.css'

interface EditorToolsProps {
  view: EditorView
  onViewChange: (changes: Partial<EditorView>) => void
  onSearch: () => void
}

/** Busca, quebra de linha e minimapa de um editor. */
export function EditorTools({ view, onViewChange, onSearch }: EditorToolsProps) {
  return (
    <div className={styles.tools} role="group" aria-label="Opções do editor">
      <Button icon="search" title="Localizar (Ctrl+F)" onClick={onSearch}>
        <span>Localizar</span>
      </Button>
      <Button
        icon="wrap"
        title="Quebrar linhas longas"
        aria-pressed={view.wrap}
        onClick={() => onViewChange({ wrap: !view.wrap })}
      >
        <span>Quebrar linhas</span>
      </Button>
      <Button
        icon="minimap"
        title="Mostrar o minimapa"
        aria-pressed={view.minimap}
        onClick={() => onViewChange({ minimap: !view.minimap })}
      >
        <span>Minimapa</span>
      </Button>
    </div>
  )
}
