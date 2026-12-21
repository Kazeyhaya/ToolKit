import type { Issue } from '../types'

/**
 * Calculadora de impostos de um item da NF-e, para conferir os valores do XML.
 * Cada campo é arredondado a 2 casas antes de entrar no seguinte, como a SEFAZ confere.
 */

export type PisRegime = 'nonCumulative' | 'cumulative' | 'other'

/** Ano da emissão: muda as alíquotas do IBS e da CBS, o PIS, a COFINS e o IPI. */
export type TaxYear = '2026' | '2027'

export interface TaxInput {
  year: TaxYear
  vProd: string
  vFrete: string
  vSeg: string
  vOutro: string
  vDesc: string
  pIPI: string
  /** Em 2027, o IPI só continua para produtos com industrialização incentivada na Zona Franca de Manaus. */
  ipiKept: boolean
  pICMS: string
  pRedBC: string
  pFCP: string
  /** Consumidor final, ou mercadoria para uso e consumo: o IPI entra na base do ICMS. */
  ipiInIcms: boolean
  hasSt: boolean
  pMVAST: string
  /** Operação interestadual: a MVA é ajustada pela alíquota interna do destino. */
  adjustMva: boolean
  pICMSST: string
  pRedBCST: string
  pFCPST: string
  pisRegime: PisRegime
  pPIS: string
  pCOFINS: string
  /** Tema 69 do STF: o ICMS destacado sai da base do PIS e da COFINS. */
  pisWithoutIcms: boolean
  hasIbsCbs: boolean
  pIBSUF: string
  pIBSMun: string
  pCBS: string
}

export const PIS_RATES: Record<Exclude<PisRegime, 'other'>, { pPIS: string; pCOFINS: string }> = {
  nonCumulative: { pPIS: '1,65', pCOFINS: '7,6' },
  cumulative: { pPIS: '0,65', pCOFINS: '3' },
}

/**
 * Alíquotas do IBS e da CBS de cada ano. 2026: arts. 343 e 346 da LC 214/2025.
 * 2027: IBS de 0,05% + 0,05% (art. 344) e CBS de referência menos 0,1 ponto (art. 347): 10,5% − 0,1 = 10,4%.
 */
export const IBS_CBS_RATES: Record<TaxYear, { pIBSUF: string; pIBSMun: string; pCBS: string }> = {
  '2026': { pIBSUF: '0,1', pIBSMun: '0', pCBS: '0,9' },
  '2027': { pIBSUF: '0,05', pIBSMun: '0,05', pCBS: '10,4' },
}

export const DEFAULT_TAX_INPUT: TaxInput = {
  year: '2026',
  vProd: '',
  vFrete: '',
  vSeg: '',
  vOutro: '',
  vDesc: '',
  pIPI: '',
  ipiKept: false,
  pICMS: '18',
  pRedBC: '',
  pFCP: '',
  ipiInIcms: false,
  hasSt: false,
  pMVAST: '',
  adjustMva: false,
  pICMSST: '',
  pRedBCST: '',
  pFCPST: '',
  pisRegime: 'nonCumulative',
  ...PIS_RATES.nonCumulative,
  pisWithoutIcms: true,
  hasIbsCbs: true,
  ...IBS_CBS_RATES['2026'],
}

export const EXAMPLE_TAX_INPUT: TaxInput = {
  ...DEFAULT_TAX_INPUT,
  vProd: '1.000,00',
  vFrete: '50,00',
  vSeg: '10,00',
  vOutro: '5,00',
  vDesc: '15,00',
  pIPI: '10',
}

export interface TaxLine {
  /** Campo do XML, como vBC. */
  field: string
  label: string
  value: number
  /** Conta feita, com os números. */
  formula: string
  /** Percentual: mostrado com até 4 casas. */
  isRate?: boolean
}

export interface TaxGroup {
  title: string
  /** Grupo do XML, como ICMS00. */
  tag: string
  lines: TaxLine[]
}

/** Os valores de cada imposto, para comparar um ano com o outro. */
export interface TaxTotals {
  ipi: number
  icms: number
  st: number
  pisCofins: number
  ibs: number
  cbs: number
  /** Total da nota (vNF), sem IBS e CBS. */
  vNF: number
  /** O item com IBS e CBS (vItem): só soma a partir de 2027. */
  vItem: number
}

