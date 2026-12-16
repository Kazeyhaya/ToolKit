import { useState } from 'react'
import type { Danfe, DanfeItem, DanfeSection } from '../../core/nfe/danfe'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import styles from './DanfeDocument.module.css'

/** Listas maiores começam resumidas, para a tela abrir na hora. Tudo pode ser mostrado. */
const FIRST_ITEMS = 100
const FIRST_FIELDS = 60

/** A nota em seções, na ordem do DANFE: partes, impostos, transporte, produtos e observações. */
export function DanfeDocument({ danfe }: { danfe: Danfe }) {
  const { label, isTest, situation, identification, before, items, additional, notes } = danfe
  const [issuer, ...sections] = before
  return (
    <article className={styles.document} aria-label={label}>
      <p className={styles.situation} data-level={situation.level}>
        <span>
          <Icon name={situation.level} size={18} />
          {situation.text}
        </span>
        {isTest && <strong>Emitida em homologação</strong>}
      </p>
      <div className={styles.top}>
        <Section section={issuer} />
        <Section section={identification} />
      </div>
      {sections.map((section) => (
        <Section key={section.id} section={section} />
      ))}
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

function Section({ section: { id, title, fields } }: { section: DanfeSection }) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? fields : fields.slice(0, FIRST_FIELDS)
  return (
    <section className={styles.section} data-section={id} aria-label={title}>
      <h3>{title}</h3>
      <dl className={styles.fields}>
        {visible.map(({ label, value, isNumber, isTotal, size }, index) => (
          <div key={index} className={styles.field} data-size={size} data-number={isNumber} data-total={isTotal}>
            <dt>{label}</dt>
            {value ? <dd>{value}</dd> : <dd className={styles.missing}>Não informado</dd>}
          </div>
        ))}
      </dl>
      {visible.length < fields.length && (
        <Button variant="outline" className={styles.more} onClick={() => setShowAll(true)}>
          Mostrar todos os {fields.length.toLocaleString('pt-BR')} campos
        </Button>
      )}
    </section>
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
              <th scope="col">Quantidade</th>
              <th scope="col">Valor unit.</th>
              <th scope="col">Valor total</th>
              <th scope="col">Desconto</th>
              <th scope="col">Impostos</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((item, index) => (
              <tr key={index}>
                <td>{item.number}</td>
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
                <td className={styles.number}>{item.total}</td>
                <td className={styles.number}>{item.discount}</td>
                <td>
                  <ItemTaxes item={item} />
                </td>
              </tr>
            ))}
          </tbody>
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

function ItemTaxes({ item: { taxes } }: { item: DanfeItem }) {
  return (
    <ul className={styles.taxes}>
      {taxes.map(({ name, code, base, rate, value }) => (
        <li key={name}>
          <span>
            <b>{name}</b> {code}
          </span>
          <span>{[base && `base ${base}`, rate].filter(Boolean).join(' × ')}</span>
          <b>{value}</b>
        </li>
      ))}
    </ul>
  )
}
