import { DIALECTS } from '../dialects'
import { generateFormatted } from '../generators/formatSql'
import { checkNames, createWriter, type Writer } from '../select/buildSelect'
import { splitList } from '../select/splitList'
import type { Settings } from '../settings'
import { checkCodeSize, formatCode, toLiteral } from '../sql'
import { chunk, plural } from '../text'
import type { GenerationResult, Issue } from '../types'

/** "Modelos de script": scripts que a equipe repete, com os nomes e valores preenchidos em campos. */

export type TemplateId = 'ncmSwap' | 'ncmList' | 'copyModel' | 'padZeros' | 'trim' | 'duplicates' | 'orphans'

export type FieldKind = 'table' | 'column' | 'columns' | 'code' | 'codes' | 'ncm' | 'number' | 'choice'

export interface TemplateField {
  id: string
  label: string
  kind: FieldKind
  placeholder?: string
  hint?: string
  /** Valor ao escolher o modelo. */
  initial: string
  options?: { value: string; label: string }[]
  /** O campo só aparece quando a condição vale. */
  when?: (values: TemplateValues) => boolean
}

export type TemplateValues = Record<string, string>

export interface ScriptTemplate {
  id: TemplateId
  name: string
  description: string
  /** Altera dados: ganha conferência, cópia da tabela e transação. */
  changes: boolean
  fields: TemplateField[]
}

export interface TemplateOptions {
  template: TemplateId
  values: TemplateValues
  /** SELECT antes da alteração, com as linhas que ela atinge. */
  preview: boolean
  /** Copia a tabela inteira antes de alterar. */
  backup: boolean
  transaction: boolean
}

const TABLE: TemplateField = { id: 'table', label: 'Tabela', kind: 'table', placeholder: 'ex.: a_produt', initial: 'a_produt' }
const KEY: TemplateField = { id: 'key', label: 'Coluna do código', kind: 'column', placeholder: 'ex.: c_codigo', initial: 'c_codigo' }
const NCM_COLUMN: TemplateField = {
  id: 'ncmColumn',
  label: 'Coluna do NCM',
  kind: 'column',
  placeholder: 'ex.: c_codncm',
  initial: 'c_codncm',
}
const CODES: TemplateField = {
  id: 'codes',
  label: 'Códigos',
  kind: 'codes',
  placeholder: 'Cole a coluna do Excel: um código por linha',
  hint: 'Os zeros seguem a seção Códigos dos parâmetros.',
  initial: '',
}

