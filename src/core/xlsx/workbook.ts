import { chunk } from '../text'
import { writeZip } from './zip'

/** Monta uma planilha do Excel (.xlsx) já formatada: cabeçalho fixo, filtro, larguras e tipos. */

export interface SheetColumn {
  name: string
  /** Formato do Excel, ex.: "dd/mm/yyyy". Sem ele, a coluna é texto. */
  format?: string
}

export interface Sheet {
  name: string
  columns: SheetColumn[]
  /** Número vira número; texto vira texto, mesmo que pareça número ou fórmula. */
  rows: (string | number)[][]
  hasHeader: boolean
}

/** O que cabe no Excel. */
export const MAX_SHEET_ROWS = 1_048_576
export const MAX_CELL_LENGTH = 32_767

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006'
const CONTENT = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

/** Posições em `cellXfs`. Os formatos de número e data vêm depois. */
const STYLE = { header: 1, text: 2, multiline: 3, firstFormat: 4 }
const FIRST_FORMAT_ID = 164

/** `maxRows` só muda nos testes. O que passa do limite de uma aba continua na seguinte. */
export async function buildWorkbook(sheet: Sheet, maxRows = MAX_SHEET_ROWS): Promise<Blob> {
  const formats = [...new Set(sheet.columns.flatMap(({ format }) => format ?? []))]
  const parts = chunk(sheet.rows, maxRows - (sheet.hasHeader ? 1 : 0))
  const baseName = cleanSheetName(sheet.name)
  const widths = measureColumns(sheet)
  const sheets = parts.map((rows, index) => {
    const ending = parts.length > 1 ? ` ${index + 1}` : ''
    return {
      id: index + 1,
      name: baseName.slice(0, 31 - ending.length) + ending,
      rows,
      // Uma tabela do Excel precisa de cabeçalho e de pelo menos uma linha.
      hasTable: sheet.hasHeader && rows.length > 0,
    }
  })
  const tables = sheets.filter(({ hasTable }) => hasTable)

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
          ({ id }) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="${CONTENT}.worksheet+xml"/>`,
        ),
        ...tables.map(({ id }) => `<Override PartName="/xl/tables/table${id}.xml" ContentType="${CONTENT}.table+xml"/>`),
        '</Types>',
      ],
    },
    { path: '_rels/.rels', content: [writeRelations([['officeDocument', 'xl/workbook.xml']])] },
    {
      path: 'xl/workbook.xml',
      content: [
        `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>`,
        ...sheets.map(({ id, name }) => `<sheet name="${escapeXml(name)}" sheetId="${id}" r:id="rId${id}"/>`),
        '</sheets></workbook>',
      ],
    },
    {
      path: 'xl/_rels/workbook.xml.rels',
      content: [
        writeRelations([
          ...sheets.map(({ id }): [string, string] => ['worksheet', `worksheets/sheet${id}.xml`]),
          ['styles', 'styles.xml'],
        ]),
      ],
    },
    { path: 'xl/styles.xml', content: [writeStyles(formats)] },
    ...sheets.map(({ id, rows, hasTable }) => ({
      path: `xl/worksheets/sheet${id}.xml`,
      content: writeSheet({ ...sheet, rows }, formats, widths, hasTable),
    })),
    ...tables.flatMap(({ id, rows }) => [
      { path: `xl/worksheets/_rels/sheet${id}.xml.rels`, content: [writeRelations([['table', `../tables/table${id}.xml`]])] },
      { path: `xl/tables/table${id}.xml`, content: [writeTable(id, sheet.columns, rows.length)] },
    ]),
  ])
}

/* ---------- Partes do arquivo ---------- */

function writeRelations(targets: [type: string, target: string][]): string {
  const items = targets.map(
    ([type, target], index) => `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/${type}" Target="${target}"/>`,
  )
  return `${XML}<Relationships xmlns="${PACKAGE}/relationships">${items.join('')}</Relationships>`
}

