import type { ReactNode } from 'react'
import styles from './Button.module.css'
import { Icon, type IconName } from './Icon'

interface ButtonLinkProps {
  href: string
  icon?: IconName
  /** Nome completo para leitores de tela, quando o texto sozinho não basta. */
  label?: string
  className?: string
  children: ReactNode
}

/** Link com aparência de botão. Abre em outra aba e não conta ao destino de onde a pessoa veio. */
export function ButtonLink({ href, icon, label, className, children }: ButtonLinkProps) {
  return (
    <a
      className={[styles.button, styles.outline, styles.link, className].filter(Boolean).join(' ')}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
    >
      {icon && <Icon name={icon} />}
      {children}
    </a>
  )
}
