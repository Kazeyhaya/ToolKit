import type { KeyboardEvent } from 'react'
import styles from './ToolTabs.module.css'

interface ToolTabsProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T
  /** Elemento que mostra a opção escolhida. */
  panelId: string
  onChange: (value: T) => void
}

/** Divisões de uma ferramenta, em abas. As setas do teclado passam de uma para outra. */
export function ToolTabs<T extends string>({
  label,
  options,
  value,
  panelId,
  onChange,
}: ToolTabsProps<T>) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = options.findIndex((option) => option.value === value)
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next].focus()
  }

  return (
    <div
      className={styles.tabs}
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
    >
      {options.map((option) => {
        const isSelected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={isSelected}
            aria-controls={panelId}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
