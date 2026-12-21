/** Diferença linha a linha entre dois textos, pelo algoritmo de Myers: o menor número de mudanças. */

export type DiffOp = { kind: 'same' | 'removed' | 'added'; text: string; /** Número da linha no texto de origem. */ line: number }

/** Acima disso a comparação ficaria lenta no navegador. */
export const MAX_DIFF_LINES = 20_000

export function diffLines(a: string[], b: string[], same: (x: string, y: string) => boolean = (x, y) => x === y): DiffOp[] {
  // O começo e o fim iguais saem direto: costuma ser quase tudo.
  let start = 0
  while (start < a.length && start < b.length && same(a[start], b[start])) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && same(a[endA - 1], b[endB - 1])) {
    endA--
    endB--
  }
  const middle = myers(a.slice(start, endA), b.slice(start, endB), same).map((op) => ({ ...op, line: op.line + start }))
  return [
    ...a.slice(0, start).map((text, i) => ({ kind: 'same' as const, text, line: i + 1 })),
    ...middle,
    ...a.slice(endA).map((text, i) => ({ kind: 'same' as const, text, line: endA + i + 1 })),
  ]
}

/** Mais mudanças que isso, os trechos do meio saem inteiros como removidos e incluídos. */
const MAX_CHANGES = 2500

function myers(a: string[], b: string[], same: (x: string, y: string) => boolean): DiffOp[] {
  const n = a.length
  const m = b.length
  const max = Math.min(n + m, MAX_CHANGES)
  const offset = max + 1
  const v = new Int32Array(2 * max + 3)
  // Cada passo guarda só a faixa que a volta vai ler: a memória cresce com as mudanças, e não com o texto.
  const trace: Int32Array[] = []
  let found = false
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1
      let y = x - k
      while (x < n && y < m && same(a[x], b[y])) {
        x++
        y++
      }
      v[offset + k] = x
      if (x >= n && y >= m) {
        found = true
        break
      }
    }
  }
  if (!found) {
    return [
      ...a.map((text, i) => ({ kind: 'removed' as const, text, line: i + 1 })),
      ...b.map((text, i) => ({ kind: 'added' as const, text, line: i + 1 })),
    ]
  }

  // Volta pelo caminho guardado, do fim para o começo.
  const ops: DiffOp[] = []
  let x = n
  let y = m
  for (let d = trace.length - 1; d >= 0; d--) {
    const previous = trace[d]
    const at = (k: number) => previous[k + d + 1]
    const k = x - y
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1
    // No primeiro passo, o caminho começa do zero nas duas listas.
    const prevX = d === 0 ? 0 : at(prevK)
    const prevY = d === 0 ? 0 : prevX - prevK
    while (x > prevX && y > prevY) {
      ops.push({ kind: 'same', text: a[x - 1], line: x })
      x--
      y--
    }
    if (d === 0) break
    if (x === prevX) ops.push({ kind: 'added', text: b[y - 1], line: y })
    else ops.push({ kind: 'removed', text: a[x - 1], line: x })
    x = prevX
    y = prevY
  }
  return ops.reverse()
}
