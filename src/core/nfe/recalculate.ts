import { readNumber, round2 } from '../taxes/calculate'
import type { Issue } from '../types'
import { findInvoices } from '../xml/checkXml'
import { childElements, find, localName, parseXml, textOf, XmlSyntaxError, type XmlElement } from '../xml/parseXml'

/**
 * Recalcular a nota: muda valores de um item e refaz os impostos dele, os totais e o pagamento,
 * para ver o efeito no fim e chegar a um XML que a SEFAZ aceite. Só o texto dos campos muda:
 * o resto do XML fica como veio.
 */

/** O que pode ser mudado em um item. Vazio mantém o valor do XML. */
export interface ItemEdit {
  qCom?: string
  vUnCom?: string
  vDesc?: string
  vFrete?: string
  vSeg?: string
  vOutro?: string
  pICMS?: string
  pIPI?: string
}

export type ItemEdits = Record<string, ItemEdit>

export const EDIT_FIELDS: { key: keyof ItemEdit; label: string }[] = [
  { key: 'qCom', label: 'Quantidade' },
  { key: 'vUnCom', label: 'Valor unitário' },
  { key: 'vDesc', label: 'Desconto' },
  { key: 'vFrete', label: 'Frete' },
  { key: 'vSeg', label: 'Seguro' },
  { key: 'vOutro', label: 'Outras' },
  { key: 'pICMS', label: 'ICMS %' },
  { key: 'pIPI', label: 'IPI %' },
]

export interface ItemSummary {
  number: string
  name: string
  /** O valor de cada campo no XML; ausente quando o item não tem o campo. */
  values: Partial<Record<keyof ItemEdit, string>>
}

export interface FieldChange {
  /** Onde fica, como "Item 1 › ICMS00". */
  place: string
  field: string
  before: string
  after: string
}

export interface Recalculation {
  invoices: string[]
  items: ItemSummary[]
  xml: string
  changes: FieldChange[]
  issues: Issue[]
  /** Total da nota antes e depois. */
  total?: { before: number; after: number }
}

const EMPTY: Recalculation = { invoices: [], items: [], xml: '', changes: [], issues: [] }

/* ---------- Leitura e escrita dos campos ---------- */

interface Edit {
  element: XmlElement
  text: string
  place: string
}

interface Insertion {
  position: number
  text: string
  place: string
  field: string
}

/** Guarda os valores novos sem mexer no texto; o XML novo só é montado no fim. */
class Sheet {
  private readonly edits = new Map<XmlElement, Edit>()
  readonly insertions: Insertion[] = []
  private readonly added = new Map<string, number>()

  private readonly source: string

  constructor(source: string) {
    this.source = source
  }

  /** Valor atual: o novo, se já mudou, ou o do XML. Campo ausente vale zero. */
  get(element: XmlElement | undefined, key?: string): number {
    if (!element) return key ? (this.added.get(key) ?? 0) : 0
    const edit = this.edits.get(element)
    return Number(edit ? edit.text : textOf(element)) || 0
  }

  old(element: XmlElement | undefined): number {
    return element ? Number(textOf(element)) || 0 : 0
  }

  /** Escreve o número com as casas que o campo já tinha (no mínimo as pedidas). */
  set(element: XmlElement | undefined, value: number, place: string, decimals = 2) {
    if (!element) return
    const current = textOf(element)
    const places = Math.max(decimals, current.split('.')[1]?.length ?? 0)
    const text = (Object.is(value, -0) ? 0 : value).toFixed(places)
    if (text === current && !this.edits.has(element)) return
    this.edits.set(element, { element, text, place })
  }

  /** Campo que não existia no item, como um desconto novo: entra antes do próximo campo da ordem do leiaute. */
  insert(parent: XmlElement, field: string, value: number, before: string[], place: string, key: string) {
    const next = childElements(parent).find((child) => before.includes(localName(child)))
    const prefix = parent.name.includes(':') ? parent.name.slice(0, parent.name.indexOf(':') + 1) : ''
    const position = next ? next.start : this.closingStart(parent)
    this.insertions.push({ position, text: `<${prefix}${field}>${value.toFixed(2)}</${prefix}${field}>`, place, field })
    this.added.set(key, value)
  }

  private closingStart(element: XmlElement) {
    return this.source.lastIndexOf('</', element.end - 1)
  }

