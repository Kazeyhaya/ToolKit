/**
 * Confere se a formatação só mexeu em espaços, quebras de linha e maiúsculas.
 * Evita entregar um SQL que mudou de sentido, como "= @p" virando "= @ p".
 */
export function isSameSql(before: string, after: string, backslashEscapes: boolean): boolean {
  const a = readPieces(before, backslashEscapes)
  const b = readPieces(after, backslashEscapes)
  if (a.length !== b.length) return false
  return a.every((piece, i) => piece.text === b[i].text && isSafeGap(a, b, i))
}

interface Piece {
  /** Texto, comentário, nome entre aspas ou um único caractere. */
  text: string
  /** Havia espaço antes. */
  gap: boolean
}

const COMMENT = String.raw`--[^\n]*|/\*[\s\S]*?\*/`
const STANDARD_STRING = String.raw`'(?:[^']|'')*'`
const BACKSLASH_STRING = String.raw`'(?:[^'\\]|\\[\s\S]|'')*'`
const QUOTED_NAME = '"[^"]*"|`[^`]*`'

function readPieces(sql: string, backslashEscapes: boolean): Piece[] {
  const text = backslashEscapes ? BACKSLASH_STRING : STANDARD_STRING
  const pattern = new RegExp(`(${COMMENT})|(${text}|${QUOTED_NAME})|(\\s+)|[\\s\\S]`, 'g')
  const pieces: Piece[] = []
  let gap = false
  for (const [piece, comment, literal, space] of sql.matchAll(pattern)) {
    if (space) {
      gap = true
      continue
    }
    // O recuo de comentários pode mudar; textos e nomes entre aspas, não.
    const normalized = comment ? comment.replace(/\s+/g, '') : literal ? literal : piece.toLowerCase()
    pieces.push({ text: normalized, gap })
    gap = false
  }
  return pieces
}

const isWord = (text: string | undefined) => text !== undefined && /^[\p{L}\d_]$/u.test(text)
const isOperator = (text: string | undefined) => text !== undefined && /^[-+*/<>=!:@#$%&|^~?]$/.test(text)

/** Um espaço criado ou removido entre as peças `i - 1` e `i` mantém o sentido? */
function isSafeGap(before: Piece[], after: Piece[], i: number): boolean {
  if (i === 0 || before[i].gap === after[i].gap) return true
  const previous = before[i - 1].text
  const current = before[i].text

  if (isWord(previous) && isWord(current)) return false
  if (isOperator(previous) && isOperator(current)) {
    if (before[i].gap) return false // "= :cod" não pode virar "=:cod"
    return startsOperand(before, i) // "=@p" pode virar "= @p", mas "<=" não pode virar "< ="
  }
  if (/^[:@#$%\\]$/.test(previous) && isWord(current)) return isModulo(before, i)

  // N'texto' não pode virar N 'texto'.
  return before[i].gap || !(current.startsWith("'") && isStringPrefix(before, i - 1))
}

/** O operador em `i` pertence ao valor seguinte: -1, @variavel, :parametro. */
function startsOperand(pieces: Piece[], i: number): boolean {
  const next = pieces[i + 1]
  const isGlued = next !== undefined && !next.gap && !isOperator(next.text)
  return isGlued && /^[-+:@#$~?]$/.test(pieces[i].text) && pieces[i - 1].text !== pieces[i].text
}

/** Em "a%b" o sinal é resto da divisão; em "%s" é parâmetro. */
const isModulo = (pieces: Piece[], i: number) =>
  pieces[i - 1].text === '%' && !pieces[i - 1].gap && isWord(pieces[i - 2]?.text)

/** Letra colada ao texto que muda o tipo dele: N'...', E'...'. */
const isStringPrefix = (pieces: Piece[], i: number) =>
  /^[nebxq]$/.test(pieces[i].text) && (pieces[i].gap || !isWord(pieces[i - 1]?.text))
