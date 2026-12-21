import { useId, useMemo } from 'react'
import type { Settings } from '../../core/settings'
import {
  buildTemplate,
  findTemplate,
  initialValues,
  TEMPLATES,
  visibleFields,
  type TemplateField,
  type TemplateId,
  type TemplateOptions,
} from '../../core/templates/templates'
import { useDatabaseStatus, useQuery } from '../../hooks/useDatabase'
import type { EditorToolProps } from '../editor/editorTool'
import { OutputPanel } from '../editor/OutputPanel'
import { QueryResult } from '../select/QueryResult'
import { ResultSummary } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { Panel } from '../ui/Panel'
import { SelectField } from '../ui/SelectField'
import fields from '../ui/Fields.module.css'
import { TextField } from '../ui/TextField'
import styles from './TemplatesTool.module.css'

const TEMPLATE_OPTIONS = TEMPLATES.map(({ id, name, changes }) => ({ value: id, label: changes ? name : `${name} (só consulta)` }))

interface TemplatesToolProps extends Pick<EditorToolProps, 'summary' | 'outputView' | 'onOutputViewChange'> {
  settings: Settings
  state: TemplateOptions
  onChange: (changes: Partial<TemplateOptions>) => void
}

/** Ferramenta "Modelos de script": o script que a equipe repete, a partir de poucos campos. */
export function TemplatesTool({ settings, state, onChange, summary, outputView, onOutputViewChange }: TemplatesToolProps) {
  const template = findTemplate(state.template)
  const result = useMemo(() => buildTemplate(state, settings), [state, settings])
  const database = useDatabaseStatus()
  const query = useQuery()
  const runnable = result.runSql ?? ''
  const values = state.values
  const setValue = (id: string, value: string) => onChange({ values: { ...values, [id]: value } })
  const isFilled = template.fields.some(({ id, initial }) => (values[id] ?? '') !== initial)

  const field = ({ id, label, kind, placeholder, hint, options }: TemplateField) => {
    const value = values[id] ?? ''
    const isMissing = result.missing === label
    if (kind === 'choice' && options) {
      return <SelectField key={id} label={label} value={value} options={options} onChange={(next) => setValue(id, next)} />
    }
    if (kind === 'codes') {
      return (
        <CodesField
          key={id}
          label={label}
          hint={hint}
          placeholder={placeholder}
          value={value}
          invalid={isMissing}
          onChange={(next) => setValue(id, next)}
        />
      )
    }
    return (
      <TextField
        key={id}
        label={label}
        hint={hint}
        placeholder={placeholder}
        value={value}
        invalid={isMissing}
        onChange={(next) => setValue(id, next)}
      />
    )
  }

  const sqlPanel = (
    <OutputPanel
      title="Script pronto"
      description="Muda enquanto você preenche. Confira antes de executar no banco do cliente."
      editorLabel="Script gerado"
      text={result.sql}
      language="sql"
      empty={
        result.blocked
          ? { icon: 'error', tone: 'error', title: 'Não dá para montar o script', text: result.blocked }
          : { icon: 'template', title: 'O script aparece aqui', text: result.missing ? `Preencha: ${result.missing}.` : '' }
      }
      fileName={`${template.id}.sql`}
      noun="script"
      stats={result.stats}
      blocked={result.blocked}
      view={outputView}
      onViewChange={onOutputViewChange}
    />
  )

  return (
    <>
      <div className={styles.panels}>
        <Panel
          title="Modelo"
          actions={
            isFilled && (
              <Button compact icon="trash" onClick={() => onChange({ values: initialValues(template) })}>
                Limpar
              </Button>
            )
          }
        >
          <div className={styles.form}>
            <section className={styles.section}>
              <SelectField
                label="Script"
                value={state.template}
                options={TEMPLATE_OPTIONS}
                onChange={(next: TemplateId) => onChange({ template: next, values: initialValues(findTemplate(next)) })}
              />
              <p className={styles.description}>{template.description}</p>
            </section>
            <section className={`${styles.section} ${styles.fields}`} aria-label="Campos do modelo">
              {visibleFields(template, values).map(field)}
            </section>
            {template.changes && (
              <section className={styles.section} aria-label="Segurança">
                <CheckField
                  label="SELECT de conferência antes"
                  checked={state.preview}
                  onChange={(preview) => onChange({ preview })}
                />
                <CheckField
                  label="Copiar a tabela antes de alterar"
                  checked={state.backup}
                  onChange={(backup) => onChange({ backup })}
                />
                <CheckField
                  label="Usar transação (BEGIN, ROLLBACK ou COMMIT)"
                  checked={state.transaction}
                  onChange={(transaction) => onChange({ transaction })}
                />
              </section>
            )}
          </div>
        </Panel>
        {database ? (
          <div className={styles.output}>
            {sqlPanel}
            <QueryResult
              database={database}
              sql={runnable}
              title={template.changes ? 'Linhas que o script altera' : 'Resultado'}
              purpose={template.changes ? 'Executar roda só o SELECT de conferência: nada é alterado.' : undefined}
              blocked={result.blocked ?? (runnable ? undefined : 'Preencha os campos do modelo.')}
              state={query.state}
              onRun={() => void query.run(runnable)}
              onCancel={query.cancel}
              view={outputView}
              onViewChange={onOutputViewChange}
            />
          </div>
        ) : (
          sqlPanel
        )}
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: () => {} }]} />
    </>
  )
}

interface CodesFieldProps {
  label: string
  hint?: string
  placeholder?: string
  value: string
  invalid: boolean
  onChange: (value: string) => void
}

/** Lista colada do Excel: um código por linha. */
function CodesField({ label, hint, placeholder, value, invalid, onChange }: CodesFieldProps) {
  const id = useId()
  return (
    <div className={`${fields.field} ${fields.wide}`}>
      <label className={fields.label} htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className={`${fields.control} ${styles.codes}`}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={hint && `${id}-hint`}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && (
        <span id={`${id}-hint`} className={fields.hint}>
          {hint}
        </span>
      )}
    </div>
  )
}
