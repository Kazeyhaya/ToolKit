import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../settings'
import type { DialectId } from '../dialects'
import { buildSelect } from './buildSelect'
import {
  createExample,
  createSelect,
  newColumn,
  newCondition,
  newOrder,
  type SelectCondition,
  type SelectOptions,
} from './options'
import { splitList, splitValues } from './splitList'

const withDialect = (dialect: DialectId, changes: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  ...changes,
  database: { ...DEFAULT_SETTINGS.database, dialect },
})

const run = (changes: Partial<SelectOptions>, settings: Settings = DEFAULT_SETTINGS) =>
  buildSelect({ ...createSelect(), table: 'a_produt', ...changes }, settings)

/** O comando em uma linha, para os testes não dependerem da quebra de linhas. */
const sql = (changes: Partial<SelectOptions>, settings?: Settings) => {
  const result = run(changes, settings)
  expect(result.blocked).toBeUndefined()
  return result.sql.replace(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')')
}

const where = (condition: Partial<SelectCondition>, settings?: Settings, others: Partial<SelectOptions> = {}) =>
  sql({ conditions: [newCondition({ column: 'c_descri', ...condition })], ...others }, settings).replace(
    /^SELECT \* FROM a_produt WHERE |;$/g,
    '',
  )

const blocked = (changes: Partial<SelectOptions>, settings?: Settings) => run(changes, settings).blocked
const messages = (changes: Partial<SelectOptions>, settings?: Settings) =>
  run(changes, settings).issues.map(({ message }) => message).join('\n')

describe('colunas', () => {
  it('traz tudo quando nenhuma coluna é escolhida', () => {
    expect(sql({})).toBe('SELECT * FROM a_produt;')
  })

  it('mantém o nome da coluna com TRIM', () => {
    const columns = [newColumn({ name: 'c_codigo' }), newColumn({ name: 'p.c_descri', trim: true })]
    expect(sql({ columns, tableAlias: 'p' })).toBe('SELECT c_codigo, TRIM(p.c_descri) AS c_descri FROM a_produt p;')
  })

  it('aceita vários nomes em uma linha, sem cortar funções', () => {
    const columns = [newColumn({ name: 'c_codigo, COALESCE(a, b)', trim: true })]
    expect(sql({ columns })).toBe('SELECT TRIM(c_codigo) AS c_codigo, TRIM(COALESCE(a, b)) FROM a_produt;')
  })

  it('delimita apelido com espaço', () => {
    expect(sql({ columns: [newColumn({ name: 'c_codigo', alias: 'Código do produto' })] })).toContain(
      'c_codigo AS "Código do produto"',
    )
    expect(
      sql({ columns: [newColumn({ name: 'c_codigo', alias: 'Código do produto' })] }, withDialect('sqlserver')),
    ).toContain('c_codigo AS [Código do produto]')
  })

  it('usa LTRIM e RTRIM no SQL Server, que só tem TRIM a partir de 2017', () => {
    expect(sql({ columns: [newColumn({ name: 'c_descri', trim: true })] }, withDialect('sqlserver'))).toContain(
      'LTRIM(RTRIM(c_descri)) AS c_descri',
    )
  })

  it('aplica prefixos e delimitadores só em nomes', () => {
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      naming: { tablePrefix: 'a_', tableSuffix: '', columnPrefix: 'c_', columnSuffix: '' },
      database: { dialect: 'postgres', quoteIdentifiers: true },
    }
    const columns = [newColumn({ name: 'codigo' }), newColumn({ name: 'preco * 2' })]
    expect(sql({ table: 'produt', columns }, settings)).toBe('SELECT "c_codigo", preco * 2 FROM "a_produt";')
  })
})

describe('valor da condição', () => {
  it('diferencia texto, número, código, data e expressão', () => {
    expect(where({ value: 'ARROZ' })).toBe("c_descri = 'ARROZ'")
    expect(where({ value: "D'Ávila" })).toBe("c_descri = 'D''Ávila'")
    expect(where({ column: 'n_preco', kind: 'number', operator: 'gte', value: '10,5' })).toBe('n_preco >= 10.5')
    expect(where({ column: 'c_codigo', kind: 'code', value: '7349' })).toBe("c_codigo = '07349'")
    expect(where({ column: 'd_data', kind: 'date', value: '2026-12-17', operator: 'gte' })).toBe("d_data >= '2026-12-17'")
    expect(where({ column: 'd_data', kind: 'expression', value: 'CURRENT_DATE' })).toBe('d_data = CURRENT_DATE')
  })

  it('recusa texto em campo de número', () => {
    expect(blocked({ conditions: [newCondition({ column: 'n_preco', kind: 'number', value: 'abc' })] })).toMatch(
      /"abc" não é um número/,
    )
  })

  it('avisa quando o número perderia os zeros do código', () => {
    const conditions = [newCondition({ column: 'c_codigo', kind: 'number', value: '07349' })]
    expect(messages({ conditions })).toMatch(/perde os zeros/)
    expect(messages({ conditions })).toMatch(/parece guardar texto/)
  })

  it('escreve a data no formato de cada banco', () => {
    const date = { column: 'd_data', kind: 'date', value: '17/12/2026', operator: 'gt' } as const
    expect(where(date, withDialect('sqlserver'))).toBe("d_data > '20261217'")
    expect(where(date, withDialect('oracle'))).toBe("d_data > DATE '2026-12-17'")
  })

  it('ignora a linha em branco e bloqueia a incompleta', () => {
    expect(sql({ conditions: [newCondition()] })).toBe('SELECT * FROM a_produt;')
    expect(blocked({ conditions: [newCondition({ column: 'c_codigo' })] })).toMatch(/Condição 1: falta o valor/)
    expect(blocked({ conditions: [newCondition({ value: '1' })] })).toMatch(/escreva o nome da coluna/)
  })
})

