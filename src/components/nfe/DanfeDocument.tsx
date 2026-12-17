import { useState } from 'react'
import { groupKey } from '../../core/nfe/accessKey'
import type { Danfe, DanfeField, DanfeItem, DanfeSection } from '../../core/nfe/danfe'
import { Button } from '../ui/Button'
import { CopyValue } from '../ui/CopyValue'
import { Icon } from '../ui/Icon'
import styles from './DanfeDocument.module.css'

/** Listas maiores começam resumidas, para a tela abrir na hora. Tudo pode ser mostrado. */
const FIRST_ITEMS = 100
const FIRST_FIELDS = 60

/** A nota em seções, na ordem do DANFE: partes, impostos, transporte, produtos e observações. */
export function DanfeDocument({ danfe }: { danfe: Danfe }) {
  const { label, identification, before, items, additional, notes } = danfe
  const [issuer, ...sections] = before
  return (
    <article className={styles.document} aria-label={label}>
      <Heading danfe={danfe} />
      <Section section={identification} />
      <Section section={issuer} />
      {sections.map((section) =>
        section.id === 'totals' ? <Totals key={section.id} section={section} /> : <Section key={section.id} section={section} />,
      )}
      <Items items={items} />
      {additional.map((section) => (
        <Section key={section.id} section={section} />
      ))}
      {notes.map(({ title, text }) => (
        <section key={title} className={styles.section} aria-label={title}>
          <h3>{title}</h3>
          <p className={styles.note}>{text}</p>
        </section>
      ))}
    </article>
  )
}

/** Quem emitiu, qual é a nota, quanto vale e se foi autorizada. */
function Heading({ danfe: { label, isTest, situation, heading } }: { danfe: Danfe }) {
  const { issuer, number, series, key, total } = heading
  return (
    <header className={styles.heading}>
      <div className={styles.summary}>
        <div className={styles.issuer}>
          <span className={styles.caption}>Emitente</span>
          <h3>{issuer || 'Não informado'}</h3>
        </div>
        <dl className={styles.figures}>
          <div>
            <dt>{label.split(' ')[0]}</dt>
            <dd>{number || '—'}</dd>
          </div>
          <div>
            <dt>Série</dt>
            <dd>{series || '—'}</dd>
          </div>
          <div className={styles.total}>
            <dt>Valor total</dt>
            <dd>{total || 'Não informado'}</dd>
          </div>
        </dl>
      </div>
      <div className={styles.key}>
        <span className={styles.caption}>Chave de acesso</span>
        {key ? (
          <span className={styles.digits}>
            <code>{groupKey(key)}</code>
            <CopyValue label="a chave de acesso" value={key} />
          </span>
        ) : (
          <span className={styles.missing}>Não informado</span>
        )}
      </div>
      <p className={styles.situation} data-level={situation.level}>
        <Icon name={situation.level} size={18} />
        <span>{situation.text}</span>
        {isTest && <strong>Emitida em homologação</strong>}
      </p>
    </header>
  )
}

function Section({ section: { id, title, fields } }: { section: DanfeSection }) {
  return (
    <section className={styles.section} data-section={id} aria-label={title}>
      <h3>{title}</h3>
      <Fields fields={fields.filter(({ isHeading }) => !isHeading)} />
    </section>
  )
}

function Fields({ fields }: { fields: DanfeField[] }) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? fields : fields.slice(0, FIRST_FIELDS)
  return (
    <>
      <dl className={styles.fields}>
        {visible.map(({ label, value, size }, index) => (
          // Sem espaços, o valor não quebra: "0001-81" em duas linhas atrapalha a leitura.
          <div key={index} className={styles.field} data-size={size} data-short={/^\S{1,20}$/.test(value)}>
            <dt>{label}</dt>
            <FieldValue value={value} />
          </div>
        ))}
      </dl>
      {visible.length < fields.length && (
        <Button variant="outline" className={styles.more} onClick={() => setShowAll(true)}>
          Mostrar todos os {fields.length.toLocaleString('pt-BR')} campos
        </Button>
      )}
    </>
  )
}

