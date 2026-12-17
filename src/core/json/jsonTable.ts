import type { Table } from '../table'
import { formatJson } from './formatJson'
import { decodeString, type JsonNode, type JsonObject } from './parseJson'

/** Transforma uma lista do JSON em linhas e colunas. */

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

export interface JsonTable extends Table {
  lists: JsonList[]
  selected: JsonList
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

export function buildJsonTable(root: JsonNode, options: JsonTableOptions): JsonTable {
  const lists = findLists(root)
  const main = mainList(root, lists)
  const list = lists.find(({ path }) => pathId(path) === options.list) ?? main
  const columnName = (names: string[]) => names.map((name) => name || NO_NAME).join('.')

  const scalar = (node: JsonNode): string => {
    if (node.kind === 'number') return options.decimalComma ? node.raw.replace('.', ',') : node.raw
    if (node.kind === 'literal') return node.raw === 'null' ? '' : node.raw
    if (node.kind === 'string') return decodeString(node.raw)
    return formatJson(node, { indent: '', joinShort: false, sortNames: false, readable: true })
  }

  const cell = (node: JsonNode): string =>
    node.kind === 'array' && !node.items.some(isContainer) ? node.items.map(scalar).join(', ') : scalar(node)

  /** Objeto dentro de objeto vira colunas: cliente.nome, cliente.cidade. */
  const flatten = (node: JsonObject, prefix: string[], target: Map<string, string>, skipLists = false): void => {
    for (const { name, value } of node.entries) {
      const names = [...prefix, name]
      if (value.kind === 'object' && value.entries.length) flatten(value, names, target, skipLists)
      else if (value.kind === 'object') target.set(columnName(names), '')
      else if (value.kind !== 'array' || !skipLists) target.set(columnName(names), cell(value))
    }
  }

  const ownCells = (node: JsonNode): Map<string, string> => {
    const cells = new Map<string, string>()
    if (node.kind === 'object') flatten(node, [], cells)
    else if (node.kind === 'array') {
      node.items.forEach((item, index) => cells.set(`coluna ${index + 1}`, cell(item)))
    } else cells.set(columnName(list.path.slice(-1)) || 'valor', cell(node))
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
  const body = rows.map((row) => [
    ...above.map((name) => row.above.get(name) ?? ''),
    ...own.map((name) => row.own.get(name) ?? ''),
  ])

  const describe = ({ path, rows: { length } }: Found): JsonList => ({
    id: pathId(path),
    path: path.map((name) => name || NO_NAME).join('.'),
    rows: length,
  })
  return {
    header,
    rows: body,
    lists: lists.map(describe),
    selected: describe(list),
  }
}