  changes(): FieldChange[] {
    // Na ordem do XML: o campo novo aparece junto do item dele.
    const edited = [...this.edits.values()]
      .filter(({ element, text }) => text !== textOf(element))
      .map(({ element, text, place }) => ({
        position: element.start,
        change: { place, field: localName(element), before: textOf(element), after: text },
      }))
    const inserted = this.insertions.map(({ position, place, field, text }) => ({
      position,
      change: { place, field, before: '', after: text.replace(/<[^>]+>/g, '') },
    }))
    return [...edited, ...inserted].sort((a, b) => a.position - b.position).map(({ change }) => change)
  }

  write(): string {
    const replacements = [
      ...[...this.edits.values()]
        .filter(({ element, text }) => text !== textOf(element))
        .map(({ element, text }) => {
          const open = this.source.indexOf('>', element.start) + 1
          return { from: open, to: this.closingStart(element), text }
        }),
      ...this.insertions.map(({ position, text }) => ({ from: position, to: position, text })),
    ].sort((a, b) => b.from - a.from)
    let xml = this.source
    for (const { from, to, text } of replacements) xml = xml.slice(0, from) + text + xml.slice(to)
    return xml
  }
}

/** Das contas possíveis, a que explica o valor antigo. Nenhuma explica: muda na mesma proporção. */
function follow(old: number, candidates: { old: number; next: number }[], ratio: number): { value: number; isGuess: boolean } {
  const match = candidates.find((candidate) => Math.abs(round2(candidate.old) - old) <= 0.02)
  if (match) return { value: round2(match.next), isGuess: false }
  return { value: round2(old * ratio), isGuess: true }
}

const ratioOf = (next: number, old: number) => (old ? next / old : 1)

/** O grupo dentro de ICMS, PIS ou COFINS, como ICMS00 ou PISAliq. */
const firstChild = (element: XmlElement | undefined) => (element ? childElements(element)[0] : undefined)

/* ---------- Nota ---------- */

const PROD_ORDER = ['vFrete', 'vSeg', 'vDesc', 'vOutro', 'indTot']

