/**
 * Agrupa a tributação em regras, decide a regra de cada NCM, monta as exceções por
 * produto e as regras por CFOP, com validações. Portado do app de referência.
 */

import { CAMPO, CAMPOS_REGRA, type CampoId } from './campos'
import type { Mapeamento, Origem } from './mapeamento'
import type { ListasOficiais } from './oficiais'
import { arredondar, codigo, digitos, numero, texto } from './texto'

export interface ValoresRegra {
  cst: string
  cclasstrib: string
  cbsAliq: number
  cbsRed: number
  cbsDif: number
  ibsUfAliq: number
  ibsMunAliq: number
  ibsUfRed: number
  ibsMunRed: number
  ibsDif: number
  isCst: string
  isClassTrib: string
  isAliq: number
}

export interface Regra extends ValoresRegra {
  id: string
  descricao: string
  produtos: number
  ncms: number
}

export interface NcmItem {
  ncm: string
  regra: string
  descricao: string
  produtos: number
  /** Produtos do NCM com outra tributação (foram para as exceções). */
  divergentes: number
}

export interface Excecao {
  id: string
  descricao: string
  regra: string
  produtos: string[]
  ncms: string[]
}

/** Regra por CFOP (aba ICMS_CFOP do modelo). */
export interface CfopItem {
  cfop: string
  regra: string
  descricao: string
  linha: number
}

export interface Problema {
  linha: number
  mensagem: string
}

export interface Resultado {
  regras: Regra[]
  ncms: NcmItem[]
  excecoes: Excecao[]
  cfops: CfopItem[]
  erros: Problema[]
  avisos: Problema[]
  linhasLidas: number
  linhasUsadas: number
}

export interface Entrada {
  /** Linhas da aba, como vieram da planilha. */
  linhas: unknown[][]
  /** Número da linha da planilha que corresponde a linhas[0]. */
  primeiraLinha: number
  /** Índice em `linhas` do cabeçalho; os dados começam na seguinte. */
  linhaCabecalho: number
  mapeamento: Mapeamento
  oficiais?: ListasOficiais
}

/** Tamanho de c_produtos (a_trib_excecao): 4000 caracteres, código com 5 dígitos + vírgula. */
const PRODUTOS_POR_EXCECAO = 600
/** a_trib_excecao.c_descr */
const TAMANHO_DESCRICAO = 60

interface LinhaLida {
  linha: number
  produto: string
  descricaoProduto: string
  ncm: string
  /** Linha sem NCM que define a tributação de CFOPs; vazio nas linhas de produto. */
  cfops: string[]
  descricaoRegra: string
  valores: ValoresRegra
  chave: string
}

