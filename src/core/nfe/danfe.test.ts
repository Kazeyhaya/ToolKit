import { describe, expect, it } from 'vitest'
import { EXAMPLE_XML } from '../xml/example'
import { buildDanfe, readInvoices, type Danfe } from './danfe'
import { formatDecimal, formatMoney } from './numbers'

const KEY = '35261211222333000181550010000012341481516234'
const BODY = EXAMPLE_XML.replace(/<\?xml.*?\?>/, '')

function read(xml: string): Danfe {
  const reading = readInvoices(xml)
  if (reading.status !== 'done') throw new Error(JSON.stringify(reading))
  return buildDanfe(reading.root, reading.invoices[0])
}

const sections = (danfe: Danfe) => [danfe.identification, ...danfe.before, ...danfe.additional]
/** Campos de uma seção, como { rótulo: valor }. */
const fields = (danfe: Danfe, id: string) =>
  Object.fromEntries(
    (sections(danfe).find((section) => section.id === id)?.fields ?? []).map(({ label, value }) => [label, value]),
  )
const add = (before: string, xml: string) => {
  expect(EXAMPLE_XML).toContain(before)
  return EXAMPLE_XML.replace(before, xml + before)
}

describe('números', () => {
  it('formata sem arredondar e devolve como veio o que não é número', () => {
    expect(formatDecimal('1234567.5000', 2)).toBe('1.234.567,50')
    expect(formatDecimal('0.1234567891', 2)).toBe('0,1234567891')
    expect(formatDecimal('10.0000', 0)).toBe('10')
    expect(formatDecimal('000', 0)).toBe('0')
    expect(formatDecimal('', 2)).toBe('')
    expect(formatDecimal('12,5', 2)).toBe('12,5')
    expect(formatMoney('9999999999999.99')).toBe('R$ 9.999.999.999.999,99')
    expect(formatMoney('abc')).toBe('abc')
  })
})