/** Lê o XML, aplica as mudanças e devolve o XML novo, o que mudou e os avisos. */
export function recalculateInvoice(source: string, edits: ItemEdits, invoiceIndex = 0): Recalculation {
  if (!source.trim()) return EMPTY
  let tree
  try {
    tree = parseXml(source)
  } catch (error) {
    if (error instanceof XmlSyntaxError) {
      return { ...EMPTY, issues: [{ level: 'error', message: `O XML está mal escrito: ${error.message}. Confira em Validar XML.` }] }
    }
    throw error
  }
  const invoices = findInvoices(tree.root)
  if (!invoices.length) return { ...EMPTY, issues: [{ level: 'error', message: 'Não é o XML de uma NF-e ou NFC-e.' }] }
  const invoice = invoices[Math.min(invoiceIndex, invoices.length - 1)]
  const { infNFe } = invoice
  const sheet = new Sheet(source)
  const issues: Issue[] = []
  const guesses = new Set<string>()

  const dets = childElements(infNFe).filter((element) => localName(element) === 'det')
  const items: ItemSummary[] = dets.map((det) => summarize(det))
  const emission = Number(textOf(infNFe, 'ide', 'dhEmi').slice(0, 4)) || 2026

  // Diferença de cada total, somada item a item.
  const delta = new Map<string, number>()
  const add = (key: string, before: number, after: number) => delta.set(key, round2((delta.get(key) ?? 0) + after - before))

  for (const det of dets) {
    const number = det.attributes.find(({ name }) => name === 'nItem')?.raw.slice(1, -1) ?? ''
    const edit = edits[number] ?? {}
    const place = `Item ${number}`
    const prod = find(det, 'prod')
    if (!prod) continue
    const read = (key: keyof ItemEdit) => {
      const text = edit[key]?.trim()
      if (!text) return undefined
      const value = readNumber(text)
      if (value === null || value < 0) {
        issues.push({ level: 'error', message: `${place}: "${text}" não é um valor válido.` })
        return undefined
      }
      return value
    }

    // Produto: vProd = quantidade × valor unitário (rejeição 629).
    const [qCom, vUnCom, vProdElement] = [find(prod, 'qCom'), find(prod, 'vUnCom'), find(prod, 'vProd')]
    const [newQ, newPrice] = [read('qCom'), read('vUnCom')]
    if (newQ !== undefined) sheet.set(qCom, newQ, place, 4)
    if (newPrice !== undefined) sheet.set(vUnCom, newPrice, place, 2)
    const oldVProd = sheet.old(vProdElement)
    if (newQ !== undefined || newPrice !== undefined) sheet.set(vProdElement, round2(sheet.get(qCom) * sheet.get(vUnCom)), place)
    const vProd = sheet.get(vProdElement)
    updateTaxedUnit(sheet, prod, place)

    const extras: Record<'vFrete' | 'vSeg' | 'vDesc' | 'vOutro', { old: number; next: number }> = {
      vFrete: { old: 0, next: 0 },
      vSeg: { old: 0, next: 0 },
      vDesc: { old: 0, next: 0 },
      vOutro: { old: 0, next: 0 },
    }
    for (const field of ['vFrete', 'vSeg', 'vDesc', 'vOutro'] as const) {
      const element = find(prod, field)
      const value = read(field)
      extras[field].old = sheet.old(element)
      if (value !== undefined) {
        if (element) sheet.set(element, value, place)
        else if (value) sheet.insert(prod, field, value, PROD_ORDER.slice(PROD_ORDER.indexOf(field) + 1), place, `${number}:${field}`)
      }
      extras[field].next = element ? sheet.get(element) : (value ?? 0)
    }
    if (extras.vDesc.next > vProd + extras.vFrete.next + extras.vSeg.next + extras.vOutro.next) {
      issues.push({ level: 'error', message: `${place}: o desconto passa do valor do item.` })
    }
    const isTotaled = textOf(prod, 'indTot') !== '0'
    if (isTotaled) add('vProd', oldVProd, vProd)
    for (const field of ['vFrete', 'vSeg', 'vDesc', 'vOutro'] as const) add(field, extras[field].old, extras[field].next)

    const oldBase = round2(oldVProd + extras.vFrete.old + extras.vSeg.old + extras.vOutro.old - extras.vDesc.old)
    const base = round2(vProd + extras.vFrete.next + extras.vSeg.next + extras.vOutro.next - extras.vDesc.next)
    const ratio = ratioOf(base, oldBase)
    const imposto = find(det, 'imposto')
    const taxes = recalculateTaxes({
      sheet,
      imposto,
      place,
      oldBase,
      base,
      ratio,
      edit: { pICMS: read('pICMS'), pIPI: read('pIPI') },
      guesses,
    })
    for (const [key, [before, after]] of Object.entries(taxes.totals)) add(key, before, after)
    if (newQ !== undefined && taxes.hasQuantityTax) {
      issues.push({ level: 'warning', message: `${place}: tem imposto por quantidade (qUnid ou qBCProd), que não foi recalculado.` })
    }

    // Valor aproximado dos tributos (Lei 12.741/2012): na mesma proporção.
    const vTotTrib = find(imposto, 'vTotTrib')
    if (vTotTrib) {
      const before = sheet.old(vTotTrib)
      sheet.set(vTotTrib, round2(before * ratio), place)
      add('vTotTrib', before, sheet.get(vTotTrib))
    }

    // Valor do item (vItem): o que o item soma na nota. A partir de 2027, com IBS e CBS.
    const vItem = find(det, 'vItem')
    if (vItem) {
      const ibsCbs =
        emission >= 2027
          ? (taxes.totals.vIBS?.[1] ?? 0) -
            (taxes.totals.vIBS?.[0] ?? 0) +
            ((taxes.totals.vCBS?.[1] ?? 0) - (taxes.totals.vCBS?.[0] ?? 0))
          : 0
      const change = ['vIPI', 'vST', 'vFCPST'].reduce(
        (sum, key) => sum + (taxes.totals[key]?.[1] ?? 0) - (taxes.totals[key]?.[0] ?? 0),
        base - oldBase,
      )
      const before = sheet.old(vItem)
      sheet.set(vItem, round2(before + change + ibsCbs), place)
      add('vItem', before, sheet.get(vItem))
    }
  }

  if (guesses.size) {
    issues.push({
      level: 'warning',
      message: `Nenhuma conta conhecida explica ${[...guesses].join(', ')}: o valor mudou na mesma proporção do item. Confira com a regra do cadastro.`,
    })
  }

  const total = recalculateTotals(sheet, infNFe, delta)
  adjustPayments(sheet, infNFe, total, issues)

  if (find(tree.root, 'protNFe') || localName(tree.root) === 'nfeProc') {
    issues.push({
      level: 'warning',
      message:
        'Esta nota já foi autorizada: os valores dela não podem mudar. Para corrigir, cancele e emita outra; a carta de correção não muda valores.',
    })
  }
  if (find(invoice.nfe, 'Signature')) {
    issues.push({
      level: 'info',
      message: 'Alterar o XML invalida a assinatura. O sistema precisa gerar e assinar a nota de novo com estes valores.',
    })
  }

  const changes = sheet.changes()
  if (changes.length) {
    issues.push({ level: 'info', message: 'Confira o XML novo em Validar XML: as regras de soma e de cálculo rodam lá.' })
  }
  return {
    invoices: invoices.map(({ label }) => label),
    items,
    xml: changes.length ? sheet.write() : '',
    changes,
    issues,
    total,
  }
}

