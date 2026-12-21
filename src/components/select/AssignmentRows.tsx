import { newAssignment, type Assignment } from '../../core/select/options'
import { splitList } from '../../core/select/splitList'
import { Button } from '../ui/Button'
import { CellInput, CellSelect } from './Controls'
import { ASSIGN_KIND_OPTIONS, ASSIGN_PLACEHOLDERS } from './labels'
import { changeRow, removeRow } from './rows'
import styles from './SelectBuilder.module.css'

interface AssignmentRowsProps {
  assignments: Assignment[]
  focusedId: number | null
  onChange: (assignments: Assignment[]) => void
  onAdd: () => void
}

/** Coluna = valor: o SET do UPDATE e as colunas do INSERT. */
export function AssignmentRows({ assignments, focusedId, onChange, onAdd }: AssignmentRowsProps) {
  /** "c_codigo, c_descri" ou uma coluna do Excel viram uma linha por nome. */
  const pasteNames = (assignment: Assignment, text: string) => {
    const names = splitList(text)
    if (names.length < 2 || assignment.column.trim()) return false
    const [first, ...others] = names
    onChange(
      assignments.flatMap((item) =>
        item.id === assignment.id
          ? [{ ...item, column: first }, ...others.map((column) => newAssignment({ column, kind: item.kind }))]
          : [item],
      ),
    )
    return true
  }

  return (
    <ol className={styles.rows}>
      {assignments.map((assignment, index) => {
        const change = (changes: Partial<Assignment>) => onChange(changeRow(assignments, assignment.id, changes))
        const name = `Coluna ${index + 1}`
        const isNull = assignment.kind === 'null'
        return (
          <li key={assignment.id} className={styles.assignRow}>
            <CellInput
              label={`${name}: nome`}
              className={styles.name}
              placeholder="coluna"
              isColumn
              value={assignment.column}
              focused={assignment.id === focusedId}
              onChange={(column) => change({ column })}
              onPasteText={(text) => pasteNames(assignment, text)}
              onEnter={onAdd}
            />
            <span className={styles.equals} aria-hidden="true">
              =
            </span>
            <CellSelect
              label={`${name}: tipo do valor`}
              className={styles.kind}
              title="Como o valor é escrito no SQL"
              options={ASSIGN_KIND_OPTIONS}
              value={assignment.kind}
              onChange={(kind) => change({ kind })}
            />
            <CellInput
              label={`${name}: valor`}
              className={styles.value}
              placeholder={ASSIGN_PLACEHOLDERS[assignment.kind]}
              value={isNull ? '' : assignment.value}
              disabled={isNull}
              onChange={(value) => change({ value })}
              onEnter={onAdd}
            />
            <Button icon="clear" iconOnly onClick={() => onChange(removeRow(assignments, assignment.id, newAssignment))}>
              {`Remover a coluna ${index + 1}`}
            </Button>
          </li>
        )
      })}
    </ol>
  )
}
