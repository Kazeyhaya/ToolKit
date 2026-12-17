import { describe, expect, it } from 'vitest'
import { DEFAULT_JSON_OPTIONS, processJson, type JsonOptions } from './processJson'

const run = (text: string, options: Partial<JsonOptions> = {}) => processJson(text, { ...DEFAULT_JSON_OPTIONS, ...options })
const table = (text: string, options: Partial<JsonOptions> = {}) => run(text, { output: 'table', ...options })
const rows = (text: string) => text.split('\n').map((line) => line.split('\t'))
const messages = (text: string, options?: Partial<JsonOptions>) => run(text, options).issues.map(({ message }) => message)

const BS = '\\'
const ORDERS = JSON.stringify({
  pagina: 1,
  pedidos: [
    { numero: 10, cliente: { nome: 'Ana' }, itens: [{ codigo: '00389', qtd: 2 }, { codigo: '00378', qtd: 1.5 }] },
    { numero: 11, cliente: { nome: 'Bia' }, itens: [{ codigo: '00157', qtd: 3, obs: 'frágil' }] },
  ],
})

describe('organizar', () => {
  it('escreve igual ao JSON.stringify e volta ao mesmo conteúdo', () => {
    const value = { a: [1, 'x', null, true, [], {}], b: { c: [{ d: -1.5e-7 }] }, 'nome com "aspas"': 'linha\nnova' }
    const source = JSON.stringify(value)
    expect(run(source).text).toBe(JSON.stringify(value, null, 2))
    expect(run(source, { indent: '4' }).text).toBe(JSON.stringify(value, null, 4))
    expect(run(source, { indent: 'tab' }).text).toBe(JSON.stringify(value, null, '\t'))
    expect(run(JSON.stringify(value, null, 2), { output: 'compact' }).text).toBe(source)
  })

  it('não arredonda números nem perde campos repetidos', () => {
    const source = '{"chave":35261212345678000195550010000000011000000017,"v":1.10,"z":1E+2,"v":2}'
    expect(run(source, { output: 'compact' }).text).toBe(source)
    const { issues } = run('{\n"v": 1,\n"v": 2\n}')
    expect(issues).toContainEqual(expect.objectContaining({ level: 'warning', lines: [3] }))
  })

  it('mostra acentos sem mudar o significado', () => {
    const source = String.raw`{"a":"A\u00e7\u00facar \/ \ud83d\ude00","b":"\\u00e7 \u0022 \u005c \u00a0 \u200b \n \ud83d"}`
    const { text } = run(source, { output: 'compact' })
    expect(text).toContain('"Açúcar / 😀"')
    expect(text).toContain(String.raw`"\\u00e7 \u0022 \u005c \u00a0 \u200b \n \ud83d"`)
    expect(JSON.parse(text)).toEqual(JSON.parse(source))
    expect(run(source, { output: 'compact', readable: false }).text).toBe(source)
  })

  it('junta só os grupos curtos e de valores simples', () => {
    const value = { a: { b: 1, c: 'x' }, d: [1, 2], e: [{ f: [3] }], g: ['x'.repeat(80)], h: {} }
    const { text } = run(JSON.stringify(value), { joinShort: true })
    expect(text.split('\n')).toEqual([
      '{',
      '  "a": { "b": 1, "c": "x" },',
      '  "d": [1, 2],',
      '  "e": [',
      '    {',
      '      "f": [3]',
      '    }',
      '  ],',
      '  "g": [',
      `    "${'x'.repeat(80)}"`,
      '  ],',
      '  "h": {}',
      '}',
    ])
    expect(JSON.parse(text)).toEqual(value)
  })

  it('ordena os campos em todos os níveis, mas não as listas', () => {
    expect(run('{"b":[3,1],"a":{"d":1,"c":2}}', { output: 'compact', sortNames: true }).text).toBe(
      '{"a":{"c":2,"d":1},"b":[3,1]}',
    )
  })

  it('abre o JSON que estava dentro de um texto', () => {
    const inner = '{"codigo":"00389"}'
    const escaped = inner.replaceAll('"', `${BS}"`)
    expect(run(`"${escaped}"`, { output: 'compact' }).text).toBe(inner)
    expect(run(escaped, { output: 'compact' }).text).toBe(inner)
    expect(run('"texto comum"').text).toBe('"texto comum"')
  })

  it('aceita qualquer valor na raiz, BOM e espaços invisíveis', () => {
    expect(run('\uFEFF[1,\u00A02]', { output: 'compact' }).text).toBe('[1,2]')
    expect(run(' 12 ').text).toBe('12')
    expect(run('   ').summary).toBeUndefined()
  })
})

