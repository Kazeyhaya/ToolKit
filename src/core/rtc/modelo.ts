/**
 * Preenche o modelo RTC (o mesmo .xlsx que o importador do iCompany lê) mexendo só
 * nas células de dados: formatação, listas, fórmulas de conferência e as demais abas
 * ficam como estão. Portado do app de referência, usando o zip do próprio ToolKit
 * (readZip/writeZip) no lugar do JSZip.
 */

import { readZip } from '../spreadsheet/readWorkbook'
import { writeZip } from '../xlsx/zip'
import type { CfopItem, Excecao, NcmItem, Regra } from './normalizador'

export interface DadosModelo {
  regras: Regra[]
  ncms: NcmItem[]
  excecoes: Excecao[]
  cfops?: CfopItem[]
  /** Lojas e tabelas de ICMS em que os CFOPs valem: cada CFOP vira uma linha por combinação. */
  lojas?: string[]
  tabelas?: string[]
}

type Valor = string | number | null

/** Os dados entram a partir da linha 4 (1: cabeçalho, 2: campo no sistema, 3: exemplo). */
const PRIMEIRA_LINHA = 4

const decoder = new TextDecoder('utf-8')

/** Preenche o modelo e devolve o .xlsx pronto para baixar. */
export async function preencherModelo(modelo: ArrayBuffer | Uint8Array, dados: DadosModelo): Promise<Blob> {
  const bytes = modelo instanceof Uint8Array ? modelo : new Uint8Array(modelo)
  const cruas = await readZip(bytes)
  const partes = new Map<string, string>()
  for (const [caminho, conteudo] of cruas) partes.set(caminho, decoder.decode(conteudo))

  const abas = caminhosDasAbas(partes)

  preencherAba(
    partes,
    abas,
    'Regras',
    dados.regras.map((r) => ({
      A: r.id,
      B: r.descricao,
      C: r.cst,
      D: r.cclasstrib,
      J: r.cbsAliq,
      K: r.cbsRed,
      L: r.cbsDif,
      M: r.ibsUfAliq,
      N: r.ibsMunAliq,
      O: r.ibsUfRed,
      P: r.ibsMunRed,
      Q: r.ibsDif,
      V: r.isCst || null,
      W: r.isClassTrib || null,
      X: r.isAliq,
      Z: `${r.produtos} produto(s), ${r.ncms} NCM(s)`,
    })),
  )

  preencherAba(
    partes,
    abas,
    'NCM',
    dados.ncms.map((n) => ({
      A: n.ncm,
      B: n.descricao,
      C: n.regra,
      F: n.divergentes > 0 ? `${n.divergentes} de ${n.produtos} produto(s) com outra regra, nas exceções` : `${n.produtos} produto(s)`,
    })),
  )

  // Sem loja ou tabela a célula fica vazia, para escolher na tela de importação
  const lojas = dados.lojas?.length ? dados.lojas : ['']
  const tabelas = dados.tabelas?.length ? dados.tabelas : ['']
  preencherAba(
    partes,
    abas,
    'ICMS_CFOP',
    lojas.flatMap((loja) =>
      tabelas.flatMap((tabela) =>
        (dados.cfops ?? []).map((c) => ({
          A: loja,
          B: tabela,
          C: c.cfop,
          D: c.regra,
          F: c.descricao,
        })),
      ),
    ),
  )

  preencherAba(
    partes,
    abas,
    'Excecoes',
    dados.excecoes.map((e) => ({
      A: e.id,
      B: e.descricao,
      C: 'S',
      F: 0,
      J: e.produtos.join(','),
      N: e.regra,
      Q: `NCM ${e.ncms.slice(0, 10).join(', ')}${e.ncms.length > 10 ? '...' : ''}`,
    })),
  )

  return writeZip([...partes].map(([path, texto]) => ({ path, content: [texto] })))
}

function caminhosDasAbas(partes: Map<string, string>): Map<string, string> {
  const workbook = partes.get('xl/workbook.xml') ?? ''
  const rels = partes.get('xl/_rels/workbook.xml.rels') ?? ''
  const alvo = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = atributo(m[0], 'Id')
    const target = atributo(m[0], 'Target')
    if (id && target) {
      alvo.set(id, target.startsWith('/') ? target.slice(1) : 'xl/' + target)
    }
  }
  const abas = new Map<string, string>()
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const nome = atributo(m[0], 'name')
    const id = atributo(m[0], 'r:id')
    if (nome && id && alvo.has(id)) {
      abas.set(desescapar(nome), alvo.get(id)!)
    }
  }
  return abas
}