function writeStyles(formats: string[]): string {
  const numFmts = formats.map((format, index) => `<numFmt numFmtId="${FIRST_FORMAT_ID + index}" formatCode="${escapeXml(format)}"/>`)
  const style = (attributes: string, alignment: string) =>
    `<xf xfId="0" borderId="0" ${attributes} applyAlignment="1"><alignment ${alignment}/></xf>`
  const styles = [
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    style('numFmtId="49" fontId="1" fillId="2" applyFont="1" applyFill="1"', 'vertical="center"'),
    // 49 é o formato Texto: ao editar a célula, os zeros à esquerda continuam.
    style('numFmtId="49" fontId="0" fillId="0" applyNumberFormat="1"', 'vertical="top"'),
    style('numFmtId="49" fontId="0" fillId="0" applyNumberFormat="1"', 'vertical="top" wrapText="1"'),
    ...formats.map((_, index) =>
      style(`numFmtId="${FIRST_FORMAT_ID + index}" fontId="0" fillId="0" applyNumberFormat="1"`, 'vertical="top"'),
    ),
  ]
  return [
    `${XML}<styleSheet xmlns="${MAIN}">`,
    numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.join('')}</numFmts>` : '',
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts>',
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F3864"/><bgColor indexed="64"/></patternFill></fill></fills>',
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    `<cellXfs count="${styles.length}">${styles.join('')}</cellXfs>`,
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('')
}

/** Quantas linhas são escritas de cada vez. */
const ROWS_PER_PART = 1000

function* writeSheet({ columns, rows, hasHeader }: Sheet, formats: string[], widths: number[], hasTable: boolean) {
  const letters = columns.map((_, index) => columnLetter(index))
  const styles = columns.map(({ format }) => (format ? STYLE.firstFormat + formats.indexOf(format) : STYLE.text))
  const first = hasHeader ? 2 : 1
  const last = Math.max(1, first + rows.length - 1)
  const lastLetter = letters[letters.length - 1]

  yield `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${RELATIONS}"><dimension ref="A1:${lastLetter}${last}"/>`
  yield '<sheetViews><sheetView workbookViewId="0">'
  if (hasHeader) {
    yield '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>'
  }
  yield '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'
  yield widths
    .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" style="${styles[index]}" customWidth="1"/>`)
    .join('')
  yield '</cols><sheetData>'

  if (hasHeader) {
    const cells = columns.map(({ name }, index) => textCell(`${letters[index]}1`, STYLE.header, name))
    yield `<row r="1" ht="21" customHeight="1">${cells.join('')}</row>`
  }
  for (let start = 0; start < rows.length; start += ROWS_PER_PART) {
    let part = ''
    for (let index = start; index < Math.min(start + ROWS_PER_PART, rows.length); index++) {
      const number = first + index
      part += `<row r="${number}">`
      rows[index].forEach((value, column) => {
        const ref = letters[column] + number
        if (typeof value === 'number') part += `<c r="${ref}" s="${styles[column]}"><v>${value}</v></c>`
        else if (value) part += textCell(ref, value.includes('\n') ? STYLE.multiline : STYLE.text, value)
      })
      part += '</row>'
    }
    yield part
  }

  yield '</sheetData>'
  if (rows.length) {
    // Sem isto, cada código como 00389 ganha um triângulo verde de aviso.
    yield `<ignoredErrors><ignoredError sqref="A${first}:${lastLetter}${last}" numberStoredAsText="1"/></ignoredErrors>`
  }
  if (hasTable) yield '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>'
  yield '</worksheet>'
}

/** Como "Formatar como Tabela" do Excel: o filtro e as faixas acompanham a ordenação. */
function writeTable(id: number, columns: SheetColumn[], rows: number): string {
  const ref = `A1:${columnLetter(columns.length - 1)}${rows + 1}`
  const items = columns.map(({ name }, index) => `<tableColumn id="${index + 1}" name="${escapeXml(name)}"/>`)
  return [
    `${XML}<table xmlns="${MAIN}" id="${id}" name="Dados${id}" displayName="Dados${id}" ref="${ref}" totalsRowShown="0">`,
    `<autoFilter ref="${ref}"/><tableColumns count="${items.length}">${items.join('')}</tableColumns>`,
    '<tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>',
  ].join('')
}

/* ---------- Células ---------- */

const textCell = (ref: string, style: number, text: string) =>
  `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(text.slice(0, MAX_CELL_LENGTH))}</t></is></c>`

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }

/** Caracteres de controle não existem em XML, e o Excel lê "_x0041_" como a letra A. */
const escapeXml = (text: string) =>
  text
    .replace(/_(?=x[\da-f]{4}_)/gi, '_x005F_')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/[&<>"]/g, (char) => ENTITIES[char])

/** 0 = A, 25 = Z, 26 = AA. */
export function columnLetter(index: number): string {
  let letters = ''
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters
  }
  return letters
}

const MIN_WIDTH = 8
const MAX_WIDTH = 60
/** A setinha do filtro fica por cima do fim do nome. */
const FILTER_ARROW = 4

function measureColumns({ columns, rows, hasHeader }: Sheet): number[] {
  return columns.map(({ name, format }, index) => {
    const length = (value: string | number) => {
      if (typeof value === 'string') return Math.max(...value.slice(0, 1000).split('\n').map((line) => line.length))
      if (!format) return 0
      return format.startsWith('dd') ? format.length : value.toFixed(format.split('.')[1]?.length ?? 0).length * 1.2
    }
    const longest = rows.reduce((longest, row) => Math.max(longest, length(row[index])), 0)
    const width = Math.max(MIN_WIDTH, longest + 2, hasHeader ? name.length * 1.1 + FILTER_ARROW : 0)
    return Math.min(MAX_WIDTH, Math.ceil(width))
  })
}

/** O Excel não aceita estes caracteres no nome da aba, nem mais de 31 letras. */
export const cleanSheetName = (name: string) =>
  name
    .replace(/[[\]:*?/\\\p{Cc}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 31)
    .replace(/^[' ]+|[' ]+$/g, '') || 'Dados'