/** Valores zerados ficam apagados: o que foi cobrado aparece primeiro. */
function FieldValue({ value }: { value: string }) {
  if (!value) return <dd className={styles.missing}>Não informado</dd>
  return <dd className={/^R\$ 0,0+$/.test(value) ? styles.zero : undefined}>{value}</dd>
}

/** Impostos de um lado e a soma que chega ao valor da nota do outro. */
function Totals({ section: { id, title, fields } }: { section: DanfeSection }) {
  return (
    <div className={styles.totals}>
      <Section section={{ id, title, fields: fields.filter(({ isSum }) => !isSum) }} />
      <section className={styles.section} aria-label="Valor da nota">
        <h3>Valor da nota</h3>
        <dl className={styles.sum}>
          {fields
            .filter(({ isSum }) => isSum)
            .map(({ label, value, isTotal }) => (
              <div key={label} data-total={isTotal}>
                <dt>{label}</dt>
                <FieldValue value={value} />
              </div>
            ))}
        </dl>
      </section>
    </div>
  )
}

function Items({ items }: { items: DanfeItem[] }) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? items : items.slice(0, FIRST_ITEMS)
  return (
    <section className={styles.section} aria-label="Produtos e serviços">
      <h3>
        Produtos e serviços <span className={styles.count}>{items.length.toLocaleString('pt-BR')}</span>
      </h3>
      {/* Recebe o foco para a tabela poder rolar pelo teclado. */}
      <div className={styles.table} tabIndex={0} role="group" aria-label="Tabela de produtos">
        <table>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Código</th>
              <th scope="col">Descrição</th>
              <th scope="col">NCM</th>
              <th scope="col">CFOP</th>
              <th scope="col">Un.</th>
              <th scope="col" className={styles.number}>Quantidade</th>
              <th scope="col" className={styles.number}>Valor unit.</th>
              <th scope="col" className={styles.number}>Desconto</th>
              <th scope="col" className={styles.number}>Valor total</th>
            </tr>
          </thead>
          {visible.map((item, index) => (
            <tbody key={index}>
              <tr>
                <td className={styles.position}>{item.number}</td>
                <td>{item.code}</td>
                <td className={styles.name}>
                  {item.name}
                  {item.details && <small>{item.details}</small>}
                </td>
                <td>{item.ncm}</td>
                <td>{item.cfop}</td>
                <td>{item.unit}</td>
                <td className={styles.number}>{item.quantity}</td>
                <td className={styles.number}>{item.unitPrice}</td>
                <td className={styles.number}>{item.discount || '—'}</td>
                <td className={`${styles.number} ${styles.amount}`}>{item.total}</td>
              </tr>
              {item.taxes.length > 0 && (
                <tr>
                  <td />
                  <td colSpan={9}>
                    <ItemTaxes item={item} />
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      </div>
      {visible.length < items.length && (
        <Button variant="outline" className={styles.more} onClick={() => setShowAll(true)}>
          Mostrar todos os {items.length.toLocaleString('pt-BR')} itens
        </Button>
      )}
    </section>
  )
}

/** Cada imposto com a conta: base × alíquota = valor. */
function ItemTaxes({ item: { taxes } }: { item: DanfeItem }) {
  return (
    <ul className={styles.taxes} aria-label="Impostos do item">
      {taxes.map(({ name, code, base, rate, value }) => {
        const calculation = [base, rate].filter(Boolean).join(' × ')
        return (
          <li key={name}>
            <b>{name}</b>
            {code && <span className={styles.code}>{code}</span>}
            {calculation && <span>{value ? `${calculation} =` : calculation}</span>}
            {value && <b>{value}</b>}
          </li>
        )
      })}
    </ul>
  )
}
