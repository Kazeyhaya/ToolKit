import { describe, expect, it } from 'vitest'
import { csvToSheet, DEFAULT_CSV_OPTIONS, processCsv, type CsvOptions } from '../csv/processCsv'
import { buildWorkbook, cleanSheetName, columnLetter, MAX_CELL_LENGTH, type Sheet } from './workbook'

const sheetOf = (text: string, options: Partial<CsvOptions> = {}) =>
  csvToSheet(text, { ...DEFAULT_CSV_OPTIONS, ...options }, 'clientes')!
const typesOf = (text: string, options: Partial<CsvOptions> = {}) =>
  Object.fromEntries(sheetOf(text, options).columns.map(({ name, format }) => [name, format ?? 'texto']))
const column = (name: string, cells: string[], options: Partial<CsvOptions> = {}) => {
  const sheet = sheetOf([`${name}|x`, ...cells.map((cell) => `${cell}|a`)].join('\n'), { from: 'pipe', ...options })
  return { format: sheet.columns[0].format, values: sheet.rows.map(([value]) => value) }
}

/** Lê o .zip pelo índice do fim, como o Excel faz, e confere os tamanhos. */
async function unzip(blob: Blob): Promise<Record<string, string>> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const view = new DataView(bytes.buffer)
  const end = bytes.length - 22
  expect(view.getUint32(end, true)).toBe(0x06054b50)
  const files: Record<string, string> = {}
  let at = view.getUint32(end + 16, true)
  for (let index = 0; index < view.getUint16(end + 10, true); index++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50)
    const packed = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const start = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.slice(at + 46, at + 46 + nameLength))
    expect(view.getUint32(start, true)).toBe(0x04034b50)
    const data = bytes.slice(start + 30 + nameLength, start + 30 + nameLength + packed)
    files[name] = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
    expect(new TextEncoder().encode(files[name]).length).toBe(view.getUint32(at + 24, true))
    at += 46 + nameLength
  }
  return files
}

describe('tipo das colunas', () => {
  it('reconhece números e datas do DBeaver e mantém os códigos', () => {
    const source =
      'c_codigo,c_codncm,id,n_preco,n_qtd,d_cadastro,d_alteracao,c_obs\n' +
      '12345,17019900,1,21.90,1.500,2026-01-15,2026-01-15 10:30:00.000,ok\n' +
      '67890,73181500,20,1234.5000,12.000,2026-02-03,2026-02-03 00:00:00.000,=1+1\n' +
      '10000,10063021,,,,,,'
    expect(typesOf(source)).toEqual({
      c_codigo: 'texto',
      c_codncm: 'texto',
      id: '0',
      n_preco: '#,##0.00',
      n_qtd: '#,##0.00',
      d_cadastro: 'dd/mm/yyyy',
      d_alteracao: 'dd/mm/yyyy hh:mm:ss',
      c_obs: 'texto',
    })
    expect(sheetOf(source).rows[0]).toEqual(['12345', '17019900', 1, 21.9, 1.5, 46037, 46037.4375, 'ok'])
    expect(sheetOf(source).rows[2]).toEqual(['10000', '10063021', '', '', '', '', '', ''])
  })

  it('a coluna inteira decide', () => {
    expect(column('valor', ['389', '00389'])).toEqual({ format: undefined, values: ['389', '00389'] })
    expect(column('valor', ['1.234,50', '-2', '0,125'])).toEqual({ format: '#,##0.000', values: [1234.5, -2, 0.125] })
    expect(column('valor', ['1', '12345678901234567']).format).toBeUndefined()
    expect(column('valor', ['10', 'n/d']).format).toBeUndefined()
    expect(column('Código', ['10', '20']).format).toBeUndefined()
    expect(column('codProduto', ['10', '20']).format).toBeUndefined()
    expect(column('saldo', ['10', '20']).format).toBe('0')
  })

  it('não adivinha se 1.234 é mil', () => {
    expect(column('valor', ['1.234', '2.000'])).toEqual({ format: undefined, values: ['1.234', '2.000'] })
    expect(column('valor', ['1.234'], { numberStyle: 'comma' })).toEqual({ format: '#,##0', values: [1234] })
    expect(column('valor', ['1.234'], { numberStyle: 'dot' })).toEqual({ format: '#,##0.000', values: [1.234] })
    expect(column('valor', ['10.5'], { numberStyle: 'comma' }).format).toBeUndefined()
    expect(column('valor', ['10.5'], { numberStyle: 'text' })).toEqual({ format: undefined, values: ['10.5'] })
    expect(typesOf('a;b\n1.234;5,5').a).toBe('#,##0')
    expect(typesOf('a;b;c\n1.234;5,5;5.5').a).toBe('texto')
    const { issues } = processCsv('a;b\n1.234;x', { ...DEFAULT_CSV_OPTIONS, output: 'excel' })
    expect(issues.some(({ message }) => message.includes('Não sei se 1.234 é mil ou um e pouco em: a.'))).toBe(true)
  })

  it('só aceita datas que existem, e deixa como texto as que o Excel não guarda', () => {
    expect(column('d', ['31/12/2025', '01/03/1900'])).toEqual({ format: 'dd/mm/yyyy', values: [46022, 61] })
    expect(column('d', ['2025-02-30', '2025-01-01']).format).toBeUndefined()
    expect(column('d', ['12/31/2025']).format).toBeUndefined()
    expect(column('d', ['0001-01-01', '2025-12-31']).values).toEqual(['0001-01-01', 46022])
    expect(column('d', ['2025-12-31 00:00:00.000'])).toEqual({ format: 'dd/mm/yyyy', values: [46022] })
    expect(column('d', ['2025-12-31 23:59:59.999']).format).toBe('dd/mm/yyyy hh:mm:ss.000')
    expect(column('d', ['2025-12-31 10:00:00.123456']).format).toBeUndefined()
    expect(column('d', ['2025-12-31 10:00:00 -0300']).format).toBeUndefined()
  })
})

