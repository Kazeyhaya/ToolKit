import { useState } from 'react'
import { useCopy } from '../../hooks/useCopy'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import styles from './ColumnCopy.module.css'

const LABELS: Record<string, string> = {
  codigo: 'Código',
  descricao: 'Descrição',
  ean: 'EAN',
  ncm: 'NCM',
  unidade: 'Unidade',
  preco: 'Preço',
  grupo: 'Grupo',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  inscricao_estadual: 'Inscrição estadual',
  nascimento: 'Nascimento',
  email: 'E-mail',
  telefone: 'Telefone',
  cep: 'CEP',
  endereco: 'Endereço',
  numero: 'Número',
  bairro: 'Bairro',
  cidade: 'Cidade',
  uf: 'UF',
  codigo_ibge: 'Código IBGE',
  razao_social: 'Razão social',
  nome_fantasia: 'Nome fantasia',
}

interface ColumnCopyProps {
  columns: string[]
  /** Os valores da coluna, um por linha. */
  getText: (column: string) => string
}

/** Um botão por coluna: copia só os valores dela, sem o cabeçalho, para colar em uma coluna do Excel. */
export function ColumnCopy({ columns, getText }: ColumnCopyProps) {
  const { status, copy } = useCopy()
  const [last, setLast] = useState('')

  return (
    <section className={styles.bar} aria-label="Copiar uma coluna">
      <h2>Copiar só</h2>
      <div className={styles.buttons}>
        {columns.map((column) => {
          const done = last === column && status !== 'idle'
          return (
            <Button
              key={column}
              variant="outline"
              className={[styles.button, done && status === 'copied' && styles.copied].filter(Boolean).join(' ')}
              title={`Copia só a coluna ${column}, um valor por linha`}
              onClick={() => {
                setLast(column)
                void copy(getText(column))
              }}
            >
              {done && status === 'copied' && <Icon name="check" />}
              {done && status === 'failed' ? 'Não copiou' : (LABELS[column] ?? column)}
            </Button>
          )
        })}
      </div>
      <span className="sr-only" aria-live="polite">
        {status === 'copied' && `${LABELS[last] ?? last} copiado`}
      </span>
    </section>
  )
}