function summarize(det: XmlElement): ItemSummary {
  const prod = find(det, 'prod')
  const imposto = find(det, 'imposto')
  const icms = firstChild(find(imposto, 'ICMS'))
  const values: ItemSummary['values'] = {}
  for (const key of ['qCom', 'vUnCom', 'vDesc', 'vFrete', 'vSeg', 'vOutro'] as const) {
    const element = find(prod, key)
    values[key] = element ? textOf(element) : key === 'qCom' || key === 'vUnCom' ? undefined : ''
  }
  if (find(icms, 'pICMS')) values.pICMS = textOf(icms, 'pICMS')
  if (find(imposto, 'IPI', 'IPITrib', 'pIPI')) values.pIPI = textOf(imposto, 'IPI', 'IPITrib', 'pIPI')
  return { number: det.attributes.find(({ name }) => name === 'nItem')?.raw.slice(1, -1) ?? '', name: textOf(prod, 'xProd'), values }
}

/** Unidade tributável: acompanha a comercial quando são iguais; senão, a quantidade muda na mesma proporção. */
function updateTaxedUnit(sheet: Sheet, prod: XmlElement, place: string) {
  const [qCom, vUnCom, qTrib, vUnTrib, vProd] = ['qCom', 'vUnCom', 'qTrib', 'vUnTrib', 'vProd'].map((name) => find(prod, name))
  if (!qTrib || !vUnTrib) return
  const sameUnit = textOf(prod, 'uCom') === textOf(prod, 'uTrib') && sheet.old(qTrib) === sheet.old(qCom)
  if (sameUnit) {
    sheet.set(qTrib, sheet.get(qCom), place, 4)
    sheet.set(vUnTrib, sheet.get(vUnCom), place, 2)
    return
  }
  const quantity = sheet.old(qTrib) * ratioOf(sheet.get(qCom), sheet.old(qCom))
  sheet.set(qTrib, quantity, place, 4)
  if (quantity) sheet.set(vUnTrib, sheet.get(vProd) / sheet.get(qTrib), place, 2)
}

interface TaxContext {
  sheet: Sheet
  imposto: XmlElement | undefined
  place: string
  oldBase: number
  base: number
  ratio: number
  edit: { pICMS?: number; pIPI?: number }
  guesses: Set<string>
}

