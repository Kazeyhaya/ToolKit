import { useEffect, useRef, type KeyboardEvent } from 'react'
import styles from './ToolTabs.module.css'

interface ToolTabsProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T
  /** "sub" é a versão discreta, para as divisões de uma ferramenta. */
  variant?: 'main' | 'sub'
  /** Elemento que mostra a ferramenta escolhida. */
  panelId: string
  onChange: (value: T) => void
}

/** Abas. As setas do teclado passam de uma para outra. */
export function ToolTabs<T extends string>({
  label,
  options,
  value,
  variant = 'main',
  panelId,
  onChange,
}: ToolTabsProps<T>) {
  const tabsRef = useRef<HTMLDivElement>(null)

  // No celular nem todas as abas cabem: a atual precisa estar à vista.
  useEffect(() => {
    tabsRef.current
      ?.querySelector('[aria-selected=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [value])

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
      ref={tabsRef}
      className={styles.tabs}
      role="tablist"
      data-variant={variant}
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
