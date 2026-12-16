/**
 * Devolve às colunas e tabelas a grafia digitada.
 *
 * A biblioteca de formatação trata palavras como "date", "type" e "year" sempre como
 * comando, mesmo quando são nomes de colunas. Aqui, o que está em posição de nome
 * (depois de SELECT, vírgula, operador...) volta a ser como foi colado.
 */
export function restoreNames(original: string, formatted: string, backslashEscapes: boolean): string {
  const before = readTokens(original, backslashEscapes)
  const after = readTokens(formatted, backslashEscapes)
  if (before.length !== after.length) return formatted

  let result = ''
  let position = 0
  after.forEach((token, i) => {
    const typed = before[i].text
    const changed = token.text !== typed && token.text.toLowerCase() === typed.toLowerCase()
    const restored = changed && isName(after, i) ? typed : token.text
    result += formatted.slice(position, token.index) + restored
    position = token.index + token.text.length
  })
  return result + formatted.slice(position)
}

interface Token {
  text: string
  index: number
}

/** Comentários ficam de fora: eles não mudam e não contam como vizinhos. */
function readTokens(sql: string, backslashEscapes: boolean): Token[] {
  const string = backslashEscapes ? String.raw`'(?:[^'\\]|\\[\s\S]|'')*'` : `'(?:[^']|'')*'`
  const pattern = new RegExp(
    String.raw`(--[^\n]*|/\*[\s\S]*?\*/|\s+)|${string}|"[^"]*"|\x60[^\x60]*\x60|\[[^\]]*\]|[@#:$]*[\p{L}_][\p{L}\d_$#]*|\d[\d.]*|::|[\s\S]`,
    'gu',
  )
  const tokens: Token[] = []
  for (const match of sql.matchAll(pattern)) {
    if (!match[1]) tokens.push({ text: match[0], index: match.index })
  }
  return tokens
}

/** Depois destas palavras e sinais vem um valor ou um nome, e não um comando. */
const BEFORE_NAME = new Set(
  ('( , . = < > + - * / % | & ! select distinct all where and or not on having when then else case by set ' +
    'between like in is from join update into table').split(' '),
)

/** Palavras que são comando mesmo em posição de nome. */
const ALWAYS_COMMAND = new Set(
  ('select distinct all top where and or not on having when then else case end by set between like in is null from ' +
    'join inner left right full outer cross natural lateral update insert delete into values exists any some with as ' +
    'default true false primary foreign unique constraint check references interval cast convert union except ' +
    'intersect over partition order group limit offset fetch only lock nolock current_date current_time ' +
    'current_timestamp session_user system_user collate escape unnest array').split(' '),
)

const TYPE_CONVERSIONS = new Set(['convert', 'try_convert'])

function isName(tokens: Token[], i: number): boolean {
  const word = (index: number) => tokens[index]?.text.toLowerCase() ?? ''
  if (!/^[\p{L}_]/u.test(word(i)) || ALWAYS_COMMAND.has(word(i))) return false

  const next = word(i + 1)
  if (next === '(' || next.startsWith("'")) return false // função, tipo com tamanho ou DATE '...'

  const previous = word(i - 1)
  if (previous === '(' && TYPE_CONVERSIONS.has(word(i - 2))) return false // convert(date, ...)
  if (/^\d/.test(previous)) return word(i - 2) === 'top'
  return BEFORE_NAME.has(previous)
}
