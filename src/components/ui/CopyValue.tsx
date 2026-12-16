import { useCopy } from '../../hooks/useCopy'
import { Button } from './Button'
import styles from './CopyValue.module.css'

/** Ícone de copiar ao lado de um dado. O texto continua livre para ser selecionado. */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const { status, copy } = useCopy()
  return (
    <>
      <Button
        icon={status === 'idle' ? 'copy' : status === 'copied' ? 'check' : 'error'}
        iconOnly
        className={styles.copy}
        data-status={status}
        onClick={() => void copy(value)}
      >
        {`Copiar ${label}`}
      </Button>
      <span className="sr-only" aria-live="polite">
        {status === 'copied' && 'Copiado'}
        {status === 'failed' && 'Não copiou'}
      </span>
    </>
  )
}