describe('erros', () => {
  const cases: [source: string, line: number, reason: string][] = [
    ['{\n"a": 1,\n}', 2, 'vírgula sobrando antes de }'],
    ['[1,2,]', 1, 'vírgula sobrando antes de ]'],
    ['{\n"a": 1\n"b": 2\n}', 2, 'Falta uma vírgula'],
    ['{"a": "Bar "do" Zé"}', 1, 'Se as aspas fazem parte do texto'],
    ["{'a': 1}", 1, 'aspas duplas retas'],
    ["{\"a\": 'x'}", 1, 'aspas duplas retas'],
    ['{a: 1}', 1, 'O nome do campo precisa de aspas duplas: "a"'],
    ['{"a" 1}', 1, 'Faltam dois-pontos depois de "a"'],
    ['{"a": }', 1, 'Falta um valor antes de }'],
    ['{\n"a": [1, 2\n', 2, 'O colchete [ aberto aqui não foi fechado'],
    ['{"a": 1', 1, 'A chave { aberta aqui não foi fechada'],
    ['{"a": [1}', 1, 'deveria fechar com ]'],
    ['{"a":', 1, 'termina antes da hora'],
    ['{"cod": 00389}', 1, 'Se for um código, use aspas: "00389"'],
    ['{"v": 10,5}', 1, 'Número com decimais usa ponto'],
    ['{"v": .5}', 1, 'não aceita: .5'],
    ['{"v": True}', 1, 'Use true'],
    ['{"v": None}', 1, 'Use null'],
    ['{"v": abc}', 1, 'Texto sem aspas: abc'],
    ['{\n// nota\n"v": 1}', 2, 'não aceita comentários'],
    ['{"v": "abc\n"}', 1, 'não termina'],
    [`{"v": "C:${BS}pasta"}`, 1, 'Barra invertida sozinha'],
    ['{"v": "a\tb"}', 1, 'Tab dentro do texto'],
    ['{"a":1}\n{"a":2}', 2, 'começa outro JSON'],
    ['{"a":1} fim', 1, 'ainda há texto'],
    ['<html></html>', 1, 'parece XML ou HTML'],
  ]

  it.each(cases)('%s', (source, line, reason) => {
    expect(() => JSON.parse(source)).toThrow()
    const { text, issues, summary } = run(source)
    expect(text).toBe('')
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ level: 'error', lines: [line] })
    expect(issues[0].message).toContain(reason)
    expect(summary).toMatchObject({ invalid: 1, invalidLines: [line] })
  })

  it('aceita e recusa o mesmo que o JSON.parse, até com letras trocadas', () => {
    const seed = '{"a":[1,-2.5e3,"x\\n"],"b":{"c":null,"d":true},"e":"ç"}'
    const alphabet = [...'{}[],:"\\01-.e tnu\n\t']
    for (let i = 0; i < seed.length; i++) {
      for (const char of ['', ...alphabet]) {
        for (const source of [seed.slice(0, i) + char + seed.slice(i + 1), seed.slice(0, i) + char + seed.slice(i)]) {
          let expected: unknown
          let isValid = true
          try {
            expected = JSON.parse(source)
          } catch {
            isValid = false
          }
          const { text } = run(source, { output: 'compact' })
          expect(Boolean(text), source).toBe(isValid)
          if (isValid) expect(JSON.parse(text), source).toEqual(expected)
        }
      }
    }
  })

  it('não trava com níveis demais', () => {
    expect(messages('['.repeat(100000))[0]).toContain('1000 níveis')
  })
})

describe('tabela', () => {
  it('escolhe a lista principal e abre os objetos em colunas', () => {
    const { text, selectedList, lists } = table(ORDERS)
    expect(selectedList).toMatchObject({ path: 'pedidos', rows: 2 })
    expect(lists.map(({ path, rows: count }) => [path, count])).toEqual([
      ['pedidos', 2],
      ['pedidos.itens', 3],
      ['', 1],
    ])
    expect(rows(text)[0]).toEqual(['numero', 'cliente.nome', 'itens'])
    expect(rows(text)[2].slice(0, 2)).toEqual(['11', 'Bia'])
  })

  it('junta os itens de todos os pedidos, com ou sem os dados do pedido', () => {
    const list = JSON.stringify(['pedidos', 'itens'])
    expect(rows(table(ORDERS, { list }).text)).toEqual([
      ['codigo', 'qtd', 'obs'],
      ['00389', '2', ''],
      ['00378', '1,5', ''],
      ['00157', '3', 'frágil'],
    ])
    expect(rows(table(ORDERS, { list, withParents: true }).text)).toEqual([
      ['pagina', 'pedidos.numero', 'pedidos.cliente.nome', 'codigo', 'qtd', 'obs'],
      ['1', '10', 'Ana', '00389', '2', ''],
      ['1', '10', 'Ana', '00378', '1,5', ''],
      ['1', '11', 'Bia', '00157', '3', 'frágil'],
    ])
  })

  it('não mistura colunas de mesmo nome', () => {
    const source = '{"total":9,"itens":[{"total":1}]}'
    expect(rows(table(source, { withParents: true }).text)).toEqual([['total (nível de cima)', 'total'], ['9', '1']])
  })

  it('aceita listas simples, listas de listas, campos que faltam e nulos', () => {
    expect(table('["a","b"]').text).toBe('valor\na\nb')
    expect(table('[[1,2],[3]]').text).toBe('coluna 1\tcoluna 2\n1\t2\n3\t')
    expect(table('[{"a":null,"tags":["x","y"]},{"b":true}]').text).toBe('a\ttags\tb\n\tx, y\t\n\t\ttrue')
    expect(table('{"a":1}').text).toBe('a\n1')
    expect(table('[]').text).toBe('')
  })

  it('volta à lista principal quando a escolhida não existe mais', () => {
    expect(table('[{"a":1}]', { list: '["pedidos"]' }).selectedList).toMatchObject({ path: '' })
  })

  it('protege as células e avisa o que o Excel mudaria', () => {
    const source = String.raw`[{"cod":"00389","preco":"10.50","chave":12345678901234567,"fone":"+55 11","v":10.5,"obs":"a\n\tb","cit":"\"oi\" ele","data":"2026-12-17","neg":"-5"}]`
    const result = table(source)
    expect(rows(result.text)[1]).toEqual([
      '00389', '10.50', '12345678901234567', '+55 11', '10,5', 'a b', '"""oi"" ele"', '2026-12-17', '-5',
    ])
    const warning = result.issues.find(({ level }) => level === 'warning')!
    expect(warning.message).toContain(': cod, preco, chave, fone.')
    expect(table(source, { decimalComma: false }).text).toContain('\t10.5\t')
  })
})
