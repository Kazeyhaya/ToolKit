import { useLayoutEffect, useRef, type ReactNode } from 'react'
import styles from './Panel.module.css'

interface PanelProps {
  title: string
  /** Número ao lado do título. */
  count?: number
  description?: string
  /** Botões à direita do título. */
  actions?: ReactNode
  /** Faixa de status embaixo do conteúdo. */
  footer?: ReactNode
  /** Ocupa a janela inteira, por cima da página. */
  isExpanded?: boolean
  children: ReactNode
}

/** Área de trabalho com título, ações e faixa de status. */
export function Panel({ title, count, description, actions, footer, isExpanded = false, children }: PanelProps) {
  const ref = useRef<HTMLElement>(null)

  // Como popover, o painel fica acima de tudo sem sair do lugar no React: nada é remontado.
  useLayoutEffect(() => {
    const panel = ref.current
    if (!isExpanded || !panel) return
    panel.popover = 'manual'
    panel.showPopover()
    return () => {
      panel.hidePopover()
      panel.popover = null
    }
  }, [isExpanded])

  return (
    <section ref={ref} className={styles.panel} aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          {title}
          {count !== undefined && <span className={styles.count}>{count.toLocaleString('pt-BR')}</span>}
        </h2>
        {actions && <div className={styles.actions}>{actions}</div>}
        {description && <p className={styles.description}>{description}</p>}
      </header>
      {children}
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </section>
  )
}
