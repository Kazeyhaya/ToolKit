import { useEffect, useRef, type KeyboardEvent } from 'react'
import { MODE_OPTIONS } from '../../core/modes'
import type { Mode } from '../../core/types'
import styles from './ToolTabs.module.css'

interface ToolTabsProps {
  mode: Mode
  /** Elemento que mostra a ferramenta escolhida. */
  panelId: string
  onChange: (mode: Mode) => void
}

/** Abas das ferramentas. As setas do teclado passam de uma para outra. */
export function ToolTabs({ mode, panelId, onChange }: ToolTabsProps) {
  const tabsRef = useRef<HTMLDivElement>(null)

  // No celular nem todas as abas cabem: a atual precisa estar à vista.
  useEffect(() => {
    tabsRef.current
      ?.querySelector('[aria-selected=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [mode])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const index = MODE_OPTIONS.findIndex((option) => option.value === mode)
    const next = (index + step + MODE_OPTIONS.length) % MODE_OPTIONS.length
    onChange(MODE_OPTIONS[next].value)
    event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next].focus()
  }

  return (
    <div
      ref={tabsRef}
      className={styles.tabs}
      role="tablist"
      aria-label="Ferramentas"
      onKeyDown={handleKeyDown}
    >
      {MODE_OPTIONS.map((option) => {
        const isSelected = option.value === mode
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