/** Refaz IPI, ICMS, ST, FCP, PIS, COFINS, IBS e CBS do item. Devolve o antes e o depois de cada total. */
function recalculateTaxes({ sheet, imposto, place, oldBase, base, ratio, edit, guesses }: TaxContext) {
  const totals: Record<string, [number, number]> = {}
  const track = (key: string, element: XmlElement | undefined, before: number) => {
    if (element) totals[key] = [before + (totals[key]?.[0] ?? 0), sheet.get(element) + (totals[key]?.[1] ?? 0)]
  }
  /** Valor que depende de outros: a conta que explicava o antigo, ou a proporção. */
  const derive = (element: XmlElement | undefined, label: string, candidates: { old: number; next: number }[]) => {
    if (!element) return
    const result = follow(sheet.old(element), candidates, ratio)
    if (result.isGuess && Math.abs(ratio - 1) > 1e-9) guesses.add(`${label} (${place})`)
    sheet.set(element, result.value, `${place} › ${label.split(' ')[0]}`)
  }
  const rate = (element: XmlElement | undefined, value: number | undefined, where: string) => {
    if (element && value !== undefined) sheet.set(element, value, where, 2)
    return sheet.get(element)
  }
  const times = (amount: number, percent: number) => round2((amount * percent) / 100)
  let hasQuantityTax = false

  // IPI
  const ipi = find(imposto, 'IPI', 'IPITrib')
  const ipiPlace = `${place} › IPI`
  const [ipiBC, pIPI, vIPI] = [find(ipi, 'vBC'), find(ipi, 'pIPI'), find(ipi, 'vIPI')]
  const oldIPI = sheet.old(vIPI)
  if (find(ipi, 'qUnid')) hasQuantityTax = true
  derive(ipiBC, 'IPI vBC', [{ old: oldBase, next: base }])
  if (vIPI && pIPI) sheet.set(vIPI, times(sheet.get(ipiBC), rate(pIPI, edit.pIPI, ipiPlace)), ipiPlace)
  track('vIPI', vIPI, oldIPI)
  const newIPI = sheet.get(vIPI)

  // ICMS
  const icms = firstChild(find(imposto, 'ICMS'))
  const icmsName = icms ? localName(icms) : 'ICMS'
  const icmsPlace = `${place} › ${icmsName}`
  const get = (name: string) => find(icms, name)
  const reduction = (name: string) => 1 - sheet.old(get(name)) / 100
  const [vBC, pICMS, vICMS] = [get('vBC'), get('pICMS'), get('vICMS')]
  const old = { vBC: sheet.old(vBC), vICMS: sheet.old(vICMS), vFCP: sheet.old(get('vFCP')) }
  derive(vBC, `${icmsName} vBC`, [
    { old: oldBase * reduction('pRedBC'), next: base * reduction('pRedBC') },
    { old: (oldBase + oldIPI) * reduction('pRedBC'), next: (base + newIPI) * reduction('pRedBC') },
  ])
  if (vICMS && pICMS) sheet.set(vICMS, times(sheet.get(vBC), rate(pICMS, edit.pICMS, icmsPlace)), icmsPlace)
  derive(get('vBCFCP'), `${icmsName} vBCFCP`, [{ old: old.vBC, next: sheet.get(vBC) }])
  const fcpBase = get('vBCFCP') ?? vBC
  if (get('vFCP') && get('pFCP')) sheet.set(get('vFCP'), times(sheet.get(fcpBase), sheet.get(get('pFCP'))), icmsPlace)
  if (get('vICMSDeson') && sheet.old(get('vICMSDeson'))) {
    derive(get('vICMSDeson'), `${icmsName} vICMSDeson`, [])
  }
  if (get('vCredICMSSN') && get('pCredSN')) {
    sheet.set(get('vCredICMSSN'), times(base, sheet.get(get('pCredSN'))), icmsPlace)
  }

  // ICMS-ST
  const [vBCST, pICMSST, vICMSST] = [get('vBCST'), get('pICMSST'), get('vICMSST')]
  const oldST = { vBCST: sheet.old(vBCST), vICMSST: sheet.old(vICMSST), vFCPST: sheet.old(get('vFCPST')) }
  const mva = 1 + sheet.old(get('pMVAST')) / 100
  derive(vBCST, `${icmsName} vBCST`, [
    { old: (oldBase + oldIPI) * mva * reduction('pRedBCST'), next: (base + newIPI) * mva * reduction('pRedBCST') },
    { old: oldBase * mva * reduction('pRedBCST'), next: base * mva * reduction('pRedBCST') },
  ])
  if (vICMSST && pICMSST) {
    // O ICMS próprio que a ST desconta: o do item, ou o calculado fora dele (CST 30), na mesma proporção.
    const deducted = round2(oldST.vBCST * (sheet.old(pICMSST) / 100) - oldST.vICMSST)
    const ownNow = vICMS && Math.abs(deducted - old.vICMS) <= 0.02 ? sheet.get(vICMS) : round2(deducted * ratio)
    sheet.set(vICMSST, Math.max(0, round2((sheet.get(vBCST) * sheet.get(pICMSST)) / 100 - ownNow)), icmsPlace)
  }
  derive(get('vBCFCPST'), `${icmsName} vBCFCPST`, [{ old: oldST.vBCST, next: sheet.get(vBCST) }])
  if (get('vFCPST') && get('pFCPST')) {
    const fcpStBase = sheet.get(get('vBCFCPST') ?? vBCST)
    const oldFcpStBase = sheet.old(get('vBCFCPST') ?? vBCST)
    const deductsOwn = Math.abs(round2((oldFcpStBase * sheet.old(get('pFCPST'))) / 100 - old.vFCP) - oldST.vFCPST) <= 0.02
    const value = (fcpStBase * sheet.get(get('pFCPST'))) / 100 - (deductsOwn ? sheet.get(get('vFCP')) : 0)
    sheet.set(get('vFCPST'), Math.max(0, round2(value)), icmsPlace)
  }
  track('vBC', vBC, old.vBC)
  track('vICMS', vICMS, old.vICMS)
  track('vFCP', get('vFCP'), old.vFCP)
  track('vBCST', vBCST, oldST.vBCST)
  track('vST', vICMSST, oldST.vICMSST)
  track('vFCPST', get('vFCPST'), oldST.vFCPST)
  track('vICMSDeson', get('vICMSDeson'), sheet.old(get('vICMSDeson')))
  const newICMS = sheet.get(vICMS)
  const newFCP = sheet.get(get('vFCP'))

  // PIS e COFINS: com ou sem o ICMS na base, como o item já fazia.
  const contribution = (group: 'PIS' | 'COFINS') => {
    const element = firstChild(find(imposto, group))
    if (!element) return
    const name = localName(element)
    if (find(element, 'qBCProd')) hasQuantityTax = true
    const [bc, percent, value] = [find(element, 'vBC'), find(element, `p${group}`), find(element, `v${group}`)]
    const before = sheet.old(value)
    derive(bc, `${name} vBC`, [
      { old: oldBase, next: base },
      { old: oldBase - old.vICMS, next: base - newICMS },
      { old: oldBase - old.vICMS - old.vFCP, next: base - newICMS - newFCP },
    ])
    if (value && percent && bc) sheet.set(value, times(sheet.get(bc), sheet.get(percent)), `${place} › ${name}`)
    track(`v${group}`, value, before)
  }
  const oldPis = sheet.old(find(firstChild(find(imposto, 'PIS')), 'vPIS'))
  const oldCofins = sheet.old(find(firstChild(find(imposto, 'COFINS')), 'vCOFINS'))
  contribution('PIS')
  contribution('COFINS')
  const newPis = totals.vPIS?.[1] ?? 0
  const newCofins = totals.vCOFINS?.[1] ?? 0

  // IBS e CBS: a base segue a conta que o item usava; cada valor é base × alíquota (ou a efetiva, com redução).
  const ibs = find(imposto, 'IBSCBS', 'gIBSCBS')
  if (ibs) {
    const ibsPlace = `${place} › IBSCBS`
    const bc = find(ibs, 'vBC')
    derive(bc, 'IBSCBS vBC', [
      { old: oldBase - oldPis - oldCofins - old.vICMS - old.vFCP, next: base - newPis - newCofins - newICMS - newFCP },
      { old: oldBase - oldPis - oldCofins - old.vICMS, next: base - newPis - newCofins - newICMS },
      { old: oldBase - old.vICMS, next: base - newICMS },
      { old: oldBase, next: base },
    ])
    const part = (group: string, percentName: string, valueName: string, key: string) => {
      const element = find(ibs, group)
      const value = find(element, valueName)
      if (!value) return
      const before = sheet.old(value)
      const effective = find(element, 'gRed', 'pAliqEfet') ?? find(element, percentName)
      const hasAdjustment = find(element, 'gDif') || find(element, 'gDevTrib')
      if (hasAdjustment) derive(value, `${group} ${valueName}`, [])
      else sheet.set(value, times(sheet.get(bc), sheet.get(effective)), ibsPlace)
      track(key, value, before)
    }
    part('gIBSUF', 'pIBSUF', 'vIBSUF', 'vIBSUF')
    part('gIBSMun', 'pIBSMun', 'vIBSMun', 'vIBSMun')
    part('gCBS', 'pCBS', 'vCBS', 'vCBS')
    const vIBS = find(ibs, 'vIBS')
    if (vIBS) {
      const before = sheet.old(vIBS)
      const credit = sheet.old(find(ibs, 'gIBSCredPres', 'vCredPres'))
      const deducts = textOf(find(imposto, 'IBSCBS'), 'indDeduzCredPres') === '1'
      sheet.set(vIBS, round2((totals.vIBSUF?.[1] ?? 0) + (totals.vIBSMun?.[1] ?? 0) - (deducts ? credit : 0)), ibsPlace)
      track('vIBS', vIBS, before)
    }
    track('vBCIBSCBS', bc, sheet.old(bc))
  }
  return { totals, hasQuantityTax }
}

