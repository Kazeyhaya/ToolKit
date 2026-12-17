import { useState, type ReactNode } from 'react'
import {
  acceptsTrim,
  createExample,
  createSelect,
  hasMixedJoiners,
  newColumn,
  newCondition,
  newOrder,
  type SelectOptions,
} from '../../core/select/options'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { NumberField } from '../ui/NumberField'
import { Panel } from '../ui/Panel'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import { ColumnRows } from './ColumnRows'
import { ConditionRows } from './ConditionRows'
import { BINDING_OPTIONS } from './labels'
import { OrderRows } from './OrderRows'
import styles from './SelectBuilder.module.css'

interface SelectBuilderProps {
  options: SelectOptions
  onChange: (changes: Partial<SelectOptions>) => void
}

/** Formulário da consulta, na ordem em que o SQL é escrito. */
export function SelectBuilder({ options, onChange }: SelectBuilderProps) {
  const { columns, conditions, order } = options
  const [focusedId, setFocusedId] = useState<number | null>(null)

  const isEmpty =
    !options.table && columns.every(({ name }) => !name) && conditions.every(({ column, value }) => !column && !value)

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
  const addOrder = () => {
    const item = newOrder()
    setFocusedId(item.id)
    onChange({ order: [...order, item] })
  }

  const trimmable = columns.filter(({ fn }) => acceptsTrim(fn))
  const hasAllTrim = trimmable.length > 0 && trimmable.every(({ trim }) => trim)

  return (
    <Panel
      title="Consulta"
      actions={
        isEmpty ? (
          <Button variant="outline" onClick={() => onChange(createExample())}>
            Usar exemplo
          </Button>
        ) : (
          <Button compact icon="trash" onClick={() => onChange(createSelect())}>
            Limpar
          </Button>
        )
      }
    >
      <div className={styles.builder}>
        <section className={styles.section} aria-label="Tabela">
          <div className={styles.table}>
            <TextField
              label="Tabela"
              placeholder="ex.: a_produt"
              value={options.table}
              onChange={(table) => onChange({ table })}
            />
            <TextField
              label="Apelido"
              placeholder="opcional"
              value={options.tableAlias}
              onChange={(tableAlias) => onChange({ tableAlias })}
            />
          </div>
        </section>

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
      </div>
    </Panel>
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
