import { describe, expect, it } from 'vitest'
import { DEFAULT_JSON_OPTIONS, processJson } from '../json/processJson'
import { tabsToCsv } from '../table'
import { detectSeparator, parseCsv } from './parseCsv'
import { DEFAULT_CSV_OPTIONS, processCsv, type CsvOptions } from './processCsv'

const run = (text: string, options: Partial<CsvOptions> = {}) => processCsv(text, { ...DEFAULT_CSV_OPTIONS, ...options })
const json = (text: string, options: Partial<CsvOptions> = {}) => JSON.parse(run(text, { output: 'json', ...options }).text)
const problems = (text: string, options: Partial<CsvOptions> = {}) =>
  run(text, options).issues.filter(({ level }) => level === 'error' || level === 'warning')

describe('leitura', () => {
  it('respeita aspas, separador e quebra de linha dentro da célula', () => {
    const { rows } = parseCsv('a,"b, c","d ""e"""\n"linha 1\nlinha 2",x,5" de tubo\n\nfim,,', ',')
    expect(rows).toEqual([
      { cells: ['a', 'b, c', 'd "e"'], line: 1 },
      { cells: ['linha 1\nlinha 2', 'x', '5" de tubo'], line: 2 },
      { cells: ['fim', '', ''], line: 5 },
    ])
  })

  it('descobre o separador', () => {
    expect(detectSeparator('a;b\n1;2,5\n3;4,5')).toBe('semicolon')
    expect(detectSeparator('a,b\n1,2')).toBe('comma')
    expect(detectSeparator('a\tb;c\n1\t2')).toBe('tab')
    expect(detectSeparator('a|b\n1|2')).toBe('pipe')
    expect(detectSeparator('nome,obs\nAna,"x;y"\nBia,"z;w"\nCaio,k')).toBe('comma')
    expect(detectSeparator('a\nb')).toBeNull()
  })
})

describe('CSV para CSV', () => {
  it('troca o separador e põe aspas só onde precisa', () => {
    const { text, stats, issues } = run('codigo,descricao,preco\r\n00389,"Açúcar, 5kg","21,90"\r\n00378,"Tubo 3/8""; aço",5\r\n')
    expect(text).toBe('codigo;descricao;preco\n00389;Açúcar, 5kg;21,90\n00378;"Tubo 3/8""; aço";5')
    expect(stats).toEqual(['2 linhas', '3 colunas'])
    expect(issues).toMatchObject([{ level: 'success', message: 'Separador encontrado: vírgula.' }])
    expect(run('a;b\n1;2', { quoteAll: true }).text).toBe('"a";"b"\n"1";"2"')
  })

  it('volta ao mesmo conteúdo em qualquer separador', () => {
    const rows = [['a', 'b'], ['x;y,z|w\tk', ' "oi" '], ['linha 1\nlinha 2', '=1+1'], ['', '00389']]
    const source = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n')
    for (const [to, char] of [['semicolon', ';'], ['comma', ','], ['tab', '\t'], ['pipe', '|']] as const) {
      const { text } = run(source, { from: 'comma', to, trim: false })
      expect(parseCsv(text, char).rows.map(({ cells }) => cells)).toEqual(rows)
    }
  })

  it('aponta as linhas com colunas faltando ou sobrando, sem apagar nada', () => {
    const source = 'a;b;c\n1;2;3\n\n4;5\n6;7;8;9\n10;11;12;'
    const { text, summary, issues } = run(source)
    expect(text.split('\n')).toEqual(['a;b;c;', '1;2;3;', '4;5;;', '6;7;8;9', '10;11;12;'])
    expect(summary).toMatchObject({ items: 4, invalid: 2, invalidLines: [4, 5] })
    expect(issues.filter(({ level }) => level === 'error').map(({ lines }) => lines)).toEqual([[4], [5]])
  })

  it('tira as linhas só com separadores', () => {
    const { text, issues, summary } = run('a;b\n1;2\n;\n;\n')
    expect(text).toBe('a;b\n1;2')
    expect(summary).toMatchObject({ items: 1, invalid: 0 })
    expect(issues[1]).toMatchObject({ level: 'info', lines: [3, 4] })
  })

  it('ignora separadores a mais no fim de todas as linhas', () => {
    expect(run('a;b;;\n1;2;;\n3;4;;')).toMatchObject({ text: 'a;b\n1;2\n3;4', summary: { invalid: 0 } })
  })

  it('sem cabeçalho, compara com a quantidade mais comum', () => {
    expect(run('1;2\n3;4\n5', { hasHeader: false })).toMatchObject({ summary: { items: 3, invalidLines: [3] } })
  })

  it('explica o que não consegue ler', () => {
    expect(problems('a;b\n1;"x\n2;y')).toMatchObject([{ level: 'error', lines: [2] }])
    expect(problems('[{"a":1}]')[0].message).toContain('Formatar JSON')
    expect(problems('a\nb')[0].message).toContain('Não achei um separador')
    expect(problems('a;a\n1;2')[0].message).toContain('repetido: a')
    expect(problems('a;b\n1;7,89E+12')).toMatchObject([{ lines: [2] }])
    expect(problems('a;b\n1;"x"y')).toMatchObject([{ lines: [2] }])
    expect(run('  \n ').summary).toBeUndefined()
  })

  it('lê a linha sep= do Excel e mantém os números das linhas', () => {
    const { text, summary } = run('sep=|\na|b\n1|2\n3')
    expect(text).toBe('a;b\n1;2\n3;')
    expect(summary?.invalidLines).toEqual([4])
  })
})

