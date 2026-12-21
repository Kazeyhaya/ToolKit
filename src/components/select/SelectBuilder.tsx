import { useId, useState, type ReactNode } from 'react'
import type { SchemaColumn, SchemaTable } from '../../core/database/types'
import { ALL_ROWS_LABEL, COMMAND_NAMES } from '../../core/select/buildCommand'
import {
  acceptsTrim,
  createExample,
  createSelect,
  hasMixedJoiners,
  isBlankAssignment,
  newAssignment,
  newColumn,
  newCondition,
  newOrder,
  type SelectOptions,
} from '../../core/select/options'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { Panel } from '../ui/Panel'
import { SegmentedControl } from '../ui/SegmentedControl'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import { AssignmentRows } from './AssignmentRows'
import { ColumnRows } from './ColumnRows'
import { ConditionRows } from './ConditionRows'
import { BINDING_OPTIONS, COMMAND_OPTIONS } from './labels'
import { OrderRows } from './OrderRows'
import styles from './SelectBuilder.module.css'
import { ColumnSuggestions } from './suggestions'

interface SelectBuilderProps {
  options: SelectOptions
  onChange: (changes: Partial<SelectOptions>) => void
  /** Do banco de teste, no servidor da empresa. */
  suggestions?: { tables: SchemaTable[]; columns: SchemaColumn[] }
}

