import { formatCnpj } from '../../core/cnpj/cnpj'
import type { useCnpjLookup } from '../../hooks/useCnpjLookup'
import { BigField } from '../ui/BigField'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import styles from './CnpjTool.module.css'
import { CompanyDetails } from './CompanyDetails'

/** Banco do Brasil: uma empresa pública e conhecida, para mostrar o resultado. */
const EXAMPLE = '00000000000191'

/** Ferramenta "Consultar CNPJ": um campo e, embaixo, os dados da empresa. */
export function CnpjTool({ text, lookup, recent, change, search, clear }: ReturnType<typeof useCnpjLookup>) {
  const isInvalid = lookup.status === 'invalid'
  const shownTaxId = lookup.status === 'done' ? lookup.company.taxId : null

  return (
    <div className={styles.tool}>
      <form
        className={styles.search}
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          search(text)
        }}
      >
        <BigField
          label="CNPJ da empresa"
          value={text}
          placeholder="00.000.000/0000-00"
          hint="Cole com ou sem pontuação: a consulta começa sozinha. O CNPJ digitado é enviado à CNPJá, e nada mais."
          invalid={isInvalid}
          error={isInvalid ? lookup.message : undefined}
          onChange={change}
          onClear={clear}
        >
          <Button type="submit" variant="primary" icon="search" className={styles.submit}>
            Consultar
          </Button>
        </BigField>
        {recent.length > 1 && (
          <div className={styles.recent}>
            <p>Últimas consultas</p>
            {recent
              .toSorted((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
              .map(({ taxId, name }) => (
                <button
                  key={taxId}
                  type="button"
                  title={`${name}, ${formatCnpj(taxId)}`}
                  aria-pressed={taxId === shownTaxId}
                  onClick={() => search(taxId)}
                >
                  <span>{name}</span>
                  {recent.some((other) => other.taxId !== taxId && other.name === name) && (
                    <span> {formatCnpj(taxId).slice(-7)}</span>
                  )}
                </button>
              ))}
          </div>
        )}
      </form>

      <div className={styles.result}>
        {lookup.status === 'done' ? (
          <CompanyDetails key={lookup.company.taxId} company={lookup.company} />
        ) : (
          <div className={styles.empty}>
            {lookup.status === 'loading' ? (
              <EmptyState icon="search" title={`Consultando ${formatCnpj(lookup.taxId)}…`} />
            ) : lookup.status === 'failed' ? (
              <EmptyState
                icon="error"
                tone="error"
                title={lookup.message}
                actions={
                  <Button variant="outline" icon="reset" onClick={() => search(lookup.taxId)}>
                    Tentar de novo
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon="building"
                title="Digite um CNPJ para ver a empresa"
                actions={
                  <Button variant="outline" onClick={() => search(EXAMPLE)}>
                    Ver um exemplo
                  </Button>
                }
              >
                Razão social, situação, endereço, contatos, sócios e CNAEs aparecem aqui, cada um com o botão de copiar.
              </EmptyState>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
