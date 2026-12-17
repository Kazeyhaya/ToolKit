import type { StreamParser } from '@codemirror/language'

/** Classificação do JSON para colorir. As cores ficam em styles/tokens.css. */

export type JsonTokenKind = 'name' | 'string' | 'number' | 'literal' | 'punctuation'

export const jsonParser: StreamParser<null> = {
  name: 'json',
  startState: () => null,
  token(stream): JsonTokenKind | null {
    if (stream.eatSpace()) return null
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return stream.match(/^\s*:/, false) ? 'name' : 'string'
    if (stream.match(/^-?\d[\d.eE+-]*/)) return 'number'
    if (stream.match(/^(?:true|false|null)\b/)) return 'literal'
    return /[{}[\],:]/.test(stream.next()!) ? 'punctuation' : null
  },
}