/** Formulário do comando, na ordem em que o SQL é escrito. */
export function SelectBuilder({ options, onChange, suggestions }: SelectBuilderProps) {
  const listId = useId()
  const { command, columns, conditions, order, assignments } = options
  const [focusedId, setFocusedId] = useState<number | null>(null)
  const isSelect = command === 'select'
  const hasWhere = command !== 'insert'

  const isEmpty =
    !options.table &&
    columns.every(({ name }) => !name) &&
    conditions.every(({ column, value }) => !column && !value) &&
    assignments.every(isBlankAssignment)

  const addColumn = () => {
    // Quem escreve uma coluna com TRIM costuma querer TRIM na próxima.
    const column = newColumn({ trim: columns.at(-1)?.trim })
    setFocusedId(column.id)
    onChange({ columns: [...columns, column] })
  }
  const addCondition = () => {
    const condition = newCondition({ joiner: conditions.length > 1 ? conditions.at(-1)!.joiner : 'and' })
    setFocusedId(condition.id)
    onChange({ conditions: [...conditions, condition] })
  }
  const addAssignment = () => {
    const item = newAssignment({ kind: assignments.at(-1)?.kind === 'null' ? 'text' : assignments.at(-1)?.kind })
    setFocusedId(item.id)
    onChange({ assignments: [...assignments, item] })
  }
  const addOrder = () => {
    const item = newOrder()
    setFocusedId(item.id)
    onChange({ order: [...order, item] })
  }

  const trimmable = columns.filter(({ fn }) => acceptsTrim(fn))
  const hasAllTrim = trimmable.length > 0 && trimmable.every(({ trim }) => trim)

  return (
    <ColumnSuggestions value={suggestions?.columns.length ? `${listId}-columns` : undefined}>
      <Panel
        title="Comando"
        actions={
          isEmpty ? (
            <Button variant="outline" onClick={() => onChange(createExample(command))}>
              Usar exemplo
            </Button>
          ) : (
            <Button compact icon="trash" onClick={() => onChange(createSelect(command))}>
              Limpar
            </Button>
          )
        }
      >
        <div className={styles.builder}>
          <section className={`${styles.section} ${styles.command}`} aria-label="Tipo de comando">
            {/* A tabela e as condições continuam ao trocar: dá para conferir com SELECT e depois alterar.
              Só a confirmação de alterar a tabela inteira é desfeita: ela vale para um comando, não para o outro. */}
            <SegmentedControl
              label="Tipo de comando"
              options={COMMAND_OPTIONS}
              value={command}
              onChange={(next) => onChange({ command: next, allRows: false })}
            />
          </section>
          <section className={styles.section} aria-label="Tabela">
            <div className={isSelect ? styles.table : undefined}>
              <TextField
                label="Tabela"
                placeholder="ex.: a_produt"
                list={suggestions && `${listId}-tables`}
                value={options.table}
                onChange={(table) => onChange({ table })}
              />
              {isSelect && (
                <TextField
                  label="Apelido"
                  placeholder="opcional"
                  value={options.tableAlias}
                  onChange={(tableAlias) => onChange({ tableAlias })}
                />
              )}
            </div>
          </section>

          {!isSelect && command !== 'delete' && (
            <Section
              title={command === 'update' ? 'Alterar (SET)' : 'Valores'}
              note={command === 'update' ? 'O valor novo de cada coluna.' : 'Uma coluna por linha, na ordem do INSERT.'}
              actions={
                <Button variant="outline" onClick={addAssignment}>
                  + Coluna
                </Button>
              }
            >
              <AssignmentRows
                assignments={assignments}
                focusedId={focusedId}
                onChange={(next) => onChange({ assignments: next })}
                onAdd={addAssignment}
              />
            </Section>
          )}

          {isSelect && (
            <Section
              title="Colunas"
              note="Sem nenhuma, traz todas (*)."
              actions={
                <>
                  <Button
                    variant="outline"
                    aria-pressed={hasAllTrim}
                    onClick={() => onChange({ columns: columns.map((column) => ({ ...column, trim: !hasAllTrim })) })}
                  >
                    TRIM em todas
                  </Button>
                  <Button variant="outline" onClick={addColumn}>
                    + Coluna
                  </Button>
                </>
              }
            >
              <ColumnRows columns={columns} focusedId={focusedId} onChange={(next) => onChange({ columns: next })} onAdd={addColumn} />
              <CheckField
                label="Sem linhas repetidas (DISTINCT)"
                checked={options.distinct}
                onChange={(distinct) => onChange({ distinct })}
              />
            </Section>
          )}

          {hasWhere && (
            <Section
              title="Condições (WHERE)"
              actions={
                <Button variant="outline" onClick={addCondition}>
                  + Condição
                </Button>
              }
            >
              <ConditionRows conditions={conditions} focusedId={focusedId} onChange={(next) => onChange({ conditions: next })} />
              {hasMixedJoiners(conditions) && (
                <SelectField
                  label="Avaliar primeiro"
                  options={BINDING_OPTIONS}
                  value={options.binding}
                  onChange={(binding) => onChange({ binding })}
                />
              )}
              <CheckField
                label="Ignorar maiúsculas e minúsculas nos textos"
                checked={options.ignoreCase}
                onChange={(ignoreCase) => onChange({ ignoreCase })}
              />
            </Section>
          )}

          {!isSelect && (
            <Section title="Segurança">
              {hasWhere && (
                <>
                  <CheckField
                    label={`${ALL_ROWS_LABEL[command]}, sem WHERE`}
                    checked={options.allRows}
                    onChange={(allRows) => onChange({ allRows })}
                  />
                  <CheckField
                    label={`SELECT de conferência antes do ${COMMAND_NAMES[command]}`}
                    checked={options.preview}
                    onChange={(preview) => onChange({ preview })}
                  />
                </>
              )}
              <CheckField
                label="Dentro de uma transação (ROLLBACK ou COMMIT no fim)"
                checked={options.transaction}
                onChange={(transaction) => onChange({ transaction })}
              />
            </Section>
          )}

          {isSelect && (
            <>
              <Section title="Agrupamento">
                <div className={styles.pair}>
                  <TextField
                    label="Agrupar por (GROUP BY)"
                    placeholder="automático"
                    value={options.groupBy}
                    onChange={(groupBy) => onChange({ groupBy })}
                  />
                  <TextField
                    label="Filtrar grupos (HAVING)"
                    placeholder="ex.: COUNT(*) > 1"
                    value={options.having}
                    onChange={(having) => onChange({ having })}
                  />
                </div>
              </Section>

              <Section
                title="Ordenar por (ORDER BY)"
                actions={
                  <Button variant="outline" onClick={addOrder}>
                    + Ordenação
                  </Button>
                }
              >
                <OrderRows order={order} focusedId={focusedId} onChange={(next) => onChange({ order: next })} onAdd={addOrder} />
              </Section>

              <Section title="Limite de linhas (LIMIT)">
                <div className={styles.pair}>
                  <NumberField
                    label="Trazer no máximo"
                    hint="0 traz todas."
                    max={10_000_000}
                    value={options.limit}
                    onChange={(limit) => onChange({ limit })}
                  />
                  <NumberField
                    label="Pular as primeiras"
                    hint="Para ver a próxima página."
                    max={10_000_000}
                    value={options.offset}
                    onChange={(offset) => onChange({ offset })}
                  />
                </div>
              </Section>
            </>
          )}
        </div>
        {suggestions && (
          <>
            <datalist id={`${listId}-tables`}>
              {suggestions.tables.map((table) => (
                <option key={table.name} value={table.name} label={`${table.columns.length} colunas`} />
              ))}
            </datalist>
            <datalist id={`${listId}-columns`}>
              {suggestions.columns.map((column) => (
                <option key={column.name} value={column.name} label={column.type} />
              ))}
            </datalist>
          </>
        )}
      </Panel>
    </ColumnSuggestions>
  )
}

interface SectionProps {
  title: string
  note?: string
  actions?: ReactNode
  children: ReactNode
}

function Section({ title, note, actions, children }: SectionProps) {
  return (
    <section className={styles.section} aria-label={title}>
      <header className={styles.heading}>
        <h3>{title}</h3>
        {note && <p>{note}</p>}
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      {children}
    </section>
  )
}