export function normalizar(entrada: Entrada): Resultado {
  const erros: Problema[] = []
  const avisos: Problema[] = []
  const todas: LinhaLida[] = []
  const dados = entrada.linhas.slice(entrada.linhaCabecalho + 1)
  const primeira = entrada.primeiraLinha + entrada.linhaCabecalho + 1
  let linhasLidas = 0
  let linhasUsadas = 0

  dados.forEach((linha, i) => {
    const n = primeira + i
    const partes = separarNcms(linha ?? [], entrada.mapeamento).map((l) => lerLinha(l, n, entrada.mapeamento, erros, avisos))
    if (partes.every((l) => l === undefined)) return
    linhasLidas++
    const boas = partes.filter((l): l is LinhaLida => !!l)
    if (boas.length > 0) {
      linhasUsadas++
      todas.push(...boas)
    }
  })
  const lidas = todas.filter((l) => l.cfops.length === 0)

  // Regras: uma por combinação de tributação, numeradas pela quantidade de produtos
  const grupos = new Map<string, { valores: ValoresRegra; linhas: LinhaLida[]; produtos: number; primeira: number }>()
  todas.forEach((l, i) => {
    const g = grupos.get(l.chave) ?? { valores: l.valores, linhas: [], produtos: 0, primeira: i }
    g.linhas.push(l)
    g.produtos += l.cfops.length === 0 ? 1 : 0
    grupos.set(l.chave, g)
  })
  const ordenados = [...grupos.entries()].sort((a, b) => b[1].produtos - a[1].produtos || a[1].primeira - b[1].primeira)
  const idDaChave = new Map<string, string>()
  const regras: Regra[] = ordenados.map(([ch, g], i) => {
    const id = 'R' + String(i + 1).padStart(3, '0')
    idDaChave.set(ch, id)
    const oficial = entrada.oficiais?.get(g.valores.cclasstrib)
    const descricao =
      g.linhas.map((l) => l.descricaoRegra).find((d) => d !== '') ||
      oficial?.descricao ||
      `CST ${g.valores.cst} · cClassTrib ${g.valores.cclasstrib}`
    return { id, descricao, ...g.valores, produtos: g.produtos, ncms: 0 }
  })
  conferirOficiais(
    regras,
    ordenados.map(([, g]) => g.linhas[0].linha),
    entrada.oficiais,
    avisos,
  )

  // NCM: a regra da maioria dos produtos; os demais viram exceção por produto
  const porNcm = new Map<string, Map<string, LinhaLida[]>>()
  for (const l of lidas) {
    const doNcm = porNcm.get(l.ncm) ?? new Map<string, LinhaLida[]>()
    doNcm.set(l.chave, [...(doNcm.get(l.chave) ?? []), l])
    porNcm.set(l.ncm, doNcm)
  }
  const ncms: NcmItem[] = []
  const divergentesPorRegra = new Map<string, LinhaLida[]>()
  for (const [ncm, doNcm] of porNcm) {
    const [chaveMaioria, maioria] = [...doNcm.entries()].sort((a, b) => b[1].length - a[1].length)[0]
    let divergentes = 0
    for (const [ch, linhas] of doNcm) {
      if (ch === chaveMaioria) continue
      divergentes += linhas.length
      divergentesPorRegra.set(ch, [...(divergentesPorRegra.get(ch) ?? []), ...linhas])
    }
    const regra = idDaChave.get(chaveMaioria)!
    regras.find((r) => r.id === regra)!.ncms++
    const total = maioria.length + divergentes
    ncms.push({ ncm, regra, descricao: resumoProdutos(maioria), produtos: total, divergentes })
  }
  ncms.sort((a, b) => a.ncm.localeCompare(b.ncm))

  const excecoes = montarExcecoes(divergentesPorRegra, idDaChave, erros, avisos)
  const cfops = montarCfops(todas, idDaChave, avisos)

  return {
    regras,
    ncms,
    excecoes,
    cfops,
    erros: erros.sort((a, b) => a.linha - b.linha),
    avisos: avisos.sort((a, b) => a.linha - b.linha),
    linhasLidas,
    linhasUsadas,
  }
}

/** undefined = linha vazia (ignorada); null = linha com erro. */
function lerLinha(linha: unknown[], n: number, m: Mapeamento, erros: Problema[], avisos: Problema[]): LinhaLida | null | undefined {
  const bruto = (id: CampoId) => valor(linha, m[id])
  const vaziaNasColunas = (['ncm', 'cst', 'cclasstrib', 'produto'] as CampoId[]).every(
    (id) => m[id].tipo !== 'coluna' || texto(bruto(id)) === '',
  )
  if (vaziaNasColunas) return undefined

  const problemas: string[] = []
  let ncm = digitos(bruto('ncm'))
  const cfops = ncm === '' ? cfopsDaLinha(linha) : []
  if (cfops.length > 0 && digitos(bruto('cst')) === '' && digitos(bruto('cclasstrib')) === '') {
    avisos.push({ linha: n, mensagem: `CFOP ${cfops.join(', ')} sem CST e cClassTrib na planilha: nenhuma regra gerada` })
    return null
  }
  // "1302.19.9" é NCM incompleto, não um zero à esquerda perdido
  if (ncm.length === 7 && !/^\d{4}\./.test(texto(bruto('ncm')))) {
    ncm = '0' + ncm
  }
  if (cfops.length === 0 && ncm.length !== 8) {
    problemas.push(ncm === '' ? 'NCM vazio' : `NCM '${texto(bruto('ncm'))}' deve ter 8 dígitos`)
  }
  const cst = codigo(bruto('cst'), 3)
  const cclasstrib = codigo(bruto('cclasstrib'), 6)
  if (cst.length !== 3 || cclasstrib.length !== 6) {
    problemas.push(`CST '${texto(bruto('cst'))}' ou cClassTrib '${texto(bruto('cclasstrib'))}' inválido`)
  } else if (!cclasstrib.startsWith(cst)) {
    problemas.push(`o cClassTrib ${cclasstrib} não pertence ao CST ${cst}`)
  }
  const isCst = codigo(bruto('isCst'), 3)
  const isClassTrib = codigo(bruto('isClassTrib'), 6)
  if ((isCst === '') !== (isClassTrib === '')) {
    problemas.push('informe o CST e o cClassTrib do Imposto Seletivo, ou nenhum dos dois')
  }

  const pct = (id: CampoId): number => {
    const origem = m[id]
    const num = numero(valor(linha, origem))
    if (num === null) {
      // Imunidade / não incidência não tem alíquota
      if (CAMPO[id].obrigatorio && cst !== '410') {
        problemas.push(`'${CAMPO[id].rotulo}' vazio`)
      }
      return 0
    }
    const cru = valor(linha, origem)
    const comPorcento = typeof cru === 'string' && cru.includes('%')
    const v = origem.tipo === 'coluna' && origem.fracao && !comPorcento ? num * 100 : num
    if (Number.isNaN(v) || v < 0 || v > 100) {
      problemas.push(`'${CAMPO[id].rotulo}' deve ser um número de 0 a 100 (veio '${texto(valor(linha, origem))}')`)
      return 0
    }
    return arredondar(v)
  }

  const valores: ValoresRegra = {
    cst,
    cclasstrib,
    cbsAliq: pct('cbsAliq'),
    cbsRed: pct('cbsRed'),
    cbsDif: pct('cbsDif'),
    ibsUfAliq: pct('ibsUfAliq'),
    ibsMunAliq: pct('ibsMunAliq'),
    ibsUfRed: pct('ibsUfRed'),
    ibsMunRed: pct('ibsMunRed'),
    ibsDif: pct('ibsDif'),
    isCst,
    isClassTrib,
    isAliq: pct('isAliq'),
  }

  if (problemas.length > 0) {
    erros.push({ linha: n, mensagem: problemas.join('; ') })
    return null
  }
  return {
    linha: n,
    produto: texto(bruto('produto')),
    descricaoProduto: texto(bruto('descricaoProduto')),
    ncm,
    cfops,
    descricaoRegra: texto(bruto('descricaoRegra')),
    valores,
    chave: CAMPOS_REGRA.map((c) => String(valores[c as keyof ValoresRegra])).join('|'),
  }
}

