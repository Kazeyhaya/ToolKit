/**
 * Leitor de JSON. Ao contrário do JSON.parse, guarda cada valor como foi escrito:
 * números longos não são arredondados, nomes repetidos não somem e todo erro
 * vem com a posição e o motivo em português.
 */

export interface JsonEntry {
  /** Nome com as aspas e os códigos originais. */
  raw: string
  name: string
  value: JsonNode
  /** Posição do nome no texto. */
  start: number
}

export type JsonNode =
  | { kind: 'object'; entries: JsonEntry[] }
  | { kind: 'array'; items: JsonNode[] }
  /** `raw` inclui as aspas. */
  | { kind: 'string'; raw: string }
  | { kind: 'number'; raw: string }
  | { kind: 'literal'; raw: 'true' | 'false' | 'null' }

export type JsonObject = Extract<JsonNode, { kind: 'object' }>

/** Erro de escrita, na posição em que precisa ser corrigido. */
export class JsonError extends Error {
  readonly position: number
  constructor(message: string, position: number) {
    super(message)
    this.position = position
  }
}

export interface ParsedJson {
  root: JsonNode
  /** Nomes que aparecem mais de uma vez no mesmo objeto. */
  repeated: JsonEntry[]
  /** Posições de espaços invisíveis entre os valores. */
  invisible: number[]
}

/** Evita travar o navegador com um texto que só abre colchetes. */
const MAX_DEPTH = 1000