export const TEMPLATES: ScriptTemplate[] = [
  {
    id: 'ncmSwap',
    name: 'Trocar um NCM por outro',
    description: 'Todos os produtos com o NCM antigo passam para o novo. Serve quando um NCM deixa de existir na tabela.',
    changes: true,
    fields: [
      TABLE,
      NCM_COLUMN,
      { id: 'from', label: 'NCM antigo', kind: 'ncm', placeholder: 'ex.: 2202.10.00', initial: '' },
      { id: 'to', label: 'NCM novo', kind: 'ncm', placeholder: 'ex.: 2202.99.00', initial: '' },
    ],
  },
  {
    id: 'ncmList',
    name: 'Mesmo NCM em uma lista de produtos',
    description: 'Grava um NCM nos códigos colados. Para um NCM diferente por produto, use "UPDATE por código".',
    changes: true,
    fields: [TABLE, KEY, NCM_COLUMN, { id: 'to', label: 'NCM novo', kind: 'ncm', placeholder: 'ex.: 2202.99.00', initial: '' }, CODES],
  },
  {
    id: 'copyModel',
    name: 'Copiar colunas de um produto modelo',
    description: 'Copia, por exemplo, a tributação de um produto já certo para outros: os códigos colados ou todos de um NCM.',
    changes: true,
    fields: [
      TABLE,
      KEY,
      { id: 'model', label: 'Código do modelo', kind: 'code', placeholder: 'ex.: 07349', initial: '' },
      {
        id: 'columns',
        label: 'Colunas copiadas',
        kind: 'columns',
        placeholder: 'ex.: c_cst, c_aliqicms',
        hint: 'Separadas por vírgula.',
        initial: '',
      },
      {
        id: 'target',
        label: 'Copiar para',
        kind: 'choice',
        initial: 'codes',
        options: [
          { value: 'codes', label: 'Os códigos colados' },
          { value: 'ncm', label: 'Todos os produtos de um NCM' },
        ],
      },
      { ...NCM_COLUMN, when: (values) => values.target === 'ncm' },
      { id: 'ncm', label: 'NCM', kind: 'ncm', placeholder: 'ex.: 2202.10.00', initial: '', when: (values) => values.target === 'ncm' },
      { ...CODES, when: (values) => values.target !== 'ncm' },
    ],
  },
  {
    id: 'padZeros',
    name: 'Completar com zeros à esquerda',
    description: 'Deixa os códigos de uma coluna de texto com o mesmo tamanho: 7349 vira 07349.',
    changes: true,
    fields: [
      TABLE,
      { ...KEY, label: 'Coluna' },
      { id: 'size', label: 'Tamanho', kind: 'number', placeholder: 'ex.: 5', initial: '5' },
    ],
  },
  {
    id: 'trim',
    name: 'Tirar espaços das pontas',
    description: 'Remove os espaços antes e depois do texto, que fazem o WHERE não achar o código.',
    changes: true,
    fields: [TABLE, { ...KEY, label: 'Coluna' }],
  },
  {
    id: 'duplicates',
    name: 'Achar valores repetidos',
    description: 'Lista os valores que aparecem em mais de uma linha, como um código de barras usado em dois produtos.',
    changes: false,
    fields: [TABLE, { id: 'column', label: 'Coluna', kind: 'column', placeholder: 'ex.: c_codbar', initial: 'c_codbar' }],
  },
  {
    id: 'orphans',
    name: 'Achar linhas sem correspondência',
    description: 'Linhas de uma tabela que apontam para um código que não existe na outra, como itens de um produto apagado.',
    changes: false,
    fields: [
      { ...TABLE, label: 'Tabela que aponta', placeholder: 'ex.: a_itens', initial: '' },
      { ...KEY, id: 'column', label: 'Coluna que aponta', placeholder: 'ex.: c_codpro', initial: '' },
      { ...TABLE, id: 'other', label: 'Tabela de origem', initial: 'a_produt' },
      { ...KEY, id: 'otherColumn', label: 'Coluna de origem' },
    ],
  },
]

export const findTemplate = (id: TemplateId) => TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[0]

export const initialValues = (template: ScriptTemplate): TemplateValues =>
  Object.fromEntries(template.fields.map(({ id, initial }) => [id, initial]))

export const visibleFields = (template: ScriptTemplate, values: TemplateValues) =>
  template.fields.filter(({ when }) => !when || when(values))

export const DEFAULT_TEMPLATE_OPTIONS: TemplateOptions = {
  template: 'ncmSwap',
  values: initialValues(TEMPLATES[0]),
  preview: true,
  backup: false,
  transaction: true,
}

/* ---------- Montagem ---------- */

interface Script {
  /** O comando principal. */
  statement: string
  /** SELECT com as linhas que o comando altera. */
  preview?: string
  /** O SELECT que o botão Executar roda, quando não é a conferência inteira. */
  run?: string
  issues: Issue[]
  stats: string[]
}

type Built = Script | { missing: string } | { error: string }

/** Lê os campos já no formato do SQL. Um campo vazio ou inválido interrompe a montagem. */
class Reader {
  readonly writer: Writer
  private readonly settings: Settings
  private readonly template: ScriptTemplate
  private readonly values: TemplateValues

  constructor(template: ScriptTemplate, values: TemplateValues, settings: Settings) {
    this.template = template
    this.values = values
    this.settings = settings
    this.writer = createWriter(settings)
  }

  private field(id: string) {
    return this.template.fields.find((field) => field.id === id)!
  }

  raw(id: string) {
    return (this.values[id] ?? '').trim()
  }

  required(id: string): string {
    const text = this.raw(id)
    if (!text) throw new Missing(this.field(id).label)
    return text
  }

