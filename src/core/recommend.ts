/**
 * Indica a ferramenta certa a partir do que a pessoa escreve ("preciso arrumar um csv").
 * Compara o texto com o nome, a descrição, as situações de uso, as necessidades e as
 * palavras-chave de cada ferramenta. O catálogo vem de fora, para esta lógica não
 * depender da interface e poder ser testada sozinha.
 */

export interface ToolEntry {
  mode: string
  label: string
  description: string
  /** Situação de uso ("Uma nota foi rejeitada..."). */
  when: string
  /** Frases "Preciso de…" ligadas à ferramenta. */
  needs: string[]
  /** Termos que a pessoa pode digitar e que não aparecem nos textos acima. */
  keywords: string[]
}

export interface Recommendation {
  mode: string
  score: number
  /** A necessidade que melhor explica a indicação; vazio quando nenhuma casou. */
  reason: string
}

/** Peso de cada lugar onde o termo pode bater, do mais decisivo ao mais genérico. */
const WEIGHT = { keyword: 6, label: 5, need: 4, description: 2, when: 1 }

/** Palavras curtas e de ligação que não ajudam a escolher a ferramenta. */
const STOPWORDS = new Set([
  'de',
  'do',
  'da',
  'dos',
  'das',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'para',
  'pra',
  'por',
  'com',
  'sem',
  'um',
  'uma',
  'os',
  'as',
  'ou',
  'que',
  'me',
  'meu',
  'minha',
  'ao',
  'quero',
  'queria',
  'preciso',
  'gostaria',
  'fazer',
  'ter',
  'ver',
  'como',
  'qual',
  'quais',
  'onde',
  'isso',
  'esse',
  'essa',
  'este',
  'esta',
  'algum',
  'alguma',
  'tem',
])

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Quebra o texto em termos úteis, sem acento, sem palavras de ligação. */
export function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token))
}

/** Dois termos casam quando são iguais ou um começa com o outro (planilh → planilha). */
const matches = (a: string, b: string) => a === b || (a.length >= 3 && b.startsWith(a)) || (b.length >= 3 && a.startsWith(b))

const includesToken = (fieldTokens: string[], token: string) => fieldTokens.some((other) => matches(other, token))

interface Indexed {
  entry: ToolEntry
  order: number
  label: string[]
  description: string[]
  when: string[]
  keywords: string[]
  needs: { text: string; normalized: string; tokens: string[] }[]
}

const index = (entry: ToolEntry, order: number): Indexed => ({
  entry,
  order,
  label: tokenize(entry.label),
  description: tokenize(entry.description),
  when: tokenize(entry.when),
  keywords: entry.keywords.flatMap(tokenize),
  needs: entry.needs.map((text) => ({ text, normalized: normalize(text), tokens: tokenize(text) })),
})

/** Pontua uma ferramenta contra os termos da busca e escolhe a necessidade que melhor a explica. */
function scoreTool(tool: Indexed, queryTokens: string[], query: string): Recommendation {
  let score = 0
  const needHits = new Map<string, number>()

  for (const token of queryTokens) {
    let best = 0
    if (includesToken(tool.keywords, token)) best = Math.max(best, WEIGHT.keyword)
    if (includesToken(tool.label, token)) best = Math.max(best, WEIGHT.label)
    if (includesToken(tool.description, token)) best = Math.max(best, WEIGHT.description)
    if (includesToken(tool.when, token)) best = Math.max(best, WEIGHT.when)
    for (const need of tool.needs) {
      if (includesToken(need.tokens, token)) {
        best = Math.max(best, WEIGHT.need)
        needHits.set(need.text, (needHits.get(need.text) ?? 0) + 1)
      }
    }
    score += best
  }

  // Uma necessidade escrita quase por inteiro ("arrumar um csv") pesa mais e vira o motivo.
  for (const need of tool.needs) {
    if (need.tokens.length > 1 && query.includes(need.normalized)) {
      score += WEIGHT.need * 2
      needHits.set(need.text, (needHits.get(need.text) ?? 0) + need.tokens.length)
    }
  }

  const reason = [...needHits].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] ?? ''
  return { mode: tool.entry.mode, score, reason }
}

/** Ferramentas indicadas para a busca, da mais provável para a menos; vazio quando nada casa. */
export function recommendTools(query: string, catalog: ToolEntry[]): Recommendation[] {
  const queryTokens = tokenize(query)
  if (!queryTokens.length) return []
  const normalized = normalize(query)
  const indexed = catalog.map(index)
  return indexed
    .map((tool) => ({ tool, result: scoreTool(tool, queryTokens, normalized) }))
    .filter(({ result }) => result.score > 0)
    .sort((a, b) => b.result.score - a.result.score || a.tool.order - b.tool.order)
    .map(({ result }) => result)
}