export interface TaxResult {
  groups: TaxGroup[]
  issues: Issue[]
  totals: TaxTotals
  /** Nada foi preenchido ainda. */
  isEmpty: boolean
}

const NO_TOTALS: TaxTotals = { ipi: 0, icms: 0, st: 0, pisCofins: 0, ibs: 0, cbs: 0, vNF: 0, vItem: 0 }

/** 2 casas, meio para cima. A precisão de 12 dígitos tira o erro do ponto flutuante (408,345 não vira 408,34). */
export const round2 = (value: number) => Math.round(Number((value * 100).toPrecision(12))) / 100
const round4 = (value: number) => Math.round(Number((value * 10000).toPrecision(12))) / 10000

/** Aceita 1.234,56, 1234,56 e 1234.56. Vazio é zero; o resto é inválido. */
export function readNumber(text: string): number | null {
  const clean = text
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/%$/, '')
    .trim()
  if (!clean) return 0
  const normalized = clean.includes(',') ? clean.replaceAll('.', '').replace(',', '.') : clean
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null
  return Number(normalized)
}

export const formatMoney = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatRate = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 4 })

const LABELS: Partial<Record<keyof TaxInput, string>> = {
  vProd: 'Valor dos produtos',
  vFrete: 'Frete',
  vSeg: 'Seguro',
  vOutro: 'Outras despesas',
  vDesc: 'Desconto',
  pIPI: 'Alíquota do IPI',
  pICMS: 'Alíquota do ICMS',
  pRedBC: 'Redução da base',
  pFCP: 'FCP',
  pMVAST: 'MVA',
  pICMSST: 'Alíquota interna do destino',
  pRedBCST: 'Redução da base da ST',
  pFCPST: 'FCP da ST',
  pPIS: 'Alíquota do PIS',
  pCOFINS: 'Alíquota da COFINS',
  pIBSUF: 'IBS estadual',
  pIBSMun: 'IBS municipal',
  pCBS: 'CBS',
}

