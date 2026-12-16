import { MODE_OPTIONS } from '../../core/modes'
import type { Mode } from '../../core/types'
import { SegmentedControl } from '../ui/SegmentedControl'
import styles from './Header.module.css'
import { ThemeSwitch } from './ThemeSwitch'

interface HeaderProps {
  mode: Mode
  onModeChange: (mode: Mode) => void
}

export function Header({ mode, onModeChange }: HeaderProps) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>Formatador de SQL</h1>
      <SegmentedControl label="Modo" options={MODE_OPTIONS} value={mode} onChange={onModeChange} />
      <div className={styles.theme}>
        <ThemeSwitch />
      </div>
    </header>
  )
}
