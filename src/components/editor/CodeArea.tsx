import { useMemo, useRef, type Ref } from 'react'
import styles from './CodeArea.module.css'

interface CodeAreaProps {
  label: string
  value: string
  placeholder?: string
  onChange: (value: string) => void
  ref?: Ref<HTMLTextAreaElement>
}

/** Área de texto com numeração de linhas. */
export function CodeArea({ label, value, placeholder, onChange, ref }: CodeAreaProps) {
  const gutterRef = useRef<HTMLPreElement>(null)

  const lineNumbers = useMemo(() => {
    const total = value.split('\n').length
    return Array.from({ length: total }, (_, index) => index + 1).join('\n')
  }, [value])

  return (
    <div className={styles.area}>
      <div className={styles.gutter} aria-hidden="true">
        <pre ref={gutterRef}>{lineNumbers}</pre>
      </div>
      <textarea
        ref={ref}
        className={styles.input}
        aria-label={label}
        value={value}
        placeholder={placeholder}
        wrap="off"
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        onScroll={(event) => {
          if (gutterRef.current) {
            gutterRef.current.style.transform = `translateY(${-event.currentTarget.scrollTop}px)`
          }
        }}
      />
    </div>
  )
}