describe('operadores', () => {
  it('monta o LIKE e protege os curingas', () => {
    expect(where({ operator: 'contains', value: 'ARROZ' })).toBe("c_descri LIKE '%ARROZ%'")
    expect(where({ operator: 'starts', value: '50%' })).toBe("c_descri LIKE '50!%%' ESCAPE '!'")
    expect(where({ operator: 'ends', value: 'KG!' })).toBe("c_descri LIKE '%KG!'")
    expect(where({ operator: 'contains', value: 'a\\b' })).toBe("c_descri LIKE '%a\\b%' ESCAPE '!'")
    expect(where({ operator: 'contains', value: 'a[b' }, withDialect('sqlserver'))).toBe("c_descri LIKE '%a![b%' ESCAPE '!'")
  })

  it('trata o número do LIKE como texto', () => {
    expect(where({ operator: 'starts', kind: 'number', value: '10' })).toBe("c_descri LIKE '10%'")
  })

  it('monta o IN com qualquer separador, sem repetidos', () => {
    expect(where({ column: 'c_codigo', operator: 'in', kind: 'code', value: '7349\n389; 15,15' })).toBe(
      "c_codigo IN ('07349', '00389', '00015')",
    )
    expect(where({ operator: 'notIn', value: "'SILVA, JOÃO', D'Ávila" })).toBe("c_descri NOT IN ('SILVA, JOÃO', 'D''Ávila')")
    expect(where({ column: 'n_preco', operator: 'in', kind: 'number', value: '10,5; 20' })).toBe('n_preco IN (10.5, 20)')
    expect(where({ column: 'n_tipo', operator: 'in', kind: 'number', value: '1,2' })).toBe('n_tipo IN (1, 2)')
  })

  it('divide o IN no limite do Oracle', () => {
    const value = Array.from({ length: 1001 }, (_, index) => index + 1).join(',')
    expect(where({ column: 'n_id', operator: 'in', kind: 'number', value }, withDialect('oracle'))).toMatch(/ OR n_id IN \(1001\)\)$/)
  })

  it('monta o BETWEEN', () => {
    expect(where({ column: 'n_preco', operator: 'between', kind: 'number', value: '1', valueTo: '9,9' })).toBe(
      'n_preco BETWEEN 1 AND 9.9',
    )
    expect(blocked({ conditions: [newCondition({ column: 'n', operator: 'between', value: '1' })] })).toMatch(/dois valores/)
  })

  it('verifica vazio e nulo', () => {
    expect(where({ operator: 'blank', trim: true })).toBe("(c_descri IS NULL OR TRIM(c_descri) = '')")
    expect(where({ operator: 'filled' })).toBe("c_descri <> ''")
    expect(where({ operator: 'null', trim: true })).toBe('c_descri IS NULL')
    expect(where({ operator: 'blank', trim: true }, withDialect('oracle'))).toBe('TRIM(c_descri) IS NULL')
  })

  it('usa TRIM e ignora maiúsculas só em textos', () => {
    expect(where({ trim: true, value: 'arroz' }, undefined, { ignoreCase: true })).toBe(
      "UPPER(TRIM(c_descri)) = UPPER('arroz')",
    )
    expect(where({ column: 'n', kind: 'number', value: '1' }, undefined, { ignoreCase: true })).toBe('n = 1')
  })
})

describe('E e OU', () => {
  const conditions = [
    newCondition({ column: 'a', kind: 'number', value: '1' }),
    newCondition({ column: 'b', kind: 'number', value: '2' }),
    newCondition({ column: 'c', kind: 'number', value: '3', joiner: 'or' }),
  ]

  it('deixa os parênteses à vista', () => {
    expect(sql({ conditions })).toContain('WHERE (a = 1 AND b = 2) OR c = 3;')
    expect(sql({ conditions, binding: 'or' })).toContain('WHERE a = 1 AND (b = 2 OR c = 3);')
    expect(messages({ conditions })).toMatch(/E e OU juntos/)
  })

  it('não põe parênteses quando a ligação é uma só', () => {
    expect(sql({ conditions: conditions.slice(0, 2) })).toContain('WHERE a = 1 AND b = 2;')
    expect(sql({ conditions: conditions.slice(0, 2), binding: 'or' })).toContain('WHERE a = 1 AND b = 2;')
    expect(sql({ conditions: [conditions[0], conditions[2]] })).toContain('WHERE a = 1 OR c = 3;')
  })
})