describe('visualização do DANFE', () => {
  it('lê a nota de exemplo', () => {
    const danfe = read(EXAMPLE_XML)
    expect(danfe).toMatchObject({ label: 'NF-e 1234', isTest: true, situation: { level: 'warning' }, notes: [] })
    expect(danfe.heading).toEqual({
      issuer: 'EMPRESA DE EXEMPLO LTDA',
      number: '1.234',
      series: '1',
      key: KEY,
      total: 'R$ 245,00',
    })
    expect(fields(danfe, 'identification')).toMatchObject({
      Número: '1.234',
      Série: '1',
      Operação: '1 - Saída',
      Emissão: '01/12/2026 10:30:00 (-03:00)',
      'Saída ou entrada': '',
      'Protocolo de autorização': '',
    })
    expect(fields(danfe, 'issuer')).toMatchObject({
      'Razão social': 'EMPRESA DE EXEMPLO LTDA',
      'Nome fantasia': '',
      CNPJ: '11.222.333/0001-81',
      Endereço: 'RUA DE EXEMPLO, 100, CENTRO',
      CEP: '01001-000',
    })
    expect(fields(danfe, 'totals')).toMatchObject({ 'Base do ICMS': 'R$ 245,00', 'Valor total da nota': 'R$ 245,00' })
    expect(fields(danfe, 'transport')).toEqual({ 'Modalidade do frete': '9 - Sem transporte' })
    expect(danfe.items).toHaveLength(2)
    expect(danfe.items[0]).toMatchObject({
      code: '00807',
      quantity: '10',
      unitPrice: '12,50',
      discount: '',
      taxes: [
        { name: 'ICMS', code: '000', base: '125,00', rate: '18%', value: '22,50' },
        { name: 'PIS', code: '01', base: '125,00', rate: '1,65%', value: '2,06' },
        { name: 'COFINS', code: '01', base: '125,00', rate: '7,6%', value: '9,50' },
      ],
    })
  })

  it('não cria seção nem valor que não está no XML', () => {
    const danfe = read(EXAMPLE_XML)
    expect(danfe.before.map(({ id }) => id)).toEqual(['issuer', 'recipient', 'totals', 'transport'])
    expect(danfe.additional).toEqual([])
    expect(Object.keys(fields(danfe, 'totals')).join()).not.toMatch(/IBS|FCP|ISS|Seletivo/)
    const bare = read('<NFe><infNFe><emit><xNome>A</xNome></emit></infNFe></NFe>')
    const values = sections(bare).flatMap((section) => section.fields.map(({ value }) => value))
    expect(values.filter(Boolean)).toEqual(['A'])
  })

  it('mostra a situação gravada no protocolo', () => {
    const situation = (code: string, reason: string, key = KEY) =>
      read(
        `<nfeProc>${BODY}<protNFe><infProt><chNFe>${key}</chNFe><dhRecbto>2026-12-01T10:31:00-03:00</dhRecbto><nProt>135260000000001</nProt><cStat>${code}</cStat><xMotivo>${reason}</xMotivo></infProt></protNFe></nfeProc>`,
      )
    const authorized = situation('100', 'Autorizado o uso da NF-e')
    expect(authorized.situation).toEqual({ level: 'success', text: '100 - Autorizado o uso da NF-e' })
    expect(fields(authorized, 'identification')['Protocolo de autorização']).toBe(
      '135260000000001, em 01/12/2026 10:31:00 (-03:00)',
    )
    expect(situation('302', 'Uso Denegado').situation.level).toBe('error')
    expect(situation('100', 'Autorizado', KEY.replace(/^35/, '22')).situation.text).toContain('outra nota')
  })

  it('lê IBS, CBS, monofásico e imposto desconhecido', () => {
    const tax =
      '<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>125.00</vBC><gIBSUF><pIBSUF>0.1000</pIBSUF><vIBSUF>0.13</vIBSUF></gIBSUF>' +
      '<gIBSMun><pIBSMun>0.0000</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.13</vIBS><gCBS><pCBS>0.9000</pCBS><vCBS>1.13</vCBS></gCBS></gIBSCBS></IBSCBS><NOVO/>'
    const xml = EXAMPLE_XML.replace('</COFINS></imposto>', `</COFINS>${tax}</imposto>`).replace(
      '</ICMSTot>',
      '</ICMSTot><IBSCBSTot><vBCIBSCBS>125.00</vBCIBSCBS><gIBS><vIBS>0.13</vIBS></gIBS><gCBS><vCBS>1.13</vCBS></gCBS></IBSCBSTot>',
    )
    const danfe = read(xml)
    expect(danfe.items[0].taxes.slice(3)).toEqual([
      { name: 'IBS da UF', code: '000', base: '125,00', rate: '0,1%', value: '0,13' },
      { name: 'IBS do município', code: '000', base: '125,00', rate: '0%', value: '0,00' },
      { name: 'CBS', code: '000', base: '125,00', rate: '0,9%', value: '1,13' },
      { name: 'NOVO', code: 'ver no XML', base: '', rate: '', value: '' },
    ])
    expect(fields(danfe, 'totals')).toMatchObject({ IBS: 'R$ 0,13', CBS: 'R$ 1,13' })
  })

  it('lê transporte, cobrança, observações e caracteres especiais', () => {
    const transport =
      '<transp><modFrete>0</modFrete><transporta><CPF>52998224725</CPF><xNome>JO&#195;O &amp; FILHOS</xNome></transporta>' +
      '<vol><qVol>2</qVol><esp>CAIXA</esp><pesoL>1.500</pesoL><pesoB>1234.567</pesoB></vol><vol><qVol>1</qVol></vol></transp>' +
      '<cobr><dup><nDup>001</nDup><dVenc>2026-12-31</dVenc><vDup>245.00</vDup></dup></cobr>'
    const info =
      '<infAdic><infAdFisco>Fisco</infAdFisco><infCpl>Linha 1\nLinha "2" &lt;ok&gt;</infCpl><obsCont xCampo="Vendedor"><xTexto>Ana</xTexto></obsCont></infAdic>'
    const danfe = read(
      EXAMPLE_XML.replace('<transp><modFrete>9</modFrete></transp>', transport).replace('</infNFe>', `${info}</infNFe>`),
    )
    expect(fields(danfe, 'transport')).toMatchObject({
      'Modalidade do frete': '0 - Por conta do remetente (CIF)',
      Transportador: 'JOÃO & FILHOS',
      CPF: '529.982.247-25',
      'Quantidade (volume 1)': '2',
      'Peso bruto (kg) (volume 1)': '1.234,567',
      'Espécie (volume 2)': '',
    })
    expect(fields(danfe, 'billing')).toEqual({ 'Duplicata 001 para 31/12/2026': 'R$ 245,00' })
    expect(danfe.notes.map(({ text }) => text)).toEqual(['Linha 1\nLinha "2" <ok>', 'Fisco'])
    expect(fields(danfe, 'others')).toEqual({ Vendedor: 'Ana' })
  })

  it('lê o leiaute 2.00, NFC-e sem destinatário e lote', () => {
    const old = EXAMPLE_XML.replace(
      /<dhEmi>.*?<\/dhEmi>/,
      '<dEmi>2012-03-04</dEmi><dSaiEnt>2012-03-05</dSaiEnt><hSaiEnt>08:00:00</hSaiEnt>',
    )
    expect(fields(read(old), 'identification')).toMatchObject({
      Emissão: '04/03/2012',
      'Saída ou entrada': '05/03/2012 08:00:00',
    })
    expect(read(EXAMPLE_XML.replace(/<dest>.*<\/dest>/, '')).before.map(({ id }) => id)).not.toContain('recipient')
    const lot = readInvoices(`<enviNFe>${BODY}${BODY}</enviNFe>`)
    expect(lot).toMatchObject({ status: 'done', invoices: [{}, {}] })
  })

  it('explica quando não há nota e não expande entidades do XML', () => {
    expect(readInvoices('  ').status).toBe('empty')
    expect(readInvoices('<CTe/>')).toMatchObject({ status: 'failed', message: expect.stringContaining('<CTe>') })
    expect(readInvoices('<NFe>')).toMatchObject({ status: 'failed', message: expect.stringContaining('mal escrito') })
    const external =
      '<!DOCTYPE NFe [<!ENTITY x SYSTEM "file:///etc/passwd">]>' +
      '<NFe><infNFe><emit><xNome>&x;</xNome></emit></infNFe></NFe>'
    expect(fields(read(external), 'issuer')['Razão social']).toBe('&x;')
  })

  it('lê uma nota com 990 itens sem demorar', () => {
    const [item] = /<det nItem="1">.*?<\/det>/.exec(EXAMPLE_XML)!
    const start = performance.now()
    expect(read(add('<total>', item.repeat(988))).items).toHaveLength(990)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
