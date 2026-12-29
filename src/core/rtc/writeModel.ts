/**
 * Escreve o .xlsx do modelo do iCompany com as abas IBS_CBS e Produtos preenchidas.
 * Não depende de nada de fora: o próprio navegador compacta o arquivo (writeZip).
 * Códigos saem como texto (zeros à esquerda preservados); alíquotas e reduções, como
 * número em célula formatada como porcentagem.
 */

import { columnName } from '../excel/references'
import { writeZip } from '../xlsx/zip'
import { buildModel, type ModelCell, type ModelData } from './buildModel'
import { IBS_CBS_SHEET, PRODUTOS_SHEET, type ModelSheet } from './modelTemplate'
import type { NormalizationResult } from './engine'

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006'
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

/** Posição do formato de porcentagem em cellXfs (styles.xml). */
const PERCENT_STYLE = 1

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

const escapeXml = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[&<>"]/g, (char) => ENTITIES[char])

/** Gera o .xlsx a partir do resultado já normalizado. */
export function writeRtcModel(result: NormalizationResult): Promise<Blob> {
  return writeModelData(buildModel(result))
}

/** Separado para os testes poderem montar as linhas à mão. */
export function writeModelData(data: ModelData): Promise<Blob> {
  const sheets = [
    { sheet: IBS_CBS_SHEET, rows: data.ibsCbs },
    { sheet: PRODUTOS_SHEET, rows: data.produtos },
  ]

  return writeZip([
    {
      path: '[Content_Types].xml',
      content: [
        `${XML}<Types xmlns="${PACKAGE}/content-types">`,
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
        '<Default Extension="xml" ContentType="application/xml"/>',
        `<Override PartName="/xl/workbook.xml" ContentType="${CONTENT}.sheet.main+xml"/>`,
        `<Override PartName="/xl/styles.xml" ContentType="${CONTENT}.styles+xml"/>`,
        ...sheets.map(
          (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${CONTENT}.worksheet+xml"/>`,
        ),
        '</Types>',
      ],
    },
    {
      path: '_rels/.rels',
      content: [
        `${XML}<Relationships xmlns="${PACKAGE}/relationships">`,
        `<Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/>`,
        '</Relationships>',
      ],
    },
    {
      path: 'xl/workbook.xml',
      content: [
        `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>`,
        ...sheets.map(({ sheet }, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`),
        '</sheets></workbook>',
      ],
    },
    {
      path: 'xl/_rels/workbook.xml.rels',
      content: [
        `${XML}<Relationships xmlns="${PACKAGE}/relationships">`,
        ...sheets.map(
          (_, index) => `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
        ),
        `<Relationship Id="rId${sheets.length + 1}" Type="${RELATIONS}/styles" Target="styles.xml"/>`,
        '</Relationships>',
      ],
    },
    { path: 'xl/styles.xml', content: [styles()] },
    ...sheets.map(({ sheet, rows }, index) => ({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      content: worksheet(sheet, rows),
    })),
  ])
}

function styles(): string {
  return [
    `${XML}<styleSheet xmlns="${MAIN}">`,
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.00%"/></numFmts>',
    '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>',
    '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>',
    '<borders count="1"><border/></borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="2">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
    '</cellXfs>',
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('')
}

function* worksheet(sheet: ModelSheet, rows: ModelCell[][]) {
  yield `${XML}<worksheet xmlns="${MAIN}"><sheetData>`
  // Linha 1: os rótulos dos grupos. Linha 2: os nomes das colunas.
  yield row(
    1,
    sheet.columns.map((column) => column.group ?? ''),
    sheet,
  )
  yield row(
    2,
    sheet.columns.map((column) => column.header),
    sheet,
  )
  for (let index = 0; index < rows.length; index++) {
    yield row(index + 3, rows[index], sheet)
  }
  yield '</sheetData></worksheet>'
}

function row(number: number, cells: ModelCell[], sheet: ModelSheet): string {
  const parts = cells.map((value, column) => cell(`${columnName(column)}${number}`, value, sheet.columns[column]?.kind))
  return `<row r="${number}">${parts.join('')}</row>`
}

/** Célula: número de porcentagem com estilo próprio, número comum, ou texto embutido. */
function cell(ref: string, value: ModelCell, kind?: 'text' | 'percent'): string {
  if (typeof value === 'number') {
    const style = kind === 'percent' ? ` s="${PERCENT_STYLE}"` : ''
    return `<c r="${ref}"${style}><v>${value}</v></c>`
  }
  if (value === '') return ''
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
}
