import { formatJson } from './formatJson'
import { decodeString, type JsonNode, type JsonObject } from './parseJson'

/** Transforma uma lista do JSON em linhas e colunas para colar no Excel. */

export interface JsonList {
  /** Identifica a lista entre as opções. */
  id: string
  /** Caminho até ela, ex.: "pedidos.itens". Vazio na raiz. */
  path: string
  rows: number
}

export interface JsonTableOptions {
  /** `id` da lista. Se ela não existir no JSON, vale a principal. */
  list: string | null
  /** Vírgula nos decimais: com ponto, o Excel em português lê 10.5 como data. */
  decimalComma: boolean
  /** Repete em cada linha os campos de fora da lista, como o número do pedido. */
  withParents: boolean
}

export interface JsonTable {
  text: string
  rows: number
  columns: number
  lists: JsonList[]
  selected: JsonList
  /** Colunas com valores que o Excel mudaria ao colar. */
  riskyColumns: string[]
  /** Células que tinham quebra de linha ou Tab. */
  joinedCells: number
}

interface Parent {
  path: string[]
  node: JsonObject
}

interface Found {
  path: string[]
  rows: { node: JsonNode; parents: Parent[] }[]
}

const NO_NAME = '(sem nome)'
const pathId = (path: string[]) => JSON.stringify(path)
const isContainer = (node: JsonNode) => node.kind === 'object' || node.kind === 'array'

/** Todas as listas do JSON. As de mesmo caminho, como os itens de cada pedido, viram uma só. */
function findLists(root: JsonNode): Found[] {
  const found = new Map<string, Found>()

  const visit = (node: JsonNode, path: string[], parents: Parent[]): void => {
    if (node.kind === 'object') {
      const inner = [...parents, { path, node }]
      for (const { name, value } of node.entries) if (isContainer(value)) visit(value, [...path, name], inner)
    }
    if (node.kind === 'array') {
      const id = pathId(path)
      const list = found.get(id) ?? { path, rows: [] }
      found.set(id, list)
      for (const item of node.items) {
        list.rows.push({ node: item, parents })
        if (item.kind === 'object') visit(item, path, parents)
      }
    }
  }

  visit(root, [], [])
  // Um objeto na raiz também pode virar tabela, com uma linha só.
  if (root.kind !== 'array') found.set(pathId([]), { path: [], rows: [{ node: root, parents: [] }] })
  return [...found.values()].filter(({ path, rows }) => rows.length || !path.length)
}

/** A própria raiz, se for uma lista. Senão, a lista de objetos mais próxima dela, e a maior. */
function mainList(root: JsonNode, lists: Found[]): Found {
  const top = lists.find(({ path }) => !path.length)!
  if (root.kind === 'array') return top
  const [best] = lists
    .filter(({ path, rows }) => path.length && rows.some(({ node }) => node.kind === 'object'))
    .toSorted((a, b) => a.path.length - b.path.length || b.rows.length - a.rows.length)
  return best ?? top
}

/** O que o Excel altera: zeros à esquerda, mais de 15 dígitos, "1.5" e textos que parecem fórmula. */
const isRisky = (text: string) =>
  /^0\d+$/.test(text) || /^-?\d{16,}$/.test(text) || /^\d+\.\d+$/.test(text) || /^(?:[=+@]|-(?![\d\s]|$))./.test(text)

const longNumber = (raw: string) => raw.replace(/^-|\.|[eE].*$/g, '').replace(/^0+/, '').length > 15

export function buildJsonTable(root: JsonNode, options: JsonTableOptions): JsonTable {
  const lists = findLists(root)
  const main = mainList(root, lists)
  const list = lists.find(({ path }) => pathId(path) === options.list) ?? main
  const risky = new Set<string>()
  let joinedCells = 0

  const oneLine = (text: string) => text.replace(/\s*[\t\r\n]+\s*/g, ' ')
  const columnName = (names: string[]) => oneLine(names.map((name) => name || NO_NAME).join('.'))

  const scalar = (node: JsonNode, column: string): string => {
    if (node.kind === 'number') {
      if (longNumber(node.raw)) risky.add(column)
      return options.decimalComma ? node.raw.replace('.', ',') : node.raw
    }
    if (node.kind === 'literal') return node.raw === 'null' ? '' : node.raw
    if (node.kind !== 'string') return formatJson(node, { indent: '', joinShort: false, sortNames: false, readable: true })
    const text = decodeString(node.raw)
    if (isRisky(text)) risky.add(column)
    return text
  }

  const cell = (node: JsonNode, column: string): string => {
    const isSimpleList = node.kind === 'array' && !node.items.some(isContainer)
    const text = isSimpleList ? node.items.map((item) => scalar(item, column)).join(', ') : scalar(node, column)
    const line = oneLine(text)
    if (line !== text) joinedCells++
    // O Excel trata aspas no começo da célula como delimitador.
    return line.startsWith('"') ? `"${line.replaceAll('"', '""')}"` : line
  }

  /** Objeto dentro de objeto vira colunas: cliente.nome, cliente.cidade. */
  const flatten = (node: JsonObject, prefix: string[], target: Map<string, string>, skipLists = false): void => {
    for (const { name, value } of node.entries) {
      const names = [...prefix, name]
      if (value.kind === 'object' && value.entries.length) flatten(value, names, target, skipLists)
      else if (value.kind === 'object') target.set(columnName(names), '')
      else if (value.kind !== 'array' || !skipLists) target.set(columnName(names), cell(value, columnName(names)))
    }
  }

  const ownCells = (node: JsonNode): Map<string, string> => {
    const cells = new Map<string, string>()
    if (node.kind === 'object') flatten(node, [], cells)
    else if (node.kind === 'array') {
      node.items.forEach((item, index) => {
        const column = `coluna ${index + 1}`
        cells.set(column, cell(item, column))
      })
    } else {
      const column = columnName(list.path.slice(-1)) || 'valor'
      cells.set(column, cell(node, column))
    }
    return cells
  }

  const parentCache = new Map<JsonObject, Map<string, string>>()
  const parentCells = ({ node, path }: Parent): Map<string, string> => {
    const cached = parentCache.get(node)
    if (cached) return cached
    const cells = new Map<string, string>()
    flatten(node, path, cells, true)
    parentCache.set(node, cells)
    return cells
  }

  const rows = list.rows.map(({ node, parents }) => ({
    own: ownCells(node),
    above: new Map(options.withParents ? parents.flatMap((parent) => [...parentCells(parent)]) : []),
  }))
  const own = [...new Set(rows.flatMap((row) => [...row.own.keys()]))]
  const above = [...new Set(rows.flatMap((row) => [...row.above.keys()]))]
  const taken = new Set(own)

  const header = [...above.map((name) => (taken.has(name) ? `${name} (nível de cima)` : name)), ...own]
  const lines = rows.map((row) => [
    ...above.map((name) => row.above.get(name) ?? ''),
    ...own.map((name) => row.own.get(name) ?? ''),
  ])

  const describe = ({ path, rows: { length } }: Found): JsonList => ({
    id: pathId(path),
    path: path.map((name) => name || NO_NAME).join('.'),
    rows: length,
  })
  return {
    text: header.length ? [header, ...lines].map((cells) => cells.join('\t')).join('\n') : '',
    rows: lines.length,
    columns: header.length,
    lists: lists.map(describe),
    selected: describe(list),
    riskyColumns: [...risky],
    joinedCells,
  }
}
