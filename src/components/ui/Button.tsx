import type { ComponentProps } from 'react'
import styles from './Button.module.css'
import { Icon, type IconName } from './Icon'

interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'quiet' | 'outline'
  icon?: IconName
  /** Mostra só o ícone; o texto vira dica e rótulo para leitores de tela. */
  iconOnly?: boolean
  /** Mostra só o ícone quando o cartão em volta é estreito. */
  compact?: boolean
}

export function Button({ variant = 'quiet', icon, iconOnly, compact, children, className, ...props }: ButtonProps) {
  const classes = [styles.button, styles[variant], iconOnly && styles.iconOnly, compact && styles.compact, className]
  const label = (iconOnly || compact) && typeof children === 'string' ? children : undefined
  return (
    <button type="button" className={classes.filter(Boolean).join(' ')} aria-label={label} title={label} {...props}>
      {icon && <Icon name={icon} />}
      {!iconOnly && (compact ? <span>{children}</span> : children)}
    </button>
  )
}
