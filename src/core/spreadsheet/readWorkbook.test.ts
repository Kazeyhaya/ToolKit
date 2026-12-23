import { describe, expect, it } from 'vitest'
import { buildWorkbook } from '../xlsx/workbook'
import { writeZip } from '../xlsx/zip'
import { parseOdsRows, parseSharedStrings, parseXlsxSheet, readWorkbook } from './readWorkbook'
import { parseXml } from '../xml/parseXml'

const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer())

describe('parseXlsxSheet', () => {
  const shared = ['NCM', 'Descrição', 'Café torrado']

  it('coloca cada célula na coluna da referência e lê texto compartilhado', () => {
    const xml = `<worksheet><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
      <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>22.5</v></c></row>
    </sheetData></worksheet>`
    expect(parseXlsxSheet(xml, shared)).toEqual([
      ['NCM', 'Descrição'],
      ['Café torrado', '22.5'],
    ])
  })

  it('preenche as colunas puladas com vazio', () => {
    const xml = `<worksheet><sheetData>
      <row r="1"><c r="A1"><v>1</v></c><c r="C1"><v>3</v></c></row>
    </sheetData></worksheet>`
    expect(parseXlsxSheet(xml, shared)).toEqual([['1', '', '3']])
  })

  it('mantém os zeros à esquerda guardados como texto e limpa o número científico', () => {
    const xml = `<worksheet><sheetData>
      <row r="1"><c r="A1" t="inlineStr"><is><t>00389</t></is></c><c r="B1"><v>8.9999999999999993E-3</v></c></row>
    </sheetData></worksheet>`
    expect(parseXlsxSheet(xml, [])).toEqual([['00389', '0.009']])
  })
})

describe('parseSharedStrings', () => {
  it('junta os pedaços de texto formatado de cada entrada', () => {
    const xml = `<sst><si><t>Simples</t></si><si><r><t>Rico </t></r><r><t>e partido</t></r></si></sst>`
    expect(parseSharedStrings(xml)).toEqual(['Simples', 'Rico e partido'])
  })

  it('desfaz as entidades', () => {
    expect(parseSharedStrings('<sst><si><t>A &amp; B</t></si></sst>')).toEqual(['A & B'])
  })
})

describe('parseOdsRows', () => {
  it('desfaz a repetição de células e corta as vazias do fim', () => {
    const xml = `<table:table xmlns:table="t" xmlns:office="o" xmlns:text="x" table:name="Consulta">
      <table:table-row>
        <table:table-cell office:value-type="string"><text:p>NCM</text:p></table:table-cell>
        <table:table-cell office:value-type="float" office:value="22.5"><text:p>22,5</text:p></table:table-cell>
        <table:table-cell table:number-columns-repeated="1000"/>
      </table:table-row>
    </table:table>`
    expect(parseOdsRows(parseXml(xml).root)).toEqual([['NCM', '22,5']])
  })

  it('preserva uma linha em branco no meio e descarta as do fim', () => {
    const xml = `<table:table xmlns:table="t" xmlns:text="x">
      <table:table-row><table:table-cell><text:p>a</text:p></table:table-cell></table:table-row>
      <table:table-row table:number-rows-repeated="3"/>
      <table:table-row><table:table-cell><text:p>b</text:p></table:table-cell></table:table-row>
      <table:table-row table:number-rows-repeated="500"/>
    </table:table>`
    expect(parseOdsRows(parseXml(xml).root)).toEqual([['a'], [], [], [], ['b']])
  })
})

describe('readWorkbook', () => {
  it('lê de volta um .xlsx escrito pelo próprio ToolKit', async () => {
    const blob = await buildWorkbook({
      name: 'Produtos',
      hasHeader: true,
      columns: [{ name: 'NCM' }, { name: 'Alíquota' }],
      rows: [
        ['30049069', 0.009],
        ['84242000', 22.5],
      ],
    })
    const workbook = await readWorkbook(await bytes(blob))
    expect(workbook.sheets).toHaveLength(1)
    expect(workbook.sheets[0].name).toBe('Produtos')
    expect(workbook.sheets[0].rows).toEqual([
      ['NCM', 'Alíquota'],
      ['30049069', '0.009'],
      ['84242000', '22.5'],
    ])
  })

  it('lê um .ods de verdade (zip com mimetype e content.xml)', async () => {
    const content = `<?xml version="1.0"?>
      <office:document-content xmlns:office="o" xmlns:table="t" xmlns:text="x">
        <office:body><office:spreadsheet>
          <table:table table:name="Dados">
            <table:table-row>
              <table:table-cell office:value-type="string"><text:p>Código</text:p></table:table-cell>
              <table:table-cell office:value-type="string"><text:p>NCM</text:p></table:table-cell>
            </table:table-row>
            <table:table-row>
              <table:table-cell office:value-type="float" office:value="12"><text:p>12</text:p></table:table-cell>
              <table:table-cell office:value-type="string"><text:p>30049069</text:p></table:table-cell>
            </table:table-row>
          </table:table>
        </office:spreadsheet></office:body>
      </office:document-content>`
    const blob = await writeZip([
      { path: 'mimetype', content: ['application/vnd.oasis.opendocument.spreadsheet'] },
      { path: 'content.xml', content: [content] },
    ])
    const workbook = await readWorkbook(await bytes(blob))
    expect(workbook.sheets[0].name).toBe('Dados')
    expect(workbook.sheets[0].rows).toEqual([
      ['Código', 'NCM'],
      ['12', '30049069'],
    ])
  })

  it('lê um .csv detectando o separador', async () => {
    const csv = 'NCM;Alíquota\r\n30049069;0,009\r\n'
    const workbook = await readWorkbook(new TextEncoder().encode(csv))
    expect(workbook.sheets[0].rows).toEqual([
      ['NCM', 'Alíquota'],
      ['30049069', '0,009'],
    ])
  })
})
