import type { ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import styles from './SettingsGroup.module.css'

interface SettingsGroupProps {
  title: string
  defaultOpen?: boolean
  children: ReactNode
}

/** Grupo de parâmetros que abre e fecha. Os campos se distribuem em duas colunas. */
export function SettingsGroup({ title, defaultOpen = true, children }: SettingsGroupProps) {
  return (
    <details className={styles.group} open={defaultOpen}>
      <summary className={styles.title}>
        {title}
        <Icon name="chevron" size={18} />
      </summary>
      <div className={styles.fields}>{children}</div>
    </details>
  )
}
