import type { ToolMode } from '../../core/types'
import { findTool } from '../layout/tools'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import styles from './HelpButton.module.css'
import { TOOL_HELP } from './helpContent'
import { HelpSteps } from './HelpSteps'

const ID = 'ajuda-da-ferramenta'

interface HelpButtonProps {
  mode: ToolMode
  onOpenHelp: () => void
}

/** Ícone ao lado do nome da ferramenta, com o que ela faz e como usar. */
export function HelpButton({ mode, onOpenHelp }: HelpButtonProps) {
  const { label, description } = findTool(mode)
  const { when } = TOOL_HELP[mode]
  const title = `Como usar ${label}`
  return (
    <>
      <button type="button" className={styles.trigger} popoverTarget={ID} aria-label={title} title={title}>
        <Icon name="help" size={20} />
      </button>
      <div id={ID} popover="auto" className={styles.popover} role="dialog" aria-label={title}>
        <header className={styles.header}>
          <h2>{label}</h2>
          <button type="button" popoverTarget={ID} popoverTargetAction="hide" aria-label="Fechar a ajuda" title="Fechar">
            <Icon name="clear" />
          </button>
        </header>
        <p>{description}</p>
        <p className={styles.when}>
          <strong>Quando usar:</strong> {when}
        </p>
        <HelpSteps mode={mode} />
        <Button
          variant="outline"
          onClick={() => {
            document.getElementById(ID)?.hidePopover()
            onOpenHelp()
          }}
        >
          Ver a ajuda do site todo
        </Button>
      </div>
    </>
  )
}
