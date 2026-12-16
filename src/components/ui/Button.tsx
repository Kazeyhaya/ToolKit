import type { ComponentProps } from 'react'
import styles from './Button.module.css'
import { Icon, type IconName } from './Icon'

interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'quiet'
  icon?: IconName
}

export function Button({ variant = 'quiet', icon, children, ...props }: ButtonProps) {
  return (
    <button type="button" className={`${styles.button} ${styles[variant]}`} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}
