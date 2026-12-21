import { describe, expect, it } from 'vitest'
import { buildReport, readXml } from '../xml/checkXml'
import { EXAMPLE_XML } from '../xml/example'
import { recalculateInvoice, type ItemEdits } from './recalculate'

/** Os erros e avisos que Validar XML acusaria nas regras da SEFAZ. */
function ruleProblems(source: string): string[] {
  const result = readXml(source, '  ')
  if (!result.ok) return [result.issue.message]
  const report = buildReport(result.reading, [], true)
  return [...report.issues, ...report.invoices.flatMap(({ issues }) => issues)]
    .filter(({ level }) => level !== 'info')
    .map(({ message }) => message)
}

const changed = (edits: ItemEdits) => {
  const result = recalculateInvoice(EXAMPLE_XML, edits)
  const value = (place: string, field: string) =>
    result.changes.find((change) => change.place === place && change.field === field)?.after
  return { result, value }
}

describe('recalcular a nota', () => {
  it('lista os itens com os valores do XML', () => {
    const { items } = recalculateInvoice(EXAMPLE_XML, {})
    expect(items.map(({ number, name }) => `${number} ${name}`)).toEqual(['1 PARAFUSO SEXTAVADO', '2 DISJUNTOR 20A'])
    expect(items[0].values).toMatchObject({ qCom: '10.0000', vUnCom: '12.5000', vDesc: '', pICMS: '18.00' })
    expect(items[0].values.pIPI).toBeUndefined()
  })

  it('sem mudança, não gera XML nem mudanças', () => {
    const result = recalculateInvoice(EXAMPLE_XML, { 1: { vUnCom: '12,50' } })
    expect(result.changes).toEqual([])
    expect(result.xml).toBe('')
  })

  it('muda o preço e refaz impostos, totais e pagamento', () => {
    const { result, value } = changed({ 1: { vUnCom: '15' } })
    expect(value('Item 1', 'vProd')).toBe('150.00')
    expect(value('Item 1', 'vUnTrib')).toBe('15.0000')
    expect(value('Item 1 › ICMS00', 'vICMS')).toBe('27.00')
    expect(value('Item 1 › PISAliq', 'vPIS')).toBe('2.48')
    expect(value('Item 1 › COFINSAliq', 'vCOFINS')).toBe('11.40')
    expect(value('Totais da nota', 'vICMS')).toBe('48.60')
    expect(value('Totais da nota', 'vPIS')).toBe('4.46')
    expect(value('Totais da nota', 'vNF')).toBe('270.00')
    expect(value('Pagamento', 'vPag')).toBe('270.00')
    expect(result.total).toEqual({ before: 245, after: 270 })
    expect(ruleProblems(result.xml)).toEqual(ruleProblems(EXAMPLE_XML))
  })

  it('acrescenta um desconto que o item não tinha, na ordem do leiaute', () => {
    const { result, value } = changed({ 2: { vDesc: '20,00' } })
    expect(result.xml).toContain('<vUnTrib>30.0000</vUnTrib><vDesc>20.00</vDesc><indTot>')
    expect(value('Item 2 › ICMS00', 'vBC')).toBe('100.00')
    expect(value('Totais da nota', 'vDesc')).toBe('20.00')
    expect(value('Totais da nota', 'vNF')).toBe('225.00')
    expect(ruleProblems(result.xml)).toEqual(ruleProblems(EXAMPLE_XML))
  })

  it('muda a quantidade e a alíquota do ICMS', () => {
    const { result, value } = changed({ 1: { qCom: '2', pICMS: '12' } })
    expect(value('Item 1', 'qTrib')).toBe('2.0000')
    expect(value('Item 1 › ICMS00', 'pICMS')).toBe('12.00')
    expect(value('Item 1 › ICMS00', 'vICMS')).toBe('3.00')
    expect(ruleProblems(result.xml)).toEqual(ruleProblems(EXAMPLE_XML))
  })

  it('refaz IPI, ST e IBS e CBS pela conta que o item já usava', () => {
    const icms00 =
      '<ICMS00><orig>0</orig><CST>00</CST><modBC>3</modBC><vBC>125.00</vBC><pICMS>18.00</pICMS><vICMS>22.50</vICMS></ICMS00>'
    const icms10 =
      '<ICMS10><orig>0</orig><CST>10</CST><modBC>3</modBC><vBC>125.00</vBC><pICMS>18.00</pICMS><vICMS>22.50</vICMS>' +
      '<modBCST>4</modBCST><pMVAST>40.00</pMVAST><vBCST>192.50</vBCST><pICMSST>18.00</pICMSST><vICMSST>12.15</vICMSST></ICMS10>'
    const ipi = '<IPI><cEnq>999</cEnq><IPITrib><CST>50</CST><vBC>125.00</vBC><pIPI>10.00</pIPI><vIPI>12.50</vIPI></IPITrib></IPI>'
    const ibsCbs =
      '<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>90.94</vBC><gIBSUF><pIBSUF>0.1000</pIBSUF><vIBSUF>0.09</vIBSUF></gIBSUF>' +
      '<gIBSMun><pIBSMun>0.0000</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.09</vIBS><gCBS><pCBS>0.9000</pCBS><vCBS>0.82</vCBS></gCBS></gIBSCBS></IBSCBS>'
    expect(EXAMPLE_XML).toContain(icms00)
    const source = EXAMPLE_XML.replace(icms00, icms10)
      .replace('</ICMS><PIS><PISAliq><CST>01</CST><vBC>125.00</vBC>', `</ICMS>${ipi}<PIS><PISAliq><CST>01</CST><vBC>125.00</vBC>`)
      .replace('<vCOFINS>9.50</vCOFINS></COFINSAliq></COFINS>', `<vCOFINS>9.50</vCOFINS></COFINSAliq></COFINS>${ibsCbs}`)
    const result = recalculateInvoice(source, { 1: { vUnCom: '15' } })
    const value = (place: string, field: string) =>
      result.changes.find((change) => change.place === place && change.field === field)?.after
    expect(value('Item 1 › IPI', 'vIPI')).toBe('15.00')
    expect(value('Item 1 › ICMS10', 'vBCST')).toBe('231.00')
    expect(value('Item 1 › ICMS10', 'vICMSST')).toBe('14.58')
    expect(value('Item 1 › IBSCBS', 'vBC')).toBe('109.12')
    expect(value('Item 1 › IBSCBS', 'vIBSUF')).toBe('0.11')
    expect(value('Item 1 › IBSCBS', 'vCBS')).toBe('0.98')
    expect(result.issues.some(({ message }) => message.includes('mesma proporção'))).toBe(false)
  })

  it('aponta valor inválido e avisa da nota autorizada', () => {
    expect(recalculateInvoice(EXAMPLE_XML, { 1: { vUnCom: 'abc' } }).issues.some(({ level }) => level === 'error')).toBe(true)
    const authorized = `<nfeProc>${EXAMPLE_XML.replace(/^<\?xml[^>]*>/, '')}<protNFe/></nfeProc>`
    const messages = recalculateInvoice(authorized, { 1: { vUnCom: '15' } }).issues.map(({ message }) => message)
    expect(messages.some((message) => message.includes('já foi autorizada'))).toBe(true)
  })
})
