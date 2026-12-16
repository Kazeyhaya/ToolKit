import type { CopyStatus } from '../../hooks/useCopy'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import styles from './CopyButton.module.css'

interface CopyButtonProps {
  label: string
  status: CopyStatus
  disabled: boolean
  variant?: 'primary' | 'outline'
  onCopy: () => void
}

/** Botão de copiar com retorno no próprio texto. A largura não muda quando o texto troca. */
export function CopyButton({ label, status, disabled, variant = 'primary', onCopy }: CopyButtonProps) {
  return (
    <Button
      variant={variant}
      className={status === 'copied' ? styles.copied : undefined}
      disabled={disabled}
      onClick={onCopy}
    >
      <span className={styles.stack} aria-live="polite">
        <span className={styles.label} data-visible={status === 'idle'}>
          <Icon name="copy" /> {label}
        </span>
        <span className={styles.label} data-visible={status === 'copied'}>
          Copiado <Icon name="check" />
        </span>
        <span className={styles.label} data-visible={status === 'failed'}>
          Não copiou
        </span>
      </span>
    </Button>
  )
}
