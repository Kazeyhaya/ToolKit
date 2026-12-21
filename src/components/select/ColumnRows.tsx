import { acceptsTrim, newColumn, type SelectColumn } from '../../core/select/options'
import { splitList } from '../../core/select/splitList'
import { Button } from '../ui/Button'
import { CellInput, CellSelect, TrimButton } from './Controls'
import { FUNCTION_OPTIONS } from './labels'
import { changeRow, removeRow } from './rows'
import styles from './SelectBuilder.module.css'

interface ColumnRowsProps {
  columns: SelectColumn[]
  /** Linha recém-criada, que recebe o foco. */
  focusedId: number | null
  onChange: (columns: SelectColumn[]) => void
  onAdd: () => void
}

export function ColumnRows({ columns, focusedId, onChange, onAdd }: ColumnRowsProps) {
  /** "c_codigo, c_descri" ou uma coluna do Excel viram uma linha por nome. */
  const pasteNames = (column: SelectColumn, text: string) => {
    const names = splitList(text)
    if (names.length < 2 || column.name.trim()) return false
    const [first, ...others] = names
    onChange(
      columns.flatMap((item) =>
        item.id === column.id
          ? [{ ...item, name: first }, ...others.map((name) => newColumn({ name, trim: item.trim }))]
          : [item],
      ),
    )
    return true
  }

  return (
    <ol className={styles.rows}>
      {columns.map((column, index) => {
        const change = (changes: Partial<SelectColumn>) => onChange(changeRow(columns, column.id, changes))
        const name = `Coluna ${index + 1}`
        return (
          <li key={column.id} className={styles.columnRow}>
            <CellInput
              label={`${name}: nome`}
              className={styles.name}
              placeholder={column.fn === 'count' ? 'todas as linhas' : 'coluna'}
              isColumn
              value={column.name}
              focused={column.id === focusedId}
              onChange={(value) => change({ name: value })}
              onPasteText={(text) => pasteNames(column, text)}
              onEnter={onAdd}
            />
            <TrimButton
              label={`${name}: TRIM`}
              pressed={column.trim}
              disabled={!acceptsTrim(column.fn)}
              onChange={(trim) => change({ trim })}
            />
            <CellSelect
              label={`${name}: função`}
              className={styles.fn}
              options={FUNCTION_OPTIONS}
              value={column.fn}
              onChange={(fn) => change({ fn })}
            />
            <CellInput
              label={`${name}: apelido`}
              className={styles.alias}
              placeholder="apelido"
              value={column.alias}
              onChange={(alias) => change({ alias })}
              onEnter={onAdd}
            />
            <Button icon="clear" iconOnly onClick={() => onChange(removeRow(columns, column.id, newColumn))}>
              {`Remover a coluna ${index + 1}`}
            </Button>
          </li>
        )
      })}
    </ol>
  )
}
