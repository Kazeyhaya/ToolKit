import { childElements, find, localName, textOf, type XmlElement } from '../xml/parseXml'
import { formatDecimal } from './numbers'

/** Um imposto do item. Cada parte fica vazia quando o XML não a traz. */
export interface TaxLine {
  name: string
  /** CST ou CSOSN. No ICMS, vem depois da origem, como no DANFE. */
  code: string
  base: string
  /** Com a unidade: "18%" ou, quando é valor por unidade, "R$ 1,25". */
  rate: string
  value: string
}

interface TaxTags {
  base?: string
  percent?: string
  perUnit?: string
  value: string
}

/** Valores de um imposto. null quando o grupo não traz nenhum deles. */
function readTax(name: string, group: XmlElement | undefined, tags: TaxTags, code = ''): TaxLine | null {
  const read = (tag: string | undefined) => (tag ? textOf(group, tag) : '')
  const percent = read(tags.percent)
  const perUnit = read(tags.perUnit)
  const line = {
    name,
    code,
    base: formatDecimal(read(tags.base), 2),
    rate: percent ? `${formatDecimal(percent, 0)}%` : perUnit && `R$ ${formatDecimal(perUnit, 2)}`,
    value: formatDecimal(read(tags.value), 2),
  }
  return line.code || line.base || line.rate || line.value ? line : null
}

/** ICMS, IPI, PIS e COFINS têm um único grupo interno, que muda com a situação tributária. */
const variantOf = (tax: XmlElement | undefined) =>
  tax && childElements(tax).find((child) => Boolean(find(child, 'CST') ?? find(child, 'CSOSN')))

export function readItemTaxes(taxes: XmlElement | undefined): TaxLine[] {
  if (!taxes) return []
  const icms = variantOf(find(taxes, 'ICMS'))
  const icmsCode = textOf(icms, 'orig') + (textOf(icms, 'CST') || textOf(icms, 'CSOSN'))
  const ipi = variantOf(find(taxes, 'IPI'))
  const pis = variantOf(find(taxes, 'PIS'))
  const cofins = variantOf(find(taxes, 'COFINS'))
  const reform = find(taxes, 'IBSCBS')
  const reformCode = textOf(reform, 'CST')
  const amounts = find(reform, 'gIBSCBS')

  const lines = [
    readTax('ICMS', icms, { base: 'vBC', percent: 'pICMS', value: 'vICMS' }, icmsCode),
    readTax('ICMS ST', icms, { base: 'vBCST', percent: 'pICMSST', value: 'vICMSST' }),
    readTax('ICMS ST retido', icms, { base: 'vBCSTRet', percent: 'pST', value: 'vICMSSTRet' }),
    readTax('ICMS desonerado', icms, { value: 'vICMSDeson' }),
    readTax('Crédito do Simples', icms, { percent: 'pCredSN', value: 'vCredICMSSN' }),
    readTax('ICMS monofásico', icms, { base: 'qBCMono', perUnit: 'adRemICMS', value: 'vICMSMono' }),
    readTax('ICMS monofásico retido', icms, { base: 'qBCMonoRet', perUnit: 'adRemICMSRet', value: 'vICMSMonoRet' }),
    readTax('FCP', icms, { base: 'vBCFCP', percent: 'pFCP', value: 'vFCP' }),
    readTax('FCP ST', icms, { base: 'vBCFCPST', percent: 'pFCPST', value: 'vFCPST' }),
    readTax('ICMS UF de destino', find(taxes, 'ICMSUFDest'), {
      base: 'vBCUFDest',
      percent: 'pICMSUFDest',
      value: 'vICMSUFDest',
    }),
    readTax('IPI', ipi, { base: 'vBC', percent: 'pIPI', perUnit: 'vUnid', value: 'vIPI' }, textOf(ipi, 'CST')),
    readTax('II', find(taxes, 'II'), { base: 'vBC', value: 'vII' }),
    readTax('ISS', find(taxes, 'ISSQN'), { base: 'vBC', percent: 'vAliq', value: 'vISSQN' }),
    readTax('PIS', pis, { base: 'vBC', percent: 'pPIS', perUnit: 'vAliqProd', value: 'vPIS' }, textOf(pis, 'CST')),
    readTax('PIS ST', find(taxes, 'PISST'), { base: 'vBC', percent: 'pPIS', perUnit: 'vAliqProd', value: 'vPIS' }),
    readTax(
      'COFINS',
      cofins,
      { base: 'vBC', percent: 'pCOFINS', perUnit: 'vAliqProd', value: 'vCOFINS' },
      textOf(cofins, 'CST'),
    ),
    readTax('COFINS ST', find(taxes, 'COFINSST'), {
      base: 'vBC',
      percent: 'pCOFINS',
      perUnit: 'vAliqProd',
      value: 'vCOFINS',
    }),
    readTax(
      'Imposto Seletivo',
      find(taxes, 'IS'),
      { base: 'vBCIS', percent: 'pIS', perUnit: 'adRemIS', value: 'vIS' },
      textOf(taxes, 'IS', 'CSTIS'),
    ),
    ...(amounts
      ? [
          withBase(readTax('IBS da UF', find(amounts, 'gIBSUF'), { percent: 'pIBSUF', value: 'vIBSUF' }, reformCode), amounts),
          withBase(
            readTax('IBS do município', find(amounts, 'gIBSMun'), { percent: 'pIBSMun', value: 'vIBSMun' }, reformCode),
            amounts,
          ),
          withBase(readTax('CBS', find(amounts, 'gCBS'), { percent: 'pCBS', value: 'vCBS' }, reformCode), amounts),
        ]
      : [readTax('IBS e CBS', reform, { value: '' }, reformCode)]),
    readTax('IBS monofásico', find(reform, 'gIBSCBSMono'), { value: 'vTotIBSMonoItem' }),
    readTax('CBS monofásica', find(reform, 'gIBSCBSMono'), { value: 'vTotCBSMonoItem' }),
  ].filter((line) => line !== null)

  // Versões novas do leiaute podem trazer um imposto que esta lista ainda não conhece.
  const unknown = childElements(taxes)
    .map(localName)
    .filter((name) => !KNOWN_GROUPS.has(name))
  return [...lines, ...unknown.map((name) => ({ name, code: 'ver no XML', base: '', rate: '', value: '' }))]
}

const KNOWN_GROUPS = new Set([
  'vTotTrib', 'ICMS', 'ICMSUFDest', 'IPI', 'II', 'ISSQN', 'PIS', 'PISST', 'COFINS', 'COFINSST', 'IS', 'IBSCBS',
])

/** IBS e CBS dividem a mesma base, que fica no grupo de fora. */
const withBase = (line: TaxLine | null, group: XmlElement) =>
  line && { ...line, base: formatDecimal(textOf(group, 'vBC'), 2) }