/** Célula com vários NCMs ("3002.90.00 3821.00.00") vira uma linha para cada um. */
function separarNcms(linha: unknown[], m: Mapeamento): unknown[][] {
  const origem = m.ncm
  if (origem.tipo !== 'coluna') return [linha]
  const partes = texto(linha[origem.coluna])
    .split(/[\s,;/]+/)
    .filter((p) => p !== '')
  if (partes.length < 2 || !partes.every((p) => /^(\d{4}\.\d{1,2}(\.\d{1,2})?|\d{8})$/.test(p))) {
    return [linha]
  }
  return partes.map((p) => Object.assign([...linha], { [origem.coluna]: p }))
}

/** CFOPs citados no texto da linha: "(CFOP: 5910, 6910)" ou "(5910, 6910)". */
function cfopsDaLinha(linha: unknown[]): string[] {
  const achados = new Set<string>()
  for (const celula of linha) {
    if (typeof celula !== 'string') continue
    for (const m of celula.matchAll(/(?:\(\s*|\bCFOPs?\b[\s:.]*)((?:[123567][.]?\d{3}\b(?:\s*(?:[,;/]|\be\b)\s*)?)+)/gi)) {
      for (const c of m[1].replace(/\./g, '').match(/\d{4}/g) ?? []) {
        achados.add(c)
      }
    }
  }
  return [...achados]
}

/** Vendas comuns: a regra do CFOP substitui a do NCM, então nestes apagaria a tributação de todos os produtos. */
const CFOP_VENDA = /^[56](10[1-6]|40[1-5])$/

function montarCfops(linhas: LinhaLida[], idDaChave: Map<string, string>, avisos: Problema[]): CfopItem[] {
  const porCfop = new Map<string, CfopItem[]>()
  for (const l of linhas) {
    const regra = idDaChave.get(l.chave)!
    const venda = l.cfops.filter((c) => CFOP_VENDA.test(c))
    if (venda.length > 0) {
      avisos.push({
        linha: l.linha,
        mensagem: `CFOP ${venda.join(', ')} (venda) não vai para ICMS_CFOP: a regra ${regra} substituiria a de todos os NCMs. Use-a nos NCMs que faltam`,
      })
    }
    for (const cfop of l.cfops.filter((c) => !CFOP_VENDA.test(c))) {
      const itens = porCfop.get(cfop) ?? []
      if (!itens.some((i) => i.regra === regra)) {
        itens.push({ cfop, regra, descricao: l.descricaoProduto, linha: l.linha })
      }
      porCfop.set(cfop, itens)
    }
  }
  const cfops: CfopItem[] = []
  for (const [cfop, itens] of porCfop) {
    // O CFOP só aceita uma regra: vale a primeira da planilha
    cfops.push(itens[0])
    if (itens.length > 1) {
      avisos.push({
        linha: itens[1].linha,
        mensagem: `CFOP ${cfop} aparece com regras diferentes (${itens.map((i) => `${i.regra} na linha ${i.linha}`).join(', ')}): ficou ${itens[0].regra}, a primeira da planilha`,
      })
    }
  }
  return cfops.sort((a, b) => a.cfop.localeCompare(b.cfop))
}

function valor(linha: unknown[], origem: Origem): unknown {
  if (origem.tipo === 'coluna') return linha[origem.coluna] ?? null
  return origem.tipo === 'fixo' ? origem.valor : null
}

function resumoProdutos(linhas: LinhaLida[]): string {
  const nomes = [...new Set(linhas.map((l) => l.descricaoProduto).filter((d) => d !== ''))]
  if (nomes.length === 0) return `${linhas.length} produto(s)`
  let s = nomes.slice(0, 3).join('; ')
  if (s.length > 150) s = s.slice(0, 147) + '...'
  return nomes.length > 3 ? `${s} (+${nomes.length - 3})` : s
}

function conferirOficiais(regras: Regra[], linhas: number[], oficiais: ListasOficiais | undefined, avisos: Problema[]): void {
  if (!oficiais || oficiais.size === 0) return
  regras.forEach((r, i) => {
    const o = oficiais.get(r.cclasstrib)
    const linha = linhas[i]
    if (!o) {
      avisos.push({ linha, mensagem: `${r.id}: cClassTrib ${r.cclasstrib} não está na tabela oficial do modelo` })
      return
    }
    if (o.cst !== r.cst) {
      avisos.push({ linha, mensagem: `${r.id}: pela tabela oficial o cClassTrib ${r.cclasstrib} é do CST ${o.cst}` })
    }
    if (o.redCbs !== r.cbsRed || o.redIbsUf !== r.ibsUfRed || o.redIbsMun !== r.ibsMunRed) {
      avisos.push({
        linha,
        mensagem:
          `${r.id}: redução diferente da oficial do cClassTrib ${r.cclasstrib} ` +
          `(planilha CBS ${r.cbsRed}%, IBS UF ${r.ibsUfRed}%, IBS Mun ${r.ibsMunRed}%; ` +
          `oficial ${o.redCbs}%, ${o.redIbsUf}%, ${o.redIbsMun}%)`,
      })
    }
  })
}

function montarExcecoes(
  divergentesPorRegra: Map<string, LinhaLida[]>,
  idDaChave: Map<string, string>,
  erros: Problema[],
  avisos: Problema[],
): Excecao[] {
  const excecoes: Excecao[] = []
  for (const [ch, linhas] of divergentesPorRegra) {
    const regra = idDaChave.get(ch)!
    const produtos: string[] = []
    const ncms = new Set<string>()
    for (const l of linhas) {
      if (!/^\d+$/.test(l.produto)) {
        erros.push({
          linha: l.linha,
          mensagem:
            `o NCM ${l.ncm} usa outra regra na maioria dos produtos, então este produto precisa de exceção, ` +
            (l.produto === '' ? 'mas não há código de produto' : `mas o código '${l.produto}' não é numérico`),
        })
        continue
      }
      const cod = l.produto.replace(/^0+(?=\d)/, '')
      if (cod.length > 5) {
        erros.push({ linha: l.linha, mensagem: `produto ${l.produto}: a exceção aceita código de até 5 dígitos` })
        continue
      }
      produtos.push(cod.padStart(5, '0'))
      ncms.add(l.ncm)
    }
    const unicos = [...new Set(produtos)]
    for (let i = 0; i < unicos.length; i += PRODUTOS_POR_EXCECAO) {
      const parte = unicos.slice(i, i + PRODUTOS_POR_EXCECAO)
      const partes = Math.ceil(unicos.length / PRODUTOS_POR_EXCECAO)
      const sufixo = partes > 1 ? ` ${i / PRODUTOS_POR_EXCECAO + 1}/${partes}` : ''
      excecoes.push({
        id: 'E' + String(excecoes.length + 1).padStart(3, '0'),
        descricao: `Produtos ${regra} diferente do NCM${sufixo}`.slice(0, TAMANHO_DESCRICAO),
        regra,
        produtos: parte,
        ncms: [...ncms],
      })
    }
    if (unicos.length > 0) {
      avisos.push({
        linha: linhas[0].linha,
        mensagem: `${unicos.length} produto(s) com a regra ${regra} em NCM cuja maioria usa outra regra: vão como exceção por produto`,
      })
    }
  }
  return excecoes
}