  table(id = 'table') {
    return this.writer.table(this.required(id))
  }

  column(id: string) {
    return this.writer.column(this.required(id))
  }

  columns(id: string) {
    return splitList(this.required(id)).map((name) => this.writer.column(name))
  }

  /** NCM com ou sem pontos: no banco fica só com os números. */
  ncm(id: string) {
    const text = this.required(id)
    const digits = text.replace(/[.\s]/g, '')
    if (!/^\d{8}$/.test(digits)) throw new Invalid(`${this.field(id).label}: "${text}" não tem 8 números.`)
    return toLiteral(digits, true, DIALECTS[this.settings.database.dialect])
  }

  code(id: string) {
    return this.codeLiteral(formatCode(this.required(id), this.settings.codes))
  }

  codes(id: string) {
    const codes = [
      ...new Set(
        this.required(id)
          .split(/[\r\n\t;,]+/)
          .map((code) => formatCode(code.trim(), this.settings.codes)),
      ),
    ]
    const list = codes.filter(Boolean)
    if (!list.length) throw new Missing(this.field(id).label)
    return { literals: list.map((code) => this.codeLiteral(code)), issues: checkCodeSize(list, this.settings.codes) }
  }

  number(id: string, min: number, max: number) {
    const text = this.required(id)
    const value = Number(text)
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Invalid(`${this.field(id).label}: use um número de ${min} a ${max}.`)
    }
    return value
  }

  /** Nomes escritos nos campos de tabela e coluna. */
  names() {
    const visible = visibleFields(this.template, this.values)
    const tables = visible.filter(({ kind }) => kind === 'table').map(({ id }) => this.raw(id))
    const columns = visible.filter(({ kind }) => kind === 'column' || kind === 'columns').map(({ id }) => this.raw(id))
    return tables.flatMap((table, index) => checkNames(table, index ? [] : columns, this.settings))
  }

  private codeLiteral(code: string) {
    return toLiteral(code, this.settings.codes.quote, DIALECTS[this.settings.database.dialect])
  }
}

class Missing extends Error {}
class Invalid extends Error {}

/** IN com o limite de itens do banco: no Oracle, cada 1000 códigos viram uma condição. */
function inList(column: string, literals: string[], settings: Settings) {
  const parts = chunk(literals, DIALECTS[settings.database.dialect].maxInItems).map((part) => `${column} IN (${part.join(', ')})`)
  return parts.length > 1 ? `(${parts.join(' OR ')})` : parts[0]
}

const lengthOf = (sql: string, settings: Settings) => (settings.database.dialect === 'sqlserver' ? `LEN(${sql})` : `LENGTH(${sql})`)

