import type { ComponentProps } from 'react'
import styles from './Button.module.css'
import { Icon, type IconName } from './Icon'

interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'quiet' | 'outline'
  icon?: IconName
  /** Mostra só o ícone; o texto vira dica e rótulo para leitores de tela. */
  iconOnly?: boolean
}

export function Button({ variant = 'quiet', icon, iconOnly, children, className, ...props }: ButtonProps) {
  const classes = [styles.button, styles[variant], iconOnly && styles.iconOnly, className]
  const label = iconOnly && typeof children === 'string' ? children : undefined
  return (
    <button type="button" className={classes.filter(Boolean).join(' ')} aria-label={label} title={label} {...props}>
      {icon && <Icon name={icon} />}
      {!iconOnly && children}
    </button>
  )
}