describe('agrupamento', () => {
  const group = newColumn({ name: 'c_grupo', trim: true })
  const count = newColumn({ fn: 'count' })

  it('agrupa sozinho pelas colunas sem função, como elas aparecem', () => {
    expect(sql({ columns: [group, count, newColumn({ name: 'n_valor', fn: 'sum' })] })).toBe(
      'SELECT TRIM(c_grupo) AS c_grupo, COUNT(*) AS quantidade, SUM(n_valor) AS total_valor FROM a_produt GROUP BY TRIM(c_grupo);',
    )
  })

  it('usa a mesma expressão quando o grupo é escrito à mão', () => {
    expect(sql({ columns: [group, count], groupBy: 'c_grupo' })).toContain('GROUP BY TRIM(c_grupo);')
  })

  it('bloqueia coluna fora do grupo e o *', () => {
    expect(blocked({ columns: [group, newColumn({ name: 'c_marca' }), count], groupBy: 'c_grupo' })).toMatch(/^c_marca: inclua/)
    expect(blocked({ groupBy: 'c_grupo' })).toMatch(/escolha as colunas/)
  })

  it('troca o apelido pela conta no HAVING', () => {
    expect(sql({ columns: [group, count], having: "quantidade > 1 AND 'quantidade' <> ''" })).toContain(
      "HAVING COUNT(*) > 1 AND 'quantidade' <> '';",
    )
  })

  it('ordena pelo apelido da conta', () => {
    expect(sql({ columns: [group, count], order: [newOrder({ column: 'quantidade', descending: true })] })).toContain(
      'ORDER BY quantidade DESC;',
    )
    expect(blocked({ columns: [group, count], order: [newOrder({ column: 'c_marca' })] })).toMatch(/coluna do resultado/)
  })

  it('reconhece função digitada no lugar da coluna', () => {
    expect(sql({ columns: [group, newColumn({ name: 'SUM(a * b)', alias: 'total' })] })).toContain('GROUP BY TRIM(c_grupo);')
  })
})

describe('limite', () => {
  const order = [newOrder({ column: 'c_codigo' })]

  it('escreve o limite de cada banco', () => {
    expect(sql({ limit: 10, offset: 20, order })).toBe('SELECT * FROM a_produt ORDER BY c_codigo LIMIT 10 OFFSET 20;')
    expect(sql({ limit: 10 }, withDialect('sqlserver'))).toBe('SELECT TOP (10) * FROM a_produt;')
    expect(sql({ limit: 10, distinct: true, columns: [newColumn({ name: 'a' })] }, withDialect('sqlserver'))).toBe(
      'SELECT DISTINCT TOP (10) a FROM a_produt;',
    )
    expect(sql({ limit: 10, offset: 20, order }, withDialect('sqlserver'))).toContain('OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY;')
    expect(sql({ limit: 10 }, withDialect('oracle'))).toContain('FETCH FIRST 10 ROWS ONLY;')
    expect(sql({ offset: 5, order }, withDialect('mysql'))).toContain('LIMIT 18446744073709551615 OFFSET 5;')
  })

  it('exige ordenação para pular linhas no SQL Server e avisa nos outros', () => {
    expect(blocked({ offset: 5 }, withDialect('sqlserver'))).toMatch(/Ordenar por/)
    expect(messages({ limit: 5 })).toMatch(/Sem Ordenar por/)
  })
})

it('monta o exemplo da tela em todos os bancos', () => {
  for (const dialect of ['generic', 'sqlserver', 'postgres', 'mysql', 'oracle'] as const) {
    const result = buildSelect(createExample(), withDialect(dialect))
    expect(result.blocked).toBeUndefined()
    expect(result.sql).toContain("'07349'")
  }
})

it('não inventa SQL sem a tabela', () => {
  expect(buildSelect(createSelect(), DEFAULT_SETTINGS)).toEqual({ sql: '', stats: [], issues: [] })
})

it('bloqueia uma expressão que quebra o comando', () => {
  expect(blocked({ having: 'COUNT(* > 1', columns: [newColumn({ name: 'a' })] })).toMatch(/Não consegui ler|termina antes/)
})

it('separa listas e valores', () => {
  expect(splitList("a, COALESCE(b, 'x,y')\n[c, d]")).toEqual(['a', "COALESCE(b, 'x,y')", '[c, d]'])
  expect(splitValues("'a,b' , c'd,, e", ',')).toEqual(['a,b', "c'd", 'e'])
})
