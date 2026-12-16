import { describe, expect, it } from 'vitest'
import { buildReport, readXml } from './checkXml'
import { isCnpj, isCpf, isGtin } from './documents'
import { EXAMPLE_XML } from './example'
import { compactXml, indentXml } from './formatXml'
import { validateXml } from './nfeSchema'
import { parseXml } from './parseXml'

const format = (source: string) => indentXml(source, parseXml(source), '  ').text
const compact = (source: string) => compactXml(source, parseXml(source))

/** Confere um XML como a tela faz e devolve todas as mensagens, "nível: texto". */
function check(source: string, checkRules = true): string[] {
  const result = readXml(source, '  ')
  if (!result.ok) return [`error: ${result.issue.message} (linha ${result.issue.lines?.[0]})`]
  const { reading } = result
  const report = buildReport(reading, validateXml(reading.formatted.text, reading.hasSchema), checkRules)
  return [...report.issues, ...report.invoices.flatMap(({ issues }) => issues)].map(
    ({ level, message, lines }) => `${level}: ${message}${lines?.length ? ` [${lines}]` : ''}`,
  )
}

const errors = (messages: string[]) => messages.filter((message) => message.startsWith('error'))
const change = (from: string, to: string) => {
  expect(EXAMPLE_XML).toContain(from)
  return EXAMPLE_XML.replace(from, to)
}

describe('formatação de XML', () => {
  it('põe uma tag por linha e mantém texto e tag vazia na mesma linha', () => {
    expect(format('<?xml version="1.0"?><a x="1"   y=\'2\'><b>1 &amp; 2</b><c/><d></d></a>')).toBe(
      '<?xml version="1.0"?>\n<a x="1" y=\'2\'>\n  <b>1 &amp; 2</b>\n  <c/>\n  <d></d>\n</a>',
    )
  })

  it('não mexe em texto misturado com tags, CDATA, comentários e xml:space', () => {
    const inner = '<p>um <b>dois</b>  três</p><q><![CDATA[ <x> ]]></q><r xml:space="preserve"> <s/> </r><!-- fim -->'
    expect(format(`<a>${inner}</a>`)).toBe(
      '<a>\n  <p>um <b>dois</b>  três</p>\n  <q><![CDATA[ <x> ]]></q>\n  <r xml:space="preserve"> <s/> </r>\n  <!-- fim -->\n</a>',
    )
    expect(compact(`<a>\n  ${inner}\n</a>`)).toBe(`<a>${inner}</a>`)
  })

  it('volta ao original depois de indentar e juntar', () => {
    expect(compact(format(EXAMPLE_XML))).toBe(EXAMPLE_XML)
    expect(format(format(EXAMPLE_XML))).toBe(format(EXAMPLE_XML))
  })

  it('declara UTF-8, que é como o arquivo é salvo', () => {
    expect(format('<?xml version="1.0" encoding="ISO-8859-1"?><a/>')).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<a/>')
  })
})

describe('XML mal escrito', () => {
  it.each([
    ['<a>\n<b></a>', '<b>, aberta na linha 2', 2],
    ['<a>\n<b>', '<b> foi aberta e não foi fechada', 2],
    ['<a>\n\nx & y</a>', '&amp;', 3],
    ['<a x=1/>', 'entre aspas', 1],
    ['<a x="1" x="2"/>', 'duas vezes', 1],
    ['<a/>\n<b/>', 'um XML de cada vez', 2],
    ['<a/>\nfim', 'depois do fim', 2],
    ['oi', 'começar com uma tag', 1],
    ['<a>1 < 2</a>', '&lt;', 1],
    ['</a>', 'não foi aberto', 1],
    ['<a><!-- x</a>', 'comentário', 1],
  ])('%j', (source, message, line) => {
    const [found] = check(source)
    expect(found).toContain(message)
    expect(found).toContain(`(linha ${line})`)
  })

  it('aceita outros tipos de XML', () => {
    expect(check('<pedido><item/></pedido>')[0]).toMatch(/^success: XML bem escrito/)
    expect(errors(check('<x:a/>'))).toHaveLength(1) // prefixo sem declaração
  })
})

