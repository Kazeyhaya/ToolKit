import { newOrder, type SelectOrder } from '../../core/select/options'
import { Button } from '../ui/Button'
import { CellInput, CellSelect } from './Controls'
import { changeRow, removeRow } from './rows'
import styles from './SelectBuilder.module.css'

const DIRECTION_OPTIONS = [
  { value: 'asc', label: 'Crescente' },
  { value: 'desc', label: 'Decrescente' },
]

interface OrderRowsProps {
  order: SelectOrder[]
  focusedId: number | null
  onChange: (order: SelectOrder[]) => void
  onAdd: () => void
}

export function OrderRows({ order, focusedId, onChange, onAdd }: OrderRowsProps) {
  return (
    <ol className={styles.rows}>
      {order.map((item, index) => {
        const change = (changes: Partial<SelectOrder>) => onChange(changeRow(order, item.id, changes))
        return (
          <li key={item.id} className={styles.line}>
            <CellInput
              label={`Ordenação ${index + 1}: coluna`}
              className={styles.name}
              placeholder="coluna ou apelido"
              isColumn
              value={item.column}
              focused={item.id === focusedId}
              onChange={(column) => change({ column })}
              onEnter={onAdd}
            />
            <CellSelect
              label={`Ordenação ${index + 1}: sentido`}
              className={styles.direction}
              options={DIRECTION_OPTIONS}
              value={item.descending ? 'desc' : 'asc'}
              onChange={(direction) => change({ descending: direction === 'desc' })}
            />
            <Button icon="clear" iconOnly onClick={() => onChange(removeRow(order, item.id, newOrder))}>
              {`Remover a ordenação ${index + 1}`}
            </Button>
          </li>
        )
      })}
    </ol>
  )
}
