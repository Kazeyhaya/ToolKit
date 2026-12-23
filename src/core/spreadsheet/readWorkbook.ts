/**
 * Leitura de planilhas sem depender de nada de fora: .xlsx e .ods são zips de XML,
 * descompactados pelo próprio navegador; .csv passa pelo leitor que já existe.
 * Tudo volta como texto, para os códigos (NCM, CST) não perderem os zeros à esquerda.
 */

import { columnNumber } from '../excel/references'
import { childElements, find, findAll, localName, parseXml, type XmlElement } from '../xml/parseXml'
import { detectSeparator, parseCsv } from '../csv/parseCsv'
import { SEPARATORS } from '../table'

/** Uma aba da planilha: o nome e as linhas, a primeira delas o cabeçalho. */
export interface SheetData {
  name: string
  rows: string[][]
}

export interface Workbook {
  sheets: SheetData[]
}

/** Quantas células vazias repetidas em sequência vale a pena materializar (o ODS repete até 1024). */
const MAX_REPEAT = 100_000

/* ---------- Porta de entrada ---------- */

/** Lê os bytes de um arquivo e descobre sozinho se é xlsx, ods ou csv. */
export async function readWorkbook(bytes: Uint8Array): Promise<Workbook> {
  if (isZip(bytes)) {
    const files = await readZip(bytes)
    if (files.has('xl/workbook.xml')) return readXlsx(files)
    if (files.has('content.xml')) return readOds(files)
    throw new Error('O arquivo é um zip, mas não parece uma planilha xlsx nem ods.')
  }
  return readCsv(bytes)
}

const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b

/* ---------- CSV ---------- */

function readCsv(bytes: Uint8Array): Workbook {
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '')
  const separator = detectSeparator(text)
  const char = separator ? SEPARATORS[separator].char : '\n'
  const rows = parseCsv(text.replace(/\r\n?/g, '\n'), char).rows.map((row) => row.cells)
  return { sheets: [{ name: 'CSV', rows: padRows(rows) }] }
}

/* ---------- xlsx ---------- */

function readXlsx(files: Map<string, Uint8Array>): Workbook {
  const shared = parseSharedStrings(text(files.get('xl/sharedStrings.xml')))
  const order = sheetOrder(text(files.get('xl/workbook.xml')), text(files.get('xl/_rels/workbook.xml.rels')))
  const sheets = order.flatMap(({ name, path }) => {
    const xml = files.get(path) ?? files.get('xl/' + path)
    return xml ? { name, rows: padRows(parseXlsxSheet(text(xml), shared)) } : []
  })
  return { sheets: sheets.length ? sheets : [{ name: 'Planilha', rows: [] }] }
}

/** Nome e caminho de cada aba, na ordem das guias. */
function sheetOrder(workbookXml: string, relsXml: string): { name: string; path: string }[] {
  if (!workbookXml) return []
  const rels = new Map(
    findAll(parseXml(relsXml || '<r/>').root, 'Relationship').map((rel) => [attr(rel, 'Id'), attr(rel, 'Target')]),
  )
  return findAll(parseXml(workbookXml).root, 'sheet').map((sheet, index) => {
    const target = rels.get(attr(sheet, 'r:id')) ?? `worksheets/sheet${index + 1}.xml`
    return { name: attr(sheet, 'name') || `Planilha ${index + 1}`, path: cleanTarget(target) }
  })
}