function build(id: TemplateId, read: Reader, settings: Settings): Script {
  const { dialect } = settings.database
  switch (id) {
    case 'ncmSwap': {
      const [table, column, from, to] = [read.table(), read.column('ncmColumn'), read.ncm('from'), read.ncm('to')]
      if (from === to) throw new Invalid('O NCM antigo e o novo são iguais.')
      return {
        statement: `UPDATE ${table}\nSET ${column} = ${to}\nWHERE ${column} = ${from};`,
        preview: `SELECT *\nFROM ${table}\nWHERE ${column} = ${from};`,
        issues: [],
        stats: [],
      }
    }
    case 'ncmList': {
      const [table, key, column, to] = [read.table(), read.column('key'), read.column('ncmColumn'), read.ncm('to')]
      const { literals, issues } = read.codes('codes')
      const where = inList(key, literals, settings)
      return {
        statement: `UPDATE ${table}\nSET ${column} = ${to}\nWHERE ${where};`,
        preview: `SELECT ${key}, ${column}\nFROM ${table}\nWHERE ${where};`,
        issues,
        stats: [plural(literals.length, 'código', 'códigos')],
      }
    }
    case 'copyModel':
      return copyModel(read, settings)
    case 'padZeros': {
      const [table, column, size] = [read.table(), read.column('key'), read.number('size', 2, 50)]
      const padded = dialect === 'sqlserver' ? `RIGHT(REPLICATE('0', ${size}) + ${column}, ${size})` : `LPAD(${column}, ${size}, '0')`
      const where = `${lengthOf(column, settings)} < ${size}`
      return {
        statement: `UPDATE ${table}\nSET ${column} = ${padded}\nWHERE ${where};`,
        preview: `SELECT ${column}, ${padded} AS novo\nFROM ${table}\nWHERE ${where};`,
        issues: [
          {
            level: 'warning',
            message: 'Só funciona em coluna de texto. Outras tabelas que guardam o mesmo código precisam da mesma troca.',
          },
        ],
        stats: [],
      }
    }
    case 'trim': {
      const [table, column] = [read.table(), read.column('key')]
      const trimmed = read.writer.trim(column)
      return {
        statement: `UPDATE ${table}\nSET ${column} = ${trimmed}\nWHERE ${column} <> ${trimmed};`,
        preview: `SELECT ${column}\nFROM ${table}\nWHERE ${column} <> ${trimmed};`,
        issues:
          dialect === 'sqlserver'
            ? [{ level: 'info', message: 'No SQL Server, o = já ignora espaços no fim: o WHERE só acha os do começo.' }]
            : [],
        stats: [],
      }
    }
    case 'duplicates': {
      const [table, column] = [read.table(), read.column('column')]
      return {
        statement: `SELECT ${column}, COUNT(*) AS quantidade\nFROM ${table}\nWHERE ${column} IS NOT NULL\nGROUP BY ${column}\nHAVING COUNT(*) > 1\nORDER BY quantidade DESC;`,
        issues: [],
        stats: [],
      }
    }
    case 'orphans': {
      const [table, column, other, otherColumn] = [
        read.table(),
        read.column('column'),
        read.table('other'),
        read.column('otherColumn'),
      ]
      return {
        statement: `SELECT a.*\nFROM ${table} a\nWHERE a.${column} IS NOT NULL\n  AND NOT EXISTS (SELECT 1 FROM ${other} b WHERE b.${otherColumn} = a.${column});`,
        issues: [],
        stats: [],
      }
    }
  }
}

/**
 * Cada banco tem um jeito de ler o modelo na mesma tabela que é alterada.
 * O MySQL recusa subconsulta na tabela do UPDATE: lá vai um JOIN.
 */
function copyModel(read: Reader, settings: Settings): Script {
  const [table, key, model, columns] = [read.table(), read.column('key'), read.code('model'), read.columns('columns')]
  if (columns.some((column) => column.toLowerCase() === key.toLowerCase())) {
    throw new Invalid('A coluna do código não pode ser copiada: todos os produtos ficariam com o código do modelo.')
  }
  const byNcm = read.raw('target') === 'ncm'
  const issues: Issue[] = []
  let stats: string[] = [plural(columns.length, 'coluna', 'colunas')]
  let target: (alias: string) => string
  if (byNcm) {
    const [ncmColumn, ncm] = [read.column('ncmColumn'), read.ncm('ncm')]
    target = (alias) => `${alias}${ncmColumn} = ${ncm}`
  } else {
    const codes = read.codes('codes')
    issues.push(...codes.issues)
    stats = [...stats, plural(codes.literals.length, 'código', 'códigos')]
    target = (alias) => inList(`${alias}${key}`, codes.literals, settings)
  }
  // O modelo fica de fora: ele já tem os valores.
  const where = (alias = '') => `${target(alias)}\n  AND ${alias}${key} <> ${model}`
  const list = columns.join(', ')
  const { dialect } = settings.database

  let statement: string
  if (dialect === 'postgres') {
    const set = columns.map((column) => `${column} = modelo.${column}`).join(', ')
    statement = `UPDATE ${table}\nSET ${set}\nFROM ${table} AS modelo\nWHERE modelo.${key} = ${model}\n  AND ${where(`${table}.`)};`
  } else if (dialect === 'mysql') {
    const set = columns.map((column) => `p.${column} = modelo.${column}`).join(', ')
    statement = `UPDATE ${table} AS p\nJOIN ${table} AS modelo ON modelo.${key} = ${model}\nSET ${set}\nWHERE ${where('p.')};`
  } else if (dialect === 'sqlserver') {
    const set = columns.map((column) => `p.${column} = modelo.${column}`).join(', ')
    statement = `UPDATE p\nSET ${set}\nFROM ${table} AS p\nJOIN ${table} AS modelo ON modelo.${key} = ${model}\nWHERE ${where('p.')};`
  } else {
    const set = `(${list}) = (SELECT ${list} FROM ${table} modelo WHERE modelo.${key} = ${model})`
    statement = `UPDATE ${table}\nSET ${set}\nWHERE ${where()};`
  }
  const receivers = `SELECT ${key}, ${list}\nFROM ${table}\nWHERE ${where()};`
  return {
    statement,
    preview: `-- O modelo:\nSELECT ${key}, ${list}\nFROM ${table}\nWHERE ${key} = ${model};\n\n-- Os que recebem:\n${receivers}`,
    run: receivers,
    issues: [...issues, { level: 'info', message: 'Sem o modelo no banco, nada é alterado: confira o primeiro SELECT.' }],
    stats,
  }
}