describe('CSV para JSON e Excel', () => {
  it('troca a tabela com Tab por um CSV', () => {
    expect(tabsToCsv('nome\tcpf\nAna; Lima\t001')).toBe('nome;cpf\n"Ana; Lima";001')
  })

  it('mantém tudo como texto, com nomes únicos', () => {
    expect(json('cod;nome;nome;\n00389;Ana;x;extra')).toEqual([
      { cod: '00389', nome: 'Ana', 'nome 2': 'x', 'coluna 4': 'extra' },
    ])
    expect(json('1;2', { hasHeader: false })).toEqual([{ 'coluna 1': '1', 'coluna 2': '2' }])
  })

  it('só converte em número a coluna inteira, e sem perder nada', () => {
    const source =
      'cod;qtd;preco;dolar;chave;milhar\n00389;1;1.234,50;10.5;12345678901234567;1.234\n12448;-2;7,00;0.25;1;2.000\n00378;;;;;\n;;;;;'
    expect(json(source, { numbers: true })).toEqual([
      { cod: '00389', qtd: 1, preco: 1234.5, dolar: 10.5, chave: '12345678901234567', milhar: '1.234' },
      { cod: '12448', qtd: -2, preco: 7, dolar: 0.25, chave: '1', milhar: '2.000' },
      { cod: '00378', qtd: null, preco: null, dolar: null, chave: '', milhar: '' },
    ])
    expect(run(source, { output: 'json', numbers: true }).text).toContain('"preco": 1234.50')
  })

  it('gera a tabela e avisa sobre os zeros', () => {
    const { text, issues } = run('cod,obs\n00389,"a\nb"', { output: 'excel' })
    expect(text).toBe('cod\tobs\n00389\ta b')
    expect(issues.map(({ message }) => message).join()).toContain('números longos: cod.')
    expect(run('1,2\n3,4', { output: 'excel', hasHeader: false }).text).toBe('1\t2\n3\t4')
  })

  it('JSON vira CSV e volta igual', () => {
    const source = [{ cod: '00389', obs: 'a;b\n"c"', preco: '21,90' }, { cod: '00378', obs: '', preco: '5' }]
    const csv = processJson(JSON.stringify(source), { ...DEFAULT_JSON_OPTIONS, output: 'csv' }).text
    expect(csv).toBe('cod;obs;preco\n00389;"a;b\n""c""";21,90\n00378;;5')
    expect(json(csv)).toEqual(source)
  })
})
