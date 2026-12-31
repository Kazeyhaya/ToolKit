/**
 * De-para das colunas da planilha do cliente para os campos do modelo.
 * Reconhecimento automático por nome, detecção da linha de cabeçalho e do ×100.
 * Portado do app de referência.
 */

import { CAMPOS, type CampoId } from './campos'
import { chave, numero, texto } from './texto'

export type Origem = { tipo: 'coluna'; coluna: number; fracao: boolean } | { tipo: 'fixo'; valor: string } | { tipo: 'vazio' }

export type Mapeamento = Record<CampoId, Origem>

/** Campos de redução que podem dividir a mesma coluna ("Red (%)" vale para CBS, IBS UF e IBS Mun). */
const PODEM_REPETIR: CampoId[] = ['cbsRed', 'ibsUfRed', 'ibsMunRed']

/** chave() do cabeçalho sem o ano no fim ("ALIQ. CBS 2027" -> "aliqcbs"). */
function chaveColuna(valor: unknown): string {
  return chave(valor).replace(/(?<=[a-z])20\d{2}$/, '')
}

const TODOS_SINONIMOS = new Set(CAMPOS.flatMap((c) => c.sinonimos))

/**
 * Linha do cabeçalho: entre as 30 primeiras, a que tem mais nomes de coluna conhecidos.
 * Devolve o índice em `linhas` (0 se nada for reconhecido).
 */
export function detectarCabecalho(linhas: unknown[][]): number {
  let melhor = 0
  let pontos = 0
  linhas.slice(0, 30).forEach((linha, i) => {
    const n = (linha ?? []).filter((v) => TODOS_SINONIMOS.has(chaveColuna(v))).length
    if (n > pontos) {
      pontos = n
      melhor = i
    }
  })
  return melhor
}

export function nomeColuna(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  }
  return s
}

export function cabecalhos(linhas: unknown[][], linhaCabecalho: number): string[] {
  const largura = Math.max(0, ...linhas.slice(linhaCabecalho, linhaCabecalho + 200).map((l) => (l ?? []).length))
  const cab = linhas[linhaCabecalho] ?? []
  return Array.from({ length: largura }, (_, i) => texto(cab[i]) || `Coluna ${nomeColuna(i)}`)
}

/** Identifica o formato da planilha, para lembrar o mapeamento da próxima vez. */
export function assinatura(cabs: string[]): string {
  return cabs.map(chave).join('|')
}

export function mapeamentoVazio(): Mapeamento {
  const m = {} as Mapeamento
  for (const c of CAMPOS) {
    m[c.id] = c.padrao !== undefined ? { tipo: 'fixo', valor: c.padrao } : { tipo: 'vazio' }
  }
  return m
}

/** Liga cada campo à coluna de mesmo nome (pela lista de sinônimos) ou a um valor fixo padrão. */
export function sugerirMapeamento(cabs: string[], dados: unknown[][]): Mapeamento {
  const m = mapeamentoVazio()
  const chaves = cabs.map(chaveColuna)
  const usadas = new Set<number>()

  for (const campo of CAMPOS) {
    let coluna = -1
    for (const sin of campo.sinonimos) {
      const i = chaves.findIndex((k, idx) => k === sin && (!usadas.has(idx) || PODEM_REPETIR.includes(campo.id)))
      if (i >= 0) {
        coluna = i
        break
      }
    }
    if (coluna < 0 && (campo.id === 'ncm' || campo.id === 'cclasstrib')) {
      const parte = campo.id === 'ncm' ? 'ncm' : 'cclasstrib'
      coluna = chaves.findIndex((k, idx) => !usadas.has(idx) && k.includes(parte) && !k.includes('descricao'))
    }
    if (coluna >= 0) {
      usadas.add(coluna)
      m[campo.id] = { tipo: 'coluna', coluna, fracao: !!campo.podeSerFracao && pareceFracao(dados, coluna) }
    }
  }
  return m
}

/**
 * Coluna de percentual que vem em fração: todos os números entre 0 e 1 e pelo menos um maior que zero.
 * Texto com "%" já é percentual e não conta.
 */
export function pareceFracao(dados: unknown[][], coluna: number): boolean {
  let maior = 0
  for (const linha of dados) {
    const v = linha?.[coluna]
    if (typeof v === 'string' && v.includes('%')) continue
    const n = numero(v)
    if (n !== null && !Number.isNaN(n)) maior = Math.max(maior, n)
  }
  return maior > 0 && maior <= 1
}