/** Totais da nota: o antigo mais a diferença dos itens. O vNF muda pelo que cada parte mudou. */
function recalculateTotals(sheet: Sheet, infNFe: XmlElement, delta: Map<string, number>) {
  const totals = find(infNFe, 'total', 'ICMSTot')
  const shift = (element: XmlElement | undefined, key: string) => {
    if (element && delta.get(key)) sheet.set(element, round2(sheet.old(element) + (delta.get(key) ?? 0)), 'Totais da nota')
  }
  for (const tag of [
    'vBC',
    'vICMS',
    'vICMSDeson',
    'vFCP',
    'vBCST',
    'vST',
    'vFCPST',
    'vProd',
    'vFrete',
    'vSeg',
    'vDesc',
    'vIPI',
    'vPIS',
    'vCOFINS',
    'vOutro',
    'vTotTrib',
  ]) {
    shift(find(totals, tag), tag)
  }
  const vNF = find(totals, 'vNF')
  const added = ['vProd', 'vST', 'vFCPST', 'vFrete', 'vSeg', 'vOutro', 'vIPI'].reduce((sum, key) => sum + (delta.get(key) ?? 0), 0)
  const change = round2(added - (delta.get('vDesc') ?? 0))
  const before = sheet.old(vNF)
  if (vNF) sheet.set(vNF, round2(before + change), 'Totais da nota')

  const ibs = find(infNFe, 'total', 'IBSCBSTot')
  if (ibs) {
    shift(find(ibs, 'vBCIBSCBS'), 'vBCIBSCBS')
    shift(find(ibs, 'gIBS', 'gIBSUF', 'vIBSUF'), 'vIBSUF')
    shift(find(ibs, 'gIBS', 'gIBSMun', 'vIBSMun'), 'vIBSMun')
    shift(find(ibs, 'gIBS', 'vIBS'), 'vIBS')
    shift(find(ibs, 'gCBS', 'vCBS'), 'vCBS')
  }
  shift(find(infNFe, 'total', 'vNFTot'), 'vItem')
  return vNF ? { before, after: sheet.get(vNF) } : undefined
}

