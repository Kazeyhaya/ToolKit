const CLOSING: Record<string, string> = { "'": "'", '"': '"', '`': '`', '[': ']' }

/**
 * Divide "a, COALESCE(b, c)" só nas vírgulas de fora, sem cortar textos entre aspas
 * nem o que está entre parênteses. Itens vazios ficam de fora.
 */
export function splitList(text: string, separators = /[,;\t\r\n]/): string[] {
  const items: string[] = []
  let current = ''
  let depth = 0
  let closing = ''
  for (const char of text) {
    if (closing) {
      if (char === closing) closing = ''
    } else if (CLOSING[char]) {
      closing = CLOSING[char]
    } else if (char === '(') {
      depth++
    } else if (char === ')') {
      depth = Math.max(0, depth - 1)
    } else if (depth === 0 && separators.test(char)) {
      items.push(current)
      current = ''
      continue
    }
    current += char
  }
  return [...items, current].map((item) => item.trim()).filter(Boolean)
}

/**
 * Valores de uma lista. Só uma aspa no começo do item protege o separador:
 * em D'Ávila, o apóstrofo é parte do texto.
 */
export function splitValues(text: string, separators: string): string[] {
  const quoted = String.raw`\s*'((?:[^']|'')*)'\s*(?=[${separators}]|$)`
  const plain = `([^${separators}]+)`
  return Array.from(text.matchAll(new RegExp(`${quoted}|${plain}`, 'g')), ([, inQuotes, raw]) =>
    inQuotes === undefined ? raw.trim() : inQuotes.replaceAll("''", "'"),
  ).filter((value) => value !== '')
}
