/** Diferenças entre bancos. Para suportar outro banco, acrescente uma entrada em DIALECTS. */

export type DialectId = 'generic' | 'sqlserver' | 'postgres' | 'mysql' | 'oracle'

export interface Dialect {
  label: string
  /** Caracteres que delimitam nomes de tabelas e colunas. */
  identifierQuotes: [open: string, close: string]
  /** Comando que abre a transação; null quando o banco abre sozinho. */
  beginTransaction: string | null
  /** Máximo de itens dentro de um IN; 0 = sem limite. */
  maxInItems: number
  /** O banco exige ponto e vírgula entre comandos. */
  requiresSemicolon: boolean
  /** A barra invertida é caractere de escape dentro de textos. */
  backslashEscapes: boolean
  /** Monta o literal de uma data recebida como AAAA-MM-DD. */
  dateLiteral: (isoDate: string) => string
}

const isoLiteral = (isoDate: string) => `'${isoDate}'`

export const DIALECTS: Record<DialectId, Dialect> = {
  generic: {
    label: 'Padrão SQL',
    identifierQuotes: ['"', '"'],
    beginTransaction: 'BEGIN TRANSACTION',
    maxInItems: 0,
    requiresSemicolon: false,
    backslashEscapes: false,
    dateLiteral: isoLiteral,
  },
  sqlserver: {
    label: 'SQL Server (T-SQL)',
    identifierQuotes: ['[', ']'],
    beginTransaction: 'BEGIN TRAN',
    maxInItems: 0,
    requiresSemicolon: false,
    backslashEscapes: false,
    // AAAAMMDD é o formato que independe do idioma da sessão.
    dateLiteral: (isoDate) => `'${isoDate.replaceAll('-', '')}'`,
  },
  postgres: {
    label: 'PostgreSQL',
    identifierQuotes: ['"', '"'],
    beginTransaction: 'BEGIN',
    maxInItems: 0,
    requiresSemicolon: true,
    backslashEscapes: false,
    dateLiteral: isoLiteral,
  },
  mysql: {
    label: 'MySQL / MariaDB',
    identifierQuotes: ['`', '`'],
    beginTransaction: 'START TRANSACTION',
    maxInItems: 0,
    requiresSemicolon: true,
    backslashEscapes: true,
    dateLiteral: isoLiteral,
  },
  oracle: {
    label: 'Oracle',
    identifierQuotes: ['"', '"'],
    beginTransaction: null,
    maxInItems: 1000,
    requiresSemicolon: true,
    backslashEscapes: false,
    dateLiteral: (isoDate) => `DATE '${isoDate}'`,
  },
}