/** Pagamento e fatura acompanham o total: a diferença vai para o pagamento, ou para o último quando há vários. */
function adjustPayments(sheet: Sheet, infNFe: XmlElement, total: Recalculation['total'], issues: Issue[]) {
  if (!total) return
  const change = round2(total.after - total.before)
  if (!change) return
  const payments = childElements(find(infNFe, 'pag') ?? infNFe).filter(
    (element) => localName(element) === 'detPag' && textOf(element, 'tPag') !== '90',
  )
  const target = [...payments].reverse().find((payment) => sheet.old(find(payment, 'vPag')) + change >= 0)
  if (target) {
    const vPag = find(target, 'vPag')
    sheet.set(vPag, round2(sheet.old(vPag) + change), 'Pagamento')
    if (payments.length > 1) {
      issues.push({
        level: 'warning',
        message: `A diferença de ${money(change)} foi para o último pagamento (tPag ${textOf(target, 'tPag')}). Confira se é ele que muda.`,
      })
    }
  } else if (payments.length) {
    issues.push({ level: 'error', message: 'Nenhum pagamento comporta a diferença: ajuste os valores do grupo pag.' })
  }

  const fat = find(infNFe, 'cobr', 'fat')
  if (fat) {
    for (const tag of ['vOrig', 'vLiq']) {
      const element = find(fat, tag)
      if (element) sheet.set(element, round2(sheet.old(element) + change), 'Fatura')
    }
    const installments = childElements(find(infNFe, 'cobr') ?? fat).filter((element) => localName(element) === 'dup')
    const last = installments.at(-1)
    if (last) {
      sheet.set(find(last, 'vDup'), round2(sheet.old(find(last, 'vDup')) + change), 'Duplicata')
      issues.push({ level: 'warning', message: `A diferença de ${money(change)} foi para a última duplicata. Confira as parcelas.` })
    }
  }
}

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