const BLANK = /[ \t\n\r\u00A0\u2007\u202F\u200B-\u200D\u2060\uFEFF]/
const INVISIBLE = /[^ \t\n\r]/
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
/** Tudo o que alguém pode ter escrito no lugar de um número ou de uma palavra. */
const LOOSE_WORD = /[^\s,:[\]{}"]+/y
const ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y

/** Como outras linguagens escrevem os valores que o JSON também tem. */
const FOREIGN_WORDS: Record<string, string> = {
  True: 'true',
  TRUE: 'true',
  False: 'false',
  FALSE: 'false',
  None: 'null',
  NULL: 'null',
  Null: 'null',
  nil: 'null',
  undefined: 'null',
  NaN: 'null',
  Infinity: 'null',
}

/** Texto de um valor entre aspas, com os códigos já convertidos. */
export const decodeString = (raw: string): string => JSON.parse(raw) as string

/** @throws {JsonError} no primeiro erro encontrado. */
export function parseJson(source: string): ParsedJson {
  const repeated: JsonEntry[] = []
  const invisible: number[] = []
  let position = 0

  const fail: (message: string, at?: number) => never = (message, at = position) => {
    throw new JsonError(message, at)
  }

  const match = (pattern: RegExp): string => {
    pattern.lastIndex = position
    return pattern.exec(source)?.[0] ?? ''
  }

  const skipBlank = () => {
    while (position < source.length && BLANK.test(source[position])) {
      if (INVISIBLE.test(source[position])) invisible.push(position)
      position++
    }
    if (source[position] === '/' && /[/*]/.test(source[position + 1] ?? '')) {
      fail('JSON não aceita comentários. Apague este trecho')
    }
  }

  const readString = (): string => {
    const start = position
    position++
    for (;;) {
      const char = source[position]
      if (char === '"') return source.slice(start, ++position)
      if (char === undefined || char === '\n' || char === '\r') fail('Este texto começa com aspas, mas não termina', start)
      if (char === '\t') fail('Há um Tab dentro do texto. Troque por \\t ou por um espaço')
      if (char < ' ') fail('Há um caractere de controle dentro do texto. Apague-o')
      if (char !== '\\') position++
      else {
        const escape = match(ESCAPE)
        if (!escape) fail('Barra invertida sozinha dentro do texto. Escreva duas: \\\\')
        position += escape.length
      }
    }
  }

  const readName = (): string => {
    const char = source[position]
    if (char === '"') return readString()
    if (char === "'" || char === '“' || char === '”') return fail('O nome do campo precisa de aspas duplas retas: "nome"')
    if (char === ',') return fail('Há uma vírgula sobrando aqui')
    const word = match(LOOSE_WORD)
    if (/^\d+$/.test(word) && /\d\s*,\s*$/.test(source.slice(Math.max(0, position - 5), position))) {
      return fail('Aqui deveria começar um campo. Número com decimais usa ponto, e não vírgula: 10.5')
    }
    if (word) return fail(`O nome do campo precisa de aspas duplas: "${word.slice(0, 40)}"`)
    return fail('Aqui deveria vir o nome de um campo, entre aspas duplas')
  }

  const failWord = (): never => {
    const word = match(LOOSE_WORD)
    const char = source[position]
    if (char === undefined) return fail('O JSON termina antes da hora: falta um valor')
    if (char === "'" || char === '“' || char === '”') return fail('Textos precisam de aspas duplas retas, e não de \' ou “ ”')
    if (char === '<' && position === source.search(/\S/)) return fail('Isto parece XML ou HTML, e não JSON')
    if (char === ',') return fail('Falta um valor antes desta vírgula')
    if (char === '}' || char === ']') return fail(`Falta um valor antes de ${char}`)
    if (Object.hasOwn(FOREIGN_WORDS, word)) return fail(`${word} não existe em JSON. Use ${FOREIGN_WORDS[word]}`)
    if (/^-?0\d+$/.test(word)) return fail(`Número não pode começar com zero. Se for um código, use aspas: "${word}"`)
    if (/^[+-]?[\d.]/.test(word)) return fail(`Número escrito de um jeito que o JSON não aceita: ${word.slice(0, 40)}`)
    if (word) return fail(`Texto sem aspas: ${word.slice(0, 40)}`)
    return fail(`Aqui deveria vir um valor, e não ${char}`)
  }

  /** Confere o que vem depois de um valor. Devolve false quando a lista ou o objeto terminou. */
  const hasNext = (close: '}' | ']', opened: number): boolean => {
    const end = position
    skipBlank()
    const char = source[position]
    if (char === close) {
      position++
      return false
    }
    if (char === ',') {
      const comma = position++
      skipBlank()
      if (source[position] === close) fail(`Há uma vírgula sobrando antes de ${close}`, comma)
      return true
    }
    if (char === undefined) fail(close === '}' ? 'A chave { aberta aqui não foi fechada' : 'O colchete [ aberto aqui não foi fechado', opened)
    if (char === '}' || char === ']') fail(`Aqui deveria fechar com ${close}, e não com ${char}`)
    const hasInnerQuotes = source[end - 1] === '"' && /[\p{L}\d]/u.test(char)
    const hint = hasInnerQuotes ? '. Se as aspas fazem parte do texto, escreva \\"' : ''
    return fail(`Falta uma vírgula depois deste valor${hint}`, Math.max(0, end - 1))
  }

  const readObject = (depth: number): JsonNode => {
    const opened = position++
    const entries: JsonEntry[] = []
    const names = new Set<string>()
    skipBlank()
    if (source[position] === '}') {
      position++
      return { kind: 'object', entries }
    }
    do {
      skipBlank()
      if (position >= source.length) fail('A chave { aberta aqui não foi fechada', opened)
      const start = position
      const raw = readName()
      const name = decodeString(raw)
      skipBlank()
      if (source[position] !== ':') fail(`Faltam dois-pontos depois de ${raw.slice(0, 40)}`, start)
      position++
      const entry: JsonEntry = { raw, name, start, value: readValue(depth + 1) }
      entries.push(entry)
      if (names.has(name)) repeated.push(entry)
      names.add(name)
    } while (hasNext('}', opened))
    return { kind: 'object', entries }
  }

  const readArray = (depth: number): JsonNode => {
    const opened = position++
    const items: JsonNode[] = []
    skipBlank()
    if (source[position] === ']') {
      position++
      return { kind: 'array', items }
    }
    if (position >= source.length) fail('O colchete [ aberto aqui não foi fechado', opened)
    do items.push(readValue(depth + 1))
    while (hasNext(']', opened))
    return { kind: 'array', items }
  }

  const readValue = (depth: number): JsonNode => {
    if (depth > MAX_DEPTH) fail(`Há mais de ${MAX_DEPTH} níveis, um dentro do outro`)
    skipBlank()
    const char = source[position]
    if (char === '{') return readObject(depth)
    if (char === '[') return readArray(depth)
    if (char === '"') return { kind: 'string', raw: readString() }
    const word = match(LOOSE_WORD)
    if (word === 'true' || word === 'false' || word === 'null') {
      position += word.length
      return { kind: 'literal', raw: word }
    }
    if (word && match(NUMBER) === word) {
      position += word.length
      return { kind: 'number', raw: word }
    }
    return failWord()
  }

  const root = readValue(0)
  skipBlank()
  if (position < source.length) {
    if (/[{[]/.test(source[position])) fail('Aqui começa outro JSON. Cole um de cada vez, ou junte todos em uma lista: [ ... , ... ]')
    fail('O JSON já terminou, mas ainda há texto depois dele')
  }
  return { root, repeated, invisible }
}