export function calculateTaxes(input: TaxInput): TaxResult {
  const issues: Issue[] = []
  const read = (key: keyof TaxInput) => {
    const value = readNumber(String(input[key]))
    if (value === null) {
      issues.push({ level: 'error', message: `${LABELS[key]}: "${String(input[key])}" não é um número. Use 1.234,56.` })
      return 0
    }
    if (value < 0) issues.push({ level: 'error', message: `${LABELS[key]} não pode ser negativo.` })
    if (key.startsWith('p') && key !== 'pMVAST' && value > 100) {
      issues.push({ level: 'error', message: `${LABELS[key]} passa de 100%.` })
    }
    return value
  }

  const vProd = read('vProd')
  const isEmpty = !input.vProd.trim()
  if (isEmpty) return { groups: [], issues: [], totals: NO_TOTALS, isEmpty }
  const is2027 = input.year === '2027'
  const [vFrete, vSeg, vOutro, vDesc] = [read('vFrete'), read('vSeg'), read('vOutro'), read('vDesc')]
  const money = formatMoney
  const rate = formatRate

  // Valor da operação: a base comum de quase todos os impostos.
  const base = round2(vProd + vFrete + vSeg + vOutro - vDesc)
  const extras = [
    [vFrete, 'frete'],
    [vSeg, 'seguro'],
    [vOutro, 'outras'],
  ].filter(([value]) => value) as [number, string][]
  const baseFormula = [money(vProd), ...extras.map(([value]) => `+ ${money(value)}`), ...(vDesc ? [`− ${money(vDesc)}`] : [])].join(
    ' ',
  )
  if (base < 0) issues.push({ level: 'error', message: 'O desconto é maior que o valor do item.' })
  const groups: TaxGroup[] = []

  // IPI (Lei 4.502/1964, art. 14; desconto incondicional fora da base, Tema 84 do STF).
  const typedIpi = read('pIPI')
  // EC 132/2023 (ADCT, art. 126, III): a partir de 2027, o IPI fica zerado, menos o da Zona Franca de Manaus.
  const pIPI = is2027 && !input.ipiKept ? 0 : typedIpi
  if (is2027 && typedIpi && !input.ipiKept) {
    issues.push({
      level: 'info',
      message: 'Em 2027, o IPI fica zerado, menos para produtos com industrialização incentivada na Zona Franca de Manaus.',
    })
  }
  const vIPI = round2((base * pIPI) / 100)
  if (pIPI) {
    groups.push({
      title: 'IPI',
      tag: 'IPITrib',
      lines: [
        { field: 'vBC', label: 'Base', value: base, formula: baseFormula },
        { field: 'pIPI', label: 'Alíquota', value: pIPI, formula: '', isRate: true },
        { field: 'vIPI', label: 'Valor', value: vIPI, formula: `${money(base)} × ${rate(pIPI)}%` },
      ],
    })
  }

  // ICMS próprio, com redução de base e FCP.
  const [pICMS, pRedBC, pFCP] = [read('pICMS'), read('pRedBC'), read('pFCP')]
  const icmsGross = round2(base + (input.ipiInIcms ? vIPI : 0))
  const vBC = round2(icmsGross * (1 - pRedBC / 100))
  const vICMS = round2((vBC * pICMS) / 100)
  const vFCP = round2((vBC * pFCP) / 100)
  const grossFormula = input.ipiInIcms && vIPI ? `${money(base)} + IPI ${money(vIPI)}` : baseFormula
  groups.push({
    title: 'ICMS',
    tag: pRedBC ? 'ICMS20' : 'ICMS00',
    lines: [
      {
        field: 'vBC',
        label: 'Base',
        value: vBC,
        formula: pRedBC ? `(${grossFormula}) × (1 − ${rate(pRedBC)}%)` : grossFormula,
      },
      ...(pRedBC ? [{ field: 'pRedBC', label: 'Redução da base', value: pRedBC, formula: '', isRate: true }] : []),
      { field: 'pICMS', label: 'Alíquota', value: pICMS, formula: '', isRate: true },
      { field: 'vICMS', label: 'Valor', value: vICMS, formula: `${money(vBC)} × ${rate(pICMS)}%` },
      ...(pFCP
        ? [
            { field: 'pFCP', label: 'FCP', value: pFCP, formula: '', isRate: true },
            { field: 'vFCP', label: 'Valor do FCP', value: vFCP, formula: `${money(vBC)} × ${rate(pFCP)}%` },
          ]
        : []),
    ],
  })

  // ICMS-ST com MVA (LC 87/1996, art. 8º; Convênio ICMS 142/2018).
  let vICMSST = 0
  let vFCPST = 0
  if (input.hasSt) {
    const [mvaOriginal, pICMSST, pRedBCST, pFCPST] = [read('pMVAST'), read('pICMSST'), read('pRedBCST'), read('pFCPST')]
    if (!pICMSST) issues.push({ level: 'warning', message: 'Preencha a alíquota interna do destino para calcular a ST.' })
    const canAdjust = input.adjustMva && pICMSST > pICMS
    const pMVAST = canAdjust ? round4((((1 + mvaOriginal / 100) * (1 - pICMS / 100)) / (1 - pICMSST / 100)) * 100 - 100) : mvaOriginal
    if (input.adjustMva && !canAdjust && pICMSST) {
      issues.push({
        level: 'info',
        message: 'A alíquota interna do destino não é maior que a do ICMS da nota: a MVA original vale sem ajuste.',
      })
    }
    const stGross = round2(base + vIPI)
    const vBCST = round2(stGross * (1 + pMVAST / 100) * (1 - pRedBCST / 100))
    vICMSST = Math.max(0, round2((vBCST * pICMSST) / 100 - vICMS))
    vFCPST = Math.max(0, round2((vBCST * pFCPST) / 100 - vFCP))
    const stBaseFormula = `(${money(base)}${vIPI ? ` + IPI ${money(vIPI)}` : ''}) × (1 + ${rate(pMVAST)}%)${pRedBCST ? ` × (1 − ${rate(pRedBCST)}%)` : ''}`
    groups.push({
      title: 'ICMS-ST',
      tag: pRedBC ? 'ICMS70' : 'ICMS10',
      lines: [
        {
          field: 'pMVAST',
          label: canAdjust ? 'MVA ajustada' : 'MVA',
          value: pMVAST,
          formula: canAdjust ? `(1 + ${rate(mvaOriginal)}%) × (1 − ${rate(pICMS)}%) ÷ (1 − ${rate(pICMSST)}%) − 1` : '',
          isRate: true,
        },
        ...(pRedBCST ? [{ field: 'pRedBCST', label: 'Redução da base', value: pRedBCST, formula: '', isRate: true }] : []),
        { field: 'vBCST', label: 'Base', value: vBCST, formula: stBaseFormula },
        { field: 'pICMSST', label: 'Alíquota', value: pICMSST, formula: '', isRate: true },
        { field: 'vICMSST', label: 'Valor', value: vICMSST, formula: `${money(vBCST)} × ${rate(pICMSST)}% − ICMS ${money(vICMS)}` },
        ...(pFCPST
          ? [
              { field: 'vBCFCPST', label: 'Base do FCP', value: vBCST, formula: 'A base da ST' },
              { field: 'pFCPST', label: 'FCP', value: pFCPST, formula: '', isRate: true },
              {
                field: 'vFCPST',
                label: 'Valor do FCP',
                value: vFCPST,
                formula: `${money(vBCST)} × ${rate(pFCPST)}%${vFCP ? ` − FCP ${money(vFCP)}` : ''}`,
              },
            ]
          : []),
      ],
    })
    if (canAdjust) {
      issues.push({
        level: 'info',
        message:
          'A MVA ajustada segue a fórmula da legislação de cada estado. Remetente do Simples Nacional usa a MVA original (Convênio ICMS 142/2018, cláusula 11ª, § 1º).',
      })
    }
    if (pFCPST && vFCP) {
      issues.push({
        level: 'info',
        message: 'O FCP da ST desconta o FCP próprio. Alguns estados, como o RJ, têm regra diferente.',
      })
    }
  }

  // PIS e COFINS: o IPI não entra; o ICMS destacado sai (Tema 69 do STF).
  // Em 2027, PIS e COFINS deixam de existir (EC 132/2023, ADCT, art. 126, II).
  const [pPIS, pCOFINS] = is2027 ? [0, 0] : [read('pPIS'), read('pCOFINS')]
  if (is2027) issues.push({ level: 'info', message: 'Em 2027, o PIS e a COFINS deixam de existir: a CBS fica no lugar deles.' })
  const pisBase = round2(base - (input.pisWithoutIcms ? vICMS : 0))
  const vPIS = round2((pisBase * pPIS) / 100)
  const vCOFINS = round2((pisBase * pCOFINS) / 100)
  if (pPIS || pCOFINS) {
    const formula = input.pisWithoutIcms && vICMS ? `${money(base)} − ICMS ${money(vICMS)}` : baseFormula
    groups.push({
      title: 'PIS e COFINS',
      tag: 'PISAliq e COFINSAliq',
      lines: [
        { field: 'vBC', label: 'Base', value: pisBase, formula },
        { field: 'pPIS', label: 'Alíquota do PIS', value: pPIS, formula: '', isRate: true },
        { field: 'vPIS', label: 'PIS', value: vPIS, formula: `${money(pisBase)} × ${rate(pPIS)}%` },
        { field: 'pCOFINS', label: 'Alíquota da COFINS', value: pCOFINS, formula: '', isRate: true },
        { field: 'vCOFINS', label: 'COFINS', value: vCOFINS, formula: `${money(pisBase)} × ${rate(pCOFINS)}%` },
      ],
    })
  }

  // IBS e CBS: por fora, sem IPI, sem ICMS, PIS e COFINS (LC 214/2025, art. 12, § 2º).
  let vIBS = 0
  let vCBS = 0
  if (input.hasIbsCbs) {
    const [pIBSUF, pIBSMun, pCBS] = [read('pIBSUF'), read('pIBSMun'), read('pCBS')]
    const ibsBase = round2(base - vPIS - vCOFINS - vICMS - vFCP)
    const vIBSUF = round2((ibsBase * pIBSUF) / 100)
    const vIBSMun = round2((ibsBase * pIBSMun) / 100)
    vIBS = round2(vIBSUF + vIBSMun)
    vCBS = round2((ibsBase * pCBS) / 100)
    const minus = [
      [vICMS, 'ICMS'],
      [vFCP, 'FCP'],
      [vPIS, 'PIS'],
      [vCOFINS, 'COFINS'],
    ].filter(([value]) => value) as [number, string][]
    groups.push({
      title: 'IBS e CBS',
      tag: 'IBSCBS',
      lines: [
        {
          field: 'vBC',
          label: 'Base',
          value: ibsBase,
          formula: [money(base), ...minus.map(([value, name]) => `− ${name} ${money(value)}`)].join(' '),
        },
        { field: 'pIBSUF', label: 'IBS estadual', value: pIBSUF, formula: '', isRate: true },
        { field: 'vIBSUF', label: 'Valor do IBS estadual', value: vIBSUF, formula: `${money(ibsBase)} × ${rate(pIBSUF)}%` },
        { field: 'pIBSMun', label: 'IBS municipal', value: pIBSMun, formula: '', isRate: true },
        { field: 'vIBSMun', label: 'Valor do IBS municipal', value: vIBSMun, formula: `${money(ibsBase)} × ${rate(pIBSMun)}%` },
        { field: 'vIBS', label: 'IBS', value: vIBS, formula: 'Estadual + municipal' },
        { field: 'pCBS', label: 'CBS', value: pCBS, formula: '', isRate: true },
        { field: 'vCBS', label: 'Valor da CBS', value: vCBS, formula: `${money(ibsBase)} × ${rate(pCBS)}%` },
      ],
    })
    issues.push({
      level: 'warning',
      message:
        'A base do IBS e da CBS segue a fórmula que a NT 2025.002 v1.32 publicava. A regra foi retirada pela NT 2026.008: hoje a SEFAZ não confere a base, só os valores a partir dela.',
    })
    if (is2027) {
      issues.push({
        level: 'warning',
        message:
          'A CBS de 2027 é a alíquota de referência menos 0,1 ponto. Os 10,4% partem da referência de 10,5% aprovada no Senado em dezembro de 2026: confira a resolução publicada e corrija a alíquota se mudar.',
      })
    }
  }

  // Total do item, como entra no vNF. O vNF não tem IBS e CBS; a partir de 2027, o vItem soma os dois.
  const total = round2(base + vIPI + vICMSST + vFCPST)
  const vItem = is2027 ? round2(total + vIBS + vCBS) : total
  groups.push({
    title: 'Total do item',
    tag: 'vNF',
    lines: [
      {
        field: 'vNF',
        label: 'Soma no total da nota',
        value: total,
        formula: [
          money(base),
          ...(vIPI ? [`+ IPI ${money(vIPI)}`] : []),
          ...(vICMSST ? [`+ ST ${money(vICMSST)}`] : []),
          ...(vFCPST ? [`+ FCP-ST ${money(vFCPST)}`] : []),
        ].join(' '),
      },
      ...(is2027 && (vIBS || vCBS)
        ? [
            {
              field: 'vItem',
              label: 'Item com IBS e CBS',
              value: vItem,
              formula: `${money(total)} + IBS ${money(vIBS)} + CBS ${money(vCBS)}`,
            },
          ]
        : []),
    ],
  })
  if (is2027 && (vIBS || vCBS)) {
    issues.push({
      level: 'info',
      message:
        'Em 2027, o vItem e o total vNFTot passam a somar o IBS e a CBS (homologação em 29/03/2027, produção em 26/04/2027). O vNF continua sem eles.',
    })
  }

  issues.push({
    level: 'info',
    message: 'A SEFAZ aceita diferença de até R$ 0,01 em cada valor. Confira cada campo com a base que está no XML.',
  })
  const totals: TaxTotals = {
    ipi: vIPI,
    icms: round2(vICMS + vFCP),
    st: round2(vICMSST + vFCPST),
    pisCofins: round2(vPIS + vCOFINS),
    ibs: vIBS,
    cbs: vCBS,
    vNF: total,
    vItem,
  }
  return { groups, issues, totals, isEmpty }
}

export interface YearComparison {
  label: string
  values: Record<TaxYear, number>
}

/**
 * O mesmo item em 2026 e em 2027. O ano escolhido usa as alíquotas da tela;
 * o outro, as alíquotas padrão dele.
 */
export function compareYears(input: TaxInput): YearComparison[] {
  const totalsOf = (year: TaxYear) => calculateTaxes({ ...input, year, ...(input.year === year ? {} : IBS_CBS_RATES[year]) }).totals
  const totals = { '2026': totalsOf('2026'), '2027': totalsOf('2027') }
  const row = (label: string, key: keyof TaxTotals): YearComparison => ({
    label,
    values: { '2026': totals['2026'][key], '2027': totals['2027'][key] },
  })
  return [
    row('IPI', 'ipi'),
    row('ICMS e FCP', 'icms'),
    row('ICMS-ST e FCP-ST', 'st'),
    row('PIS e COFINS', 'pisCofins'),
    row('IBS', 'ibs'),
    row('CBS', 'cbs'),
    row('Total da nota (vNF)', 'vNF'),
    row('Item com IBS e CBS (vItem)', 'vItem'),
  ].filter(({ values }) => values['2026'] || values['2027'])
}