describe('arquivo .xlsx', () => {
  it('grava texto como texto, e número e data com formato', async () => {
    const files = await unzip(
      await buildWorkbook(sheetOf('cod;nome;preco;data\n00389;"Ação <1> & ""x""\n2ª linha";1.234,50;2025-12-31\n00378;=1+1;;')),
    )
    const sheet = files['xl/worksheets/sheet1.xml']
    expect(sheet).toContain('<c r="A2" s="2" t="inlineStr"><is><t xml:space="preserve">00389</t></is></c>')
    expect(sheet).toContain('s="3" t="inlineStr"><is><t xml:space="preserve">Ação &lt;1&gt; &amp; &quot;x&quot;\n2ª linha</t>')
    expect(sheet).toContain('<c r="C2" s="4"><v>1234.5</v></c><c r="D2" s="5"><v>46022</v></c>')
    expect(sheet).toContain('>=1+1</t>')
    expect(sheet).not.toContain('<f>')
    expect(files['xl/tables/table1.xml']).toContain('ref="A1:D3"')
    expect(files['xl/workbook.xml']).toContain('name="clientes"')
  })

  it('numera os nomes repetidos, sem diferenciar maiúsculas', () => {
    expect(Object.keys(typesOf('Nome;nome;;NOME\na;b;c;d'))).toEqual(['Nome', 'nome 2', 'coluna 3', 'NOME 3'])
  })

  it('sem cabeçalho ou sem linhas, não cria tabela', async () => {
    const noHeader = await unzip(await buildWorkbook(sheetOf('1;2\n3;4', { hasHeader: false })))
    expect(Object.keys(noHeader)).not.toContain('xl/tables/table1.xml')
    expect(noHeader['xl/worksheets/sheet1.xml']).toContain('<row r="1"><c r="A1" s="4"><v>1</v>')
    expect(Object.keys(await unzip(await buildWorkbook(sheetOf('a;b'))))).not.toContain('xl/tables/table1.xml')
  })

  it('continua em outra aba quando passa do limite do Excel', async () => {
    const files = await unzip(await buildWorkbook(sheetOf('a;b\n1;x\n2;x\n3;x'), 3))
    expect(files['xl/workbook.xml']).toContain('name="clientes 1" sheetId="1" r:id="rId1"/><sheet name="clientes 2"')
    expect(files['xl/worksheets/sheet2.xml']).toContain('<c r="A2" s="4"><v>3</v>')
    expect(files['xl/tables/table2.xml']).toContain('ref="A1:B2"')
  })

  it('protege o que quebraria o arquivo', async () => {
    const rows = [['a\u0001b\uD800', '_x0041_', 'z'.repeat(MAX_CELL_LENGTH + 5)]]
    const sheet: Sheet = { name: 'x', columns: ['a', 'b', 'c'].map((name) => ({ name })), rows, hasHeader: true }
    const xml = (await unzip(await buildWorkbook(sheet)))['xl/worksheets/sheet1.xml']
    expect(xml).toContain('>ab</t>')
    expect(xml).toContain('>_x005F_x0041_</t>')
    expect(/z{9,}/.exec(xml)![0]).toHaveLength(MAX_CELL_LENGTH)
    expect(cleanSheetName("'vendas/2026: [a]*?'")).toBe('vendas 2026 a')
    expect(cleanSheetName('')).toBe('Dados')
    expect([0, 25, 26, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA'])
  })
})