describe('esquema da NF-e', () => {
  it('aprova a nota de exemplo e só avisa da assinatura', () => {
    const messages = check(EXAMPLE_XML)
    expect(messages[0]).toBe('success: Nota válida no esquema 4.00 e nas regras conferidas, com pontos de atenção.')
    expect(messages).toHaveLength(2)
    expect(messages[1]).toContain('não tem assinatura digital')
  })

  it('explica o erro em português e aponta a linha do XML formatado', () => {
    const line = format(EXAMPLE_XML).split('\n').findIndex((text) => text.includes('<NCM>')) + 1
    expect(check(change('<NCM>73181500</NCM>', '<NCM>7318.15.00</NCM>'))).toContainEqual(
      `error: <NCM> tem o valor "7318.15.00", fora do formato. Use só números: 2 ou 8 dígitos. [${line}]`,
    )
    const order = errors(check(change('<serie>1</serie>', '')))
    expect(order[0]).toContain('<nNF> não pode ficar aqui. Esperado neste ponto: <serie>.')
    expect(check(change('<serie>1</serie>', '')).some((message) => message.includes('não foi conferido'))).toBe(true)
    expect(errors(check(change('<vProd>125.00</vProd>', '<vProd>125,00</vProd>')))[0]).toContain('2 casas decimais: 1234.50')
    const comma = check(change('<vProd>125.00</vProd>', '<vProd>125,00</vProd>'))
    expect(comma.some((message) => message.includes('Rejeição'))).toBe(false) // sem erro em cascata
    expect(errors(check(change('T10:30:00-03:00', ' 10:30')))[0]).toContain('2026-01-31T14:30:00-03:00')
    expect(errors(check(change('<tpNF>1</tpNF>', '<tpNF>7</tpNF>')))[0]).toContain('Valores possíveis: 0, 1')
    expect(errors(check(change('<verProc>1.0</verProc>', '')))[0]).toContain('<ide> está incompleto. Falta')
    expect(errors(check(change(' xmlns="http://www.portalfiscal.inf.br/nfe"', '')))[0]).toContain('xmlns=')
  })

  it('separa as notas de um lote e junta erros iguais', () => {
    const nfe = EXAMPLE_XML.replace(/^<\?xml.*?\?>/, '').replace(/<NCM>\d+/g, '<NCM>1')
    const lot = `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>1</idLote><indSinc>0</indSinc>${nfe}</enviNFe>`
    const result = readXml(lot, '  ')
    if (!result.ok) throw new Error(result.issue.message)
    const report = buildReport(result.reading, validateXml(result.reading.formatted.text, true), true)
    expect(report.invoices).toHaveLength(1)
    const [issue] = report.invoices[0].issues
    expect(issue.message).toContain('<NCM>')
    expect(issue.lines).toHaveLength(2)
  })

  it('não usa o esquema 4.00 em notas antigas', () => {
    const messages = check(EXAMPLE_XML.replace('versao="4.00"', 'versao="3.10"'))
    expect(errors(messages)).toEqual([])
    expect(messages.some((message) => message.includes('leiaute 3.10'))).toBe(true)
  })
})

