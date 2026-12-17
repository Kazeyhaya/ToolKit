import type { ReactNode } from 'react'
import styles from './OptionsBar.module.css'

interface OptionsBarProps {
  /** Campos de seleção, número e texto. */
  children: ReactNode
  /** Caixas de marcar, numa linha própria. */
  checks?: ReactNode
  /** Botão à direita. */
  action?: ReactNode
}

/** Opções de uma ferramenta simples, em um cartão acima do resultado. */
export function OptionsBar({ children, checks, action }: OptionsBarProps) {
  return (
    <section className={styles.bar} aria-label="Opções">
      <div className={styles.fields}>
        {children}
        {action && <div className={styles.action}>{action}</div>}
      </div>
      {checks && <div className={styles.checks}>{checks}</div>}
    </section>
  )
}