export interface TemplateResult extends GenerationResult {
  /** Rótulo do primeiro campo que falta preencher. */
  missing?: string
  /** Um SELECT só, para o botão Executar: a consulta, ou as linhas que a alteração atinge. */
  runSql?: string
}

/** Monta o script do modelo escolhido, com a conferência, a cópia e a transação pedidas. */
export function buildTemplate(options: TemplateOptions, settings: Settings, today: Date = new Date()): TemplateResult {
  const template = findTemplate(options.template)
  const read = new Reader(template, options.values, settings)
  const built = attempt(() => build(template.id, read, settings))
  const names = read.names()
  if ('missing' in built) {
    return { sql: '', stats: [], issues: names, missing: built.missing }
  }
  if ('error' in built) {
    const issues: Issue[] = [...names, { level: 'error', message: built.error }]
    return { sql: '', stats: [], issues, blocked: built.error }
  }

  const issues: Issue[] = [...names, ...built.issues]
  const begin = DIALECTS[settings.database.dialect].beginTransaction
  const changes = template.changes
  const backup = changes && options.backup ? backupSql(read, settings, today) : null
  const statements = [
    backup?.sql,
    changes && options.transaction && begin && `${begin};`,
    changes && options.preview && built.preview && `-- Confira antes:\n${built.preview}`,
    built.statement,
  ].filter(Boolean)

  const formatted = generateFormatted(statements.join('\n\n'), settings)
  issues.push(...formatted.issues.map((issue) => ({ ...issue, lines: undefined })))
  let sql = formatted.sql
  if (changes && options.transaction) {
    sql += '\n\n-- Confira o resultado e execute só uma destas linhas:\n-- ROLLBACK;\n-- COMMIT;'
    issues.push({
      level: 'info',
      message: 'A transação fica aberta, e a tabela pode ficar bloqueada, até você executar ROLLBACK ou COMMIT.',
    })
  }
  if (backup) issues.push({ level: 'info', message: `A cópia fica em ${backup.name}. Apague quando não precisar mais.` })
  const run = changes ? (built.run ?? built.preview) : built.statement
  return { sql, stats: built.stats, issues, runSql: run && generateFormatted(run, settings).sql }
}

function attempt(run: () => Script): Built {
  try {
    return run()
  } catch (error) {
    if (error instanceof Missing) return { missing: error.message }
    if (error instanceof Invalid) return { error: error.message }
    throw error
  }
}

/** Cópia da tabela com a data no nome, fora da transação: ela fica mesmo com ROLLBACK. */
function backupSql(read: Reader, settings: Settings, today: Date) {
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((part) => String(part).padStart(2, '0')).join('')
  const table = read.table()
  const name = read.writer.table(`${read.raw('table').replace(/["[\]`]/g, '')}_copia_${date}`)
  const sql =
    settings.database.dialect === 'sqlserver'
      ? `-- Cópia da tabela antes de alterar:\nSELECT * INTO ${name} FROM ${table};`
      : `-- Cópia da tabela antes de alterar:\nCREATE TABLE ${name} AS SELECT * FROM ${table};`
  return { sql, name }
}
