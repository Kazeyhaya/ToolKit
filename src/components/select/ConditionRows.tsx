import {
  isLike,
  isList,
  kindOf,
  needsValue,
  newCondition,
  type SelectCondition,
} from '../../core/select/options'
import { Button } from '../ui/Button'
import fields from '../ui/Fields.module.css'
import { CellInput, CellSelect, TrimButton } from './Controls'
import { JOINER_OPTIONS, KIND_OPTIONS, KIND_PLACEHOLDERS, OPERATOR_OPTIONS } from './labels'
import { changeRow, removeRow } from './rows'
import styles from './SelectBuilder.module.css'

interface ConditionRowsProps {
  conditions: SelectCondition[]
  focusedId: number | null
  onChange: (conditions: SelectCondition[]) => void
}

export function ConditionRows({ conditions, focusedId, onChange }: ConditionRowsProps) {
  return (
    <ol className={styles.rows}>
      {conditions.map((condition, index) => {
        const change = (changes: Partial<SelectCondition>) => onChange(changeRow(conditions, condition.id, changes))
        const name = `Condição ${index + 1}`
        const { operator } = condition
        return (
          <li key={condition.id} className={styles.conditionRow}>
            <div className={styles.line}>
              {index === 0 ? (
                <span className={styles.joiner}>Onde</span>
              ) : (
                <CellSelect
                  label={`${name}: ligação`}
                  className={styles.joiner}
                  options={JOINER_OPTIONS}
                  value={condition.joiner}
                  onChange={(joiner) => change({ joiner })}
                />
              )}
              <CellInput
                label={`${name}: coluna`}
                className={styles.name}
                placeholder="coluna"
                isColumn
                value={condition.column}
                focused={condition.id === focusedId}
                onChange={(column) => change({ column })}
              />
              <TrimButton label={`${name}: TRIM`} pressed={condition.trim} onChange={(trim) => change({ trim })} />
              <CellSelect
                label={`${name}: comparação`}
                className={styles.operator}
                options={OPERATOR_OPTIONS}
                value={operator}
                onChange={(next) => change({ operator: next })}
              />
              <Button icon="clear" iconOnly onClick={() => onChange(removeRow(conditions, condition.id, newCondition))}>
                {`Remover a condição ${index + 1}`}
              </Button>
            </div>
            {needsValue(operator) && (
              <div className={styles.line}>
                <CellSelect
                  label={`${name}: tipo do valor`}
                  className={styles.kind}
                  title={isLike(operator) ? 'O LIKE só compara textos' : 'Como o valor é escrito no SQL'}
                  disabled={isLike(operator)}
                  options={KIND_OPTIONS}
                  value={kindOf(condition)}
                  onChange={(kind) => change({ kind })}
                />
                <ValueField name={name} condition={condition} onChange={change} />
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

interface ValueFieldProps {
  name: string
  condition: SelectCondition
  onChange: (changes: Partial<SelectCondition>) => void
}

function ValueField({ name, condition, onChange }: ValueFieldProps) {
  const { operator, value, valueTo } = condition
  const kind = kindOf(condition)

  if (isList(operator)) {
    return (
      // Um campo de uma linha juntaria os valores colados do Excel: 7349 e 389 virariam 7349389.
      <textarea
        className={`${fields.control} ${styles.list}`}
        aria-label={`${name}: lista de valores`}
        placeholder={kind === 'number' ? 'ex.: 1; 2; 10,5' : 'separados por vírgula ou um por linha'}
        rows={1}
        spellCheck={false}
        value={value}
        onChange={(event) => onChange({ value: event.target.value })}
      />
    )
  }

  const placeholder = KIND_PLACEHOLDERS[kind]
  return (
    <>
      <CellInput
        label={`${name}: valor`}
        className={styles.value}
        placeholder={placeholder}
        value={value}
        onChange={(next) => onChange({ value: next })}
      />
      {operator === 'between' && (
        <>
          <span className={styles.until}>e</span>
          <CellInput
            label={`${name}: valor final`}
            className={styles.value}
            placeholder={placeholder}
            value={valueTo}
            onChange={(next) => onChange({ valueTo: next })}
          />
        </>
      )}
    </>
  )
}
