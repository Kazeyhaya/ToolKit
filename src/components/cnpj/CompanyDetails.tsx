import { useMemo } from 'react'
import { companyToText, type Company } from '../../core/cnpj/company'
import { useCopy } from '../../hooks/useCopy'
import { CopyButton } from '../editor/CopyButton'
import { CopyValue } from '../ui/CopyValue'
import { Icon } from '../ui/Icon'
import styles from './CompanyDetails.module.css'
import { CompanySection } from './CompanySection'

const RECEITA_URL = 'https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp'
const MAP_URL = 'https://www.google.com/maps/search/?api=1&query='

/** A empresa encontrada: quem é e se está ativa no alto, o restante em seções. */
export function CompanyDetails({ company }: { company: Company }) {
  const { status, copy } = useCopy()
  const text = useMemo(() => companyToText(company), [company])
  const updatedAt = company.updatedAt && new Date(company.updatedAt).toLocaleDateString('pt-BR')

  return (
    <article className={styles.company} aria-label={company.name}>
      <div className={styles.summary}>
        <header className={styles.header}>
          <div className={styles.identity}>
            <h2 className={styles.name}>
              <span>{company.name}</span>
              <CopyValue label="Razão social" value={company.name} />
            </h2>
            <div className={styles.facts}>
              <span className={styles.status} data-level={company.statusLevel} role="status">
                <Icon name={company.statusLevel} size={18} />
                {company.status}
              </span>
              <span>
                {company.formattedTaxId} <CopyValue label="CNPJ" value={company.formattedTaxId} />
              </span>
              {company.type && <span>{company.type}</span>}
            </div>
          </div>
          <CopyButton label="Copiar tudo" variant="outline" status={status} disabled={false} onCopy={() => void copy(text)} />
        </header>

        {company.alerts.map(({ level, message }) => (
          <p key={message} className={styles.alert} data-level={level}>
            <Icon name={level} size={18} />
            {message}
          </p>
        ))}
      </div>

      <div className={styles.sections}>
        {company.sections.map((section) => (
          <CompanySection
            key={section.id}
            section={section}
            action={
              section.id === 'address' &&
              company.mapQuery && (
                <a
                  className={styles.link}
                  href={MAP_URL + encodeURIComponent(company.mapQuery)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="map" /> Ver no mapa
                </a>
              )
            }
          />
        ))}
      </div>

      <footer className={styles.footer}>
        <p>
          Dados públicos da Receita Federal, pela CNPJá{updatedAt && `, atualizados em ${updatedAt}`}. Inscrição estadual
          e Simples Nacional não vêm na consulta gratuita.
        </p>
        <a className={styles.link} href={RECEITA_URL} target="_blank" rel="noreferrer">
          Abrir a consulta da Receita Federal <Icon name="external" size={14} />
        </a>
      </footer>
    </article>
  )
}
