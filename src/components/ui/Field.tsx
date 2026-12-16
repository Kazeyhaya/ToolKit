import { useId, type ReactNode } from 'react'
import styles from './Fields.module.css'

export interface FieldProps {
  label: string
  hint?: string
  /** Ocupa a linha inteira da seção. */
  wide?: boolean
}

interface FieldShellProps extends FieldProps {
  children: (control: { id: string; className: string; 'aria-describedby'?: string }) => ReactNode
}

/** Rótulo e dica em volta de um controle. Base dos campos de texto, número e seleção. */
export function Field({ label, hint, wide, children }: FieldShellProps) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {children({ id, className: styles.control, 'aria-describedby': hint && hintId })}
      {hint && (
        <span className={styles.hint} id={hintId}>
          {hint}
        </span>
      )}
    </div>
  )
}