function preencherAba(partes: Map<string, string>, abas: Map<string, string>, nome: string, linhas: Record<string, Valor>[]): void {
  const caminho = abas.get(nome)
  if (!caminho) throw new Error(`O modelo não tem a aba '${nome}'.`)
  if (linhas.length === 0) return
  const xml = partes.get(caminho)
  if (xml === undefined) throw new Error(`Aba '${nome}' sem arquivo no modelo.`)
  partes.set(caminho, preencherXml(xml, linhas))
}

export function preencherXml(xml: string, linhas: Record<string, Valor>[]): string {
  const inicio = xml.indexOf('<sheetData>')
  const fim = xml.indexOf('</sheetData>')
  if (inicio < 0 || fim < 0) throw new Error('Aba do modelo sem <sheetData>.')
  const linhasXml = new Map<number, string>()
  for (const m of xml.slice(inicio + 11, fim).matchAll(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) {
    linhasXml.set(Number(atributo(m[0], 'r')), m[0])
  }
  const ultimaDoModelo = Math.max(...linhasXml.keys())
  const ultima = PRIMEIRA_LINHA + linhas.length - 1

  for (let n = ultimaDoModelo + 1; n <= ultima; n++) {
    linhasXml.set(n, copiarLinha(linhasXml.get(ultimaDoModelo)!, ultimaDoModelo, n))
  }
  linhas.forEach((valores, i) => {
    const n = PRIMEIRA_LINHA + i
    let row = linhasXml.get(n) ?? `<row r="${n}"></row>`
    for (const [col, v] of Object.entries(valores)) {
      if (v !== null && v !== '') {
        row = gravarCelula(row, col, n, v)
      }
    }
    linhasXml.set(n, row)
  })

  const sheetData = [...linhasXml.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, r]) => r)
    .join('')
  let saida = xml.slice(0, inicio + 11) + sheetData + xml.slice(fim)
  if (ultima > ultimaDoModelo) {
    const de = String(ultimaDoModelo)
    saida = saida
      .replace(/(<dimension ref="[A-Z]+\d+:[A-Z]+)(\d+)"/, (t, a, b) => (b === de ? `${a}${ultima}"` : t))
      .replace(
        /sqref="([^"]*)"/g,
        (_t, faixas: string) => `sqref="${faixas.replace(new RegExp(`(:\\$?[A-Z]+\\$?)${de}\\b`, 'g'), `$1${ultima}`)}"`,
      )
  }
  return saida
}

/** Linha nova igual à última do modelo (estilo e fórmulas), com as referências da própria linha renumeradas. */
function copiarLinha(row: string, de: number, para: number): string {
  return row
    .replace(new RegExp(`(<row\\b[^>]*\\br=")${de}"`), `$1${para}"`)
    .replace(new RegExp(`(?<![$A-Z])([A-Z]{1,3})${de}(?!\\d)`, 'g'), `$1${para}`)
}

function gravarCelula(row: string, col: string, n: number, v: string | number): string {
  const ref = `${col}${n}`
  const atual = new RegExp(`<c r="${ref}"(?:\\s[^>]*?)?(?:\\/>|>[\\s\\S]*?<\\/c>)`).exec(row)
  const estilo = atual ? atributo(atual[0], 's') : null
  const s = estilo ? ` s="${estilo}"` : ''
  const nova =
    typeof v === 'number'
      ? `<c r="${ref}"${s}><v>${v}</v></c>`
      : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(v)}</t></is></c>`
  if (atual) {
    return row.slice(0, atual.index) + nova + row.slice(atual.index + atual[0].length)
  }
  // Célula que não existe no modelo: entra na ordem das colunas
  const alvo = indiceColuna(col)
  for (const m of row.matchAll(/<c r="([A-Z]+)\d+"/g)) {
    if (indiceColuna(m[1]) > alvo) {
      return row.slice(0, m.index) + nova + row.slice(m.index)
    }
  }
  return row.endsWith('/>') ? row.slice(0, -2) + '>' + nova + '</row>' : row.replace(/<\/row>$/, nova + '</row>')
}

function indiceColuna(col: string): number {
  return [...col].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
}

function atributo(tag: string, nome: string): string | null {
  const m = new RegExp(`\\s${nome.replace(':', '\\:')}="([^"]*)"`).exec(tag)
  return m ? m[1] : null
}

function escapar(s: string): string {
  return (
    s
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  )
}

function desescapar(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}
