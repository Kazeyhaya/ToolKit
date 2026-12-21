/** Consulta de cStat: o que significa o código que a SEFAZ devolveu. */

export type RejectionKind = 'autorizacao' | 'rejeicao' | 'denegacao' | 'outro'

/** Código, texto, tipo, documento de origem, outros textos e nota de exclusão. */
export type RejectionRow = [
  code: number,
  text: string,
  kind: RejectionKind,
  source: string,
  alt?: [text: string, source: string][],
  excluded?: string,
]

export interface RejectionTable {
  source: string
  /** AAAA-MM-DD. */
  date: string
  items: RejectionRow[]
}

export interface Rejection {
  code: number
  text: string
  kind: RejectionKind
  source: string
  /** O mesmo código em outro serviço ou em outra nota técnica. */
  alternatives: { text: string; source: string }[]
  /** A nota técnica mais recente risca o código. */
  excluded?: string
}

export interface RejectionIndex {
  date: string
  source: string
  items: Rejection[]
  folded: string[]
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export function indexRejections(table: RejectionTable): RejectionIndex {
  const items = table.items.map(([code, text, kind, source, alt = [], excluded]) => ({
    code,
    text,
    kind,
    source,
    alternatives: alt.map(([text, source]) => ({ text, source })),
    excluded,
  }))
  return {
    date: table.date,
    source: table.source,
    items,
    folded: items.map((item) => fold([item.code, item.text, ...item.alternatives.map(({ text }) => text)].join(' '))),
  }
}

export const MAX_REJECTIONS = 60

/**
 * Aceita o número, palavras do texto ou a mensagem inteira da SEFAZ ("cStat 539 - Rejeição: ...").
 * Com um número de 3 ou 4 dígitos, mostra aquele código.
 */
export function searchRejections(index: RejectionIndex, query: string): { items: Rejection[]; total: number } {
  const text = query.trim()
  if (!text) return { items: [], total: 0 }
  const number = /(?:^|\D)(\d{3,4})(?!\d)/.exec(text)?.[1]
  if (number) {
    const exact = index.items.find(({ code }) => code === Number(number))
    if (exact) return { items: [exact], total: 1 }
  }
  // Só números: os códigos que começam com eles.
  if (/^\d{1,4}$/.test(text)) {
    const found = index.items.filter(({ code }) => String(code).startsWith(text))
    return { items: found.slice(0, MAX_REJECTIONS), total: found.length }
  }
  // As palavras da mensagem, sem "Rejeição:" e sem o que varia de nota para nota.
  const words = fold(text.replace(/rejei[cç][aã]o\s*:?/gi, ''))
    .replace(/\[[^\]]*\]/g, ' ')
    .split(/[^\p{L}\d-]+/u)
    .filter((word) => word.length > 1)
  if (!words.length) return { items: [], total: 0 }
  const found = index.items.filter((_, position) => words.every((word) => index.folded[position].includes(word)))
  return { items: found.slice(0, MAX_REJECTIONS), total: found.length }
}

export const KIND_LABELS: Record<RejectionKind, string> = {
  autorizacao: 'Autorização',
  rejeicao: 'Rejeição',
  denegacao: 'Denegação',
  outro: 'Resultado',
}
