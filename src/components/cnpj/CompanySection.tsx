import { useState, type ReactNode } from 'react'
import type { CompanySection as Section } from '../../core/cnpj/company'
import { Button } from '../ui/Button'
import { CopyValue } from '../ui/CopyValue'
import styles from './CompanySection.module.css'

/** Listas maiores que isto começam resumidas: há empresas com dezenas de sócios. */
const VISIBLE_FIELDS = 8

interface CompanySectionProps {
  section: Section
  /** Link à direita do título. */
  action?: ReactNode
}

export function CompanySection({ section, action }: CompanySectionProps) {
  const { id, title, count, fields } = section
  const [showAll, setShowAll] = useState(false)
  const isLong = fields.length > VISIBLE_FIELDS + 1
  const visible = isLong && !showAll ? fields.slice(0, VISIBLE_FIELDS) : fields

  return (
    <section className={styles.section} data-section={id} aria-label={title}>
      <header className={styles.header}>
        <h3 className={styles.title}>
          {title}
          {count !== undefined && <span className={styles.count}>{count}</span>}
        </h3>
        {action}
      </header>
      {fields.length === 0 && <p className={styles.empty}>Nada informado na Receita Federal.</p>}
      <dl className={styles.fields}>
        {visible.map(({ label, value, detail, copiesLabel }, index) => (
          <div key={index} className={styles.field}>
            <dt>
              {label} {copiesLabel && <CopyValue label={`o código ${label}`} value={label} />}
            </dt>
            {value ? (
              <dd>
                <div className={styles.value}>
                  <span>{value}</span>
                  {!copiesLabel && <CopyValue label={label} value={value} />}
                </div>
                {detail && <div className={styles.detail}>{detail}</div>}
              </dd>
            ) : (
              <dd className={styles.empty}>Não informado</dd>
            )}
          </div>
        ))}
      </dl>
      {isLong && (
        <Button className={styles.more} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Mostrar menos' : `Mostrar todos (${fields.length})`}
        </Button>
      )}
    </section>
  )
}