/** "/xl/worksheets/sheet1.xml" e "../worksheets/sheet1.xml" viram "xl/worksheets/sheet1.xml". */
const cleanTarget = (target: string) => 'xl/' + target.replace(/^\/?xl\//, '').replace(/^\.\.\//, '').replace(/^\//, '')

/** Cada `<si>` do sharedStrings.xml vira um texto, juntando os pedaços de texto formatado. */
export function parseSharedStrings(xml: string): string[] {
  if (!xml) return []
  return childElements(parseXml(xml).root)
    .filter((element) => localName(element) === 'si')
    .map(deepText)
}

/** Lê as linhas de uma aba, colocando cada célula na coluna certa pela referência (A1, B3...). */
export function parseXlsxSheet(xml: string, shared: string[]): string[][] {
  const data = find(parseXml(xml).root, 'sheetData')
  if (!data) return []
  return childElements(data)
    .filter((element) => localName(element) === 'row')
    .map((row) => {
      const cells: string[] = []
      let next = 0
      for (const c of childElements(row).filter((element) => localName(element) === 'c')) {
        const ref = attr(c, 'r')
        const column = ref ? columnNumber(ref.replace(/\d+$/, '')) - 1 : next
        if (column >= 0) {
          while (cells.length < column) cells.push('')
          cells[column] = cellText(c, shared)
          next = column + 1
        }
      }
      return cells
    })
}

/** O texto de uma célula, conforme o tipo (`t`): texto compartilhado, texto na própria célula ou número. */
function cellText(c: XmlElement, shared: string[]): string {
  const type = attr(c, 't')
  if (type === 's') return shared[Number(textAt(c, 'v'))] ?? ''
  if (type === 'inlineStr') return deepText(find(c, 'is'))
  if (type === 'str') return textAt(c, 'v')
  if (type === 'b') return textAt(c, 'v') === '1' ? 'VERDADEIRO' : 'FALSO'
  return numberText(textAt(c, 'v'))
}

/* ---------- ods ---------- */

function readOds(files: Map<string, Uint8Array>): Workbook {
  const root = parseXml(text(files.get('content.xml'))).root
  const sheets = findAll(root, 'table').map((table, index) => ({
    name: attr(table, 'table:name') || `Planilha ${index + 1}`,
    rows: padRows(parseOdsRows(table)),
  }))
  return { sheets: sheets.length ? sheets : [{ name: 'Planilha', rows: [] }] }
}

/** Lê as linhas de uma tabela do ODS, desfazendo as repetições de linhas e de células vazias. */
export function parseOdsRows(table: XmlElement): string[][] {
  const rows: string[][] = []
  let blankRows = 0
  for (const rowElement of findAll(table, 'table-row')) {
    const cells = parseOdsRow(rowElement)
    const repeat = repeatCount(attr(rowElement, 'table:number-rows-repeated'))
    if (!cells.length) {
      blankRows += repeat
      continue
    }
    for (; blankRows > 0; blankRows--) rows.push([])
    for (let n = 0; n < repeat; n++) rows.push(cells)
  }
  return rows
}

function parseOdsRow(row: XmlElement): string[] {
  const cells: string[] = []
  let blank = 0
  for (const cell of childElements(row)) {
    const name = localName(cell)
    if (name !== 'table-cell' && name !== 'covered-table-cell') continue
    const repeat = repeatCount(attr(cell, 'table:number-columns-repeated'))
    const value = odsCellText(cell)
    if (!value) {
      blank += repeat
      continue
    }
    for (; blank > 0; blank--) cells.push('')
    for (let n = 0; n < repeat; n++) cells.push(value)
  }
  return cells
}

/** O que a célula do ODS mostra: o texto dos parágrafos ou, na falta deles, o valor numérico. */
function odsCellText(cell: XmlElement): string {
  const paragraphs = childElements(cell).filter((element) => localName(element) === 'p')
  if (paragraphs.length) return paragraphs.map(deepText).join('\n').trim()
  const value = attr(cell, 'office:value')
  return value ? numberText(value) : ''
}

const repeatCount = (raw: string) => {
  const count = Number(raw)
  return Number.isFinite(count) && count > 1 ? Math.min(count, MAX_REPEAT) : 1
}

/* ---------- Zip ---------- */

const SIG_EOCD = 0x06054b50
const SIG_CENTRAL = 0x02014b50

/** Descompacta um zip inteiro em memória: caminho de cada arquivo para os seus bytes. */
export async function readZip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 0xffff; i--) {
    if (view.getUint32(i, true) === SIG_EOCD) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('O arquivo não é um zip válido.')
  const count = view.getUint16(eocd + 10, true)
  let pointer = view.getUint32(eocd + 16, true)

  const decoder = new TextDecoder()
  const out = new Map<string, Uint8Array>()
  for (let i = 0; i < count; i++) {
    if (pointer + 46 > bytes.length || view.getUint32(pointer, true) !== SIG_CENTRAL) break
    const method = view.getUint16(pointer + 10, true)
    const compressedSize = view.getUint32(pointer + 20, true)
    const nameLength = view.getUint16(pointer + 28, true)
    const extraLength = view.getUint16(pointer + 30, true)
    const commentLength = view.getUint16(pointer + 32, true)
    const localOffset = view.getUint32(pointer + 42, true)
    const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength))
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true)
    out.set(name, await inflate(bytes.subarray(dataStart, dataStart + compressedSize), method))
    pointer += 46 + nameLength + extraLength + commentLength
  }
  return out
}

/** Método 8 é deflate cru, o único que o Excel e o LibreOffice usam; 0 é guardado sem compactar. */
async function inflate(data: Uint8Array, method: number): Promise<Uint8Array> {
  if (method === 0 || data.length === 0) return data
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/* ---------- Apoio ---------- */

const decoder = new TextDecoder()
const text = (bytes?: Uint8Array) => (bytes ? decoder.decode(bytes) : '')

const attr = (element: XmlElement, name: string): string => {
  const raw = element.attributes.find((attribute) => attribute.name === name)?.raw
  return raw ? decodeEntities(raw.slice(1, -1)) : ''
}

const textAt = (element: XmlElement, name: string): string => deepText(find(element, name))

/** Junta todo o texto de um elemento e dos seus filhos, já desfazendo as entidades (&amp; etc.). */
function deepText(element?: XmlElement): string {
  if (!element) return ''
  let out = ''
  for (const node of element.children) {
    if (node.kind === 'text') out += decodeEntities(node.raw)
    else if (node.kind === 'cdata') out += node.raw.slice(9, -3)
    else if (node.kind === 'element') out += deepText(node)
  }
  return out
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decodeEntities = (raw: string) =>
  raw.includes('&')
    ? raw.replace(/&(#x?)?([\da-z]+);/gi, (entity, number: string | undefined, name: string) => {
        if (!number) return ENTITIES[name] ?? entity
        const code = Number.parseInt(name, number === '#' ? 10 : 16)
        return code <= 0x10ffff ? String.fromCodePoint(code) : entity
      })
    : raw

/** Transforma o número guardado (ex.: 8.9999999999999993E-3) num texto limpo (0.009). */
function numberText(value: string): string {
  if (!value) return ''
  const number = Number(value)
  return Number.isFinite(number) ? String(number) : value
}

/** Deixa todas as linhas com a mesma largura, preenchendo com vazio o que falta. */
function padRows(rows: string[][]): string[][] {
  const width = rows.reduce((longest, row) => Math.max(longest, row.length), 0)
  for (const row of rows) while (row.length < width) row.push('')
  return rows
}
