import type { Ref } from 'react'
import { Button } from '../ui/Button'
import { SegmentedControl } from '../ui/SegmentedControl'
import styles from './GridTools.module.css'

interface GridSearchProps {
  value: string
  onChange: (value: string) => void
  ref?: Ref<HTMLInputElement>
}

/** Mostra só as linhas com o texto. Copiar e baixar continuam com a tabela inteira. */
export function GridSearch({ value, onChange, ref }: GridSearchProps) {
  return (
    <input
      ref={ref}
      type="search"
      className={styles.search}
      aria-label="Procurar na tabela"
      placeholder="Procurar"
      title="Mostra só as linhas com o texto. Copiar e baixar levam a tabela inteira."
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

interface GridSwitchProps {
  isGrid: boolean
  onChange: (isGrid: boolean) => void
  isExpanded: boolean
  onExpand: (isExpanded: boolean) => void
}

const VIEWS = [
  { value: 'grid', label: 'Ver em grade', icon: 'table' },
  { value: 'text', label: 'Ver como texto', icon: 'text' },
] as const

/** Grade ou texto, e o botão de ocupar a janela inteira. */
export function GridSwitch({ isGrid, onChange, isExpanded, onExpand }: GridSwitchProps) {
  return (
    <div className={styles.switch}>
      <Button
        iconOnly
        icon={isExpanded ? 'minimize' : 'maximize'}
        aria-pressed={isExpanded}
        onClick={() => onExpand(!isExpanded)}
      >
        {isExpanded ? 'Voltar ao tamanho normal (Esc)' : 'Ampliar'}
      </Button>
      <SegmentedControl
        label="Visualização"
        options={[...VIEWS]}
        value={isGrid ? 'grid' : 'text'}
        onChange={(view) => onChange(view === 'grid')}
      />
    </div>
  )
}