describe('ajuda para cada rejeição', () => {
  const report = (source: string) => {
    const result = readXml(source, '  ')
    if (!result.ok) throw new Error(result.issue.message)
    const { issues, invoices } = buildReport(result.reading, [], true)
    return [...issues, ...invoices.flatMap((invoice) => invoice.issues)]
  }
  const BASE = 'https://www.nextcompany.com.br/base-wcompany/'

  it('abre o artigo do número ou, sem artigo, a busca', () => {
    const withArticle = report(change('<CNPJ>11444777000161</CNPJ>', '<CNPJ>11444777000162</CNPJ>'))
    expect(withArticle.find(({ level }) => level === 'error')?.help?.url).toBe(`${BASE}rejeicao-208-cnpj-do-destinatario-invalido/`)
    const without = report(change('<vICMS>44.10</vICMS>', '<vICMS>44.00</vICMS>'))
    expect(without.find(({ level }) => level === 'error')?.help?.url).toBe(`${BASE}?s=Rejei%C3%A7%C3%A3o%20532`)
    expect(report(EXAMPLE_XML).some(({ help }) => help)).toBe(false)
  })

  it('reconhece a rejeição gravada no retorno da SEFAZ', () => {
    const response = (code: number, reason: string) =>
      `<s:Envelope xmlns:s="x"><s:Body><retEnviNFe><cStat>104</cStat><xMotivo>Lote processado</xMotivo><protNFe><infProt><cStat>${code}</cStat><xMotivo>${reason}</xMotivo></infProt></protNFe></retEnviNFe></s:Body></s:Envelope>`
    const [rejected] = report(response(778, 'Rejeicao: Informado NCM inexistente [nItem:1]'))
    expect(rejected).toMatchObject({ level: 'error', message: 'A SEFAZ recusou. Rejeição 778: Informado NCM inexistente [nItem:1]' })
    expect(rejected.help?.url).toContain(`${BASE}rejeicao-778-`)
    expect(report(response(306, 'IE')).find(({ help }) => help)?.help?.url).toContain('rejeicao-306-')
    expect(report(response(100, 'Autorizado o uso da NF-e')).some(({ level, help }) => level === 'error' || help)).toBe(false)
  })
})

describe('regras da SEFAZ', () => {
  it.each([
    ['<nNF>1234</nNF>', '<nNF>1235</nNF>', 502],
    ['<CNPJ>11444777000161</CNPJ>', '<CNPJ>11444777000162</CNPJ>', 208],
    ['Id="NFe35261211222333000181550010000012341481516234"', 'Id="NFe35261211222333000181550010000012341481516235"', 253],
    ['<UF>SP</UF>', '<UF>RJ</UF>', 226],
    ['<xNome>NF-E EMITIDA', '<xNome>CLIENTE', 598],
    ['<CFOP>5102</CFOP>', '<CFOP>1102</CFOP>', 518],
    ['<cEAN>SEM GTIN</cEAN>', '<cEAN>7891234567890</cEAN>', 611],
    ['<vICMS>44.10</vICMS>', '<vICMS>44.00</vICMS>', 532],
    ['<vPIS>4.04</vPIS>', '<vPIS>4.05</vPIS>', 602],
  ])('%s → %s', (from, to, code) => {
    const source = change(from, to)
    expect(errors(check(source)).some((message) => message.includes(`Rejeição ${code}:`))).toBe(true)
    expect(check(source, false).some((message) => message.includes('Rejeição'))).toBe(false)
  })

  it('deixa como atenção o que depende da operação', () => {
    const warns = (from: string, to: string, code: number) =>
      expect(check(change(from, to)).some((message) => message.startsWith(`warning: Rejeição ${code}:`))).toBe(true)
    warns('<CFOP>5102</CFOP>', '<CFOP>6102</CFOP>', 732)
    warns('<vNF>245.00</vNF>', '<vNF>240.00</vNF>', 610)
    warns('<vUnCom>12.5000</vUnCom>', '<vUnCom>12.6000</vUnCom>', 629)
  })

  it('confere dígitos verificadores', () => {
    expect([isCnpj('11222333000181'), isCnpj('12ABC34501DE35'), isCnpj('11222333000180'), isCnpj('00000000000000')]).toEqual([true, true, false, false])
    expect([isCpf('52998224725'), isCpf('52998224724'), isCpf('11111111111')]).toEqual([true, false, false])
    expect([isGtin('7891234567895'), isGtin('96385074'), isGtin('7891234567890')]).toEqual([true, true, false])
  })
})
