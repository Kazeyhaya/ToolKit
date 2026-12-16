import { describe, expect, it } from 'vitest'
import { findInvoices } from '../xml/checkXml'
import { accessKeyDigit } from '../xml/documents'
import { EXAMPLE_XML } from '../xml/example'
import { parseXml } from '../xml/parseXml'
import { analyzeKey, groupKey } from './accessKey'
import { extractKeys, formatKeys } from './extractKeys'
import { findXmlKeys, readXmlKeys } from './xmlKey'

const KEY = '35261211222333000181550010000012341481516234'
const analyze = (key: string) => analyzeKey(key, new Date(2026, 11, 16))

/** Troca um trecho e recalcula o dígito, para só aquele componente ficar diferente. */
const withPart = (start: number, value: string) => {
  const base = KEY.slice(0, start) + value + KEY.slice(start + value.length, 43)
  return base + accessKeyDigit(base)
}
const OTHER = withPart(25, '000000777')
const WITH_LETTERS = withPart(6, '12ABC34501DE35')
const WRONG_DIGIT = `${KEY.slice(0, 43)}5`

describe('análise da chave de acesso', () => {
  it('separa e explica cada componente', () => {
    const { status, parts } = analyze(KEY)
    expect(status).toBe('valid')
    expect(parts.map(({ value }) => value).join('')).toBe(KEY)
    expect(Object.fromEntries(parts.map(({ id, meaning }) => [id, meaning]))).toEqual({
      uf: 'São Paulo (SP)',
      year: '2026',
      month: 'Dezembro',
      issuer: '11.222.333/0001-81',
      model: 'NF-e',
      series: 'Série 1',
      number: '1.234',
      emission: 'Normal',
      code: 'Gerado pelo emissor (cNF)',
      digit: 'Confere',
    })
  })

  it('diferencia formato e dígito verificador', () => {
    expect(analyze(KEY.slice(1))).toMatchObject({ status: 'format', reason: 'A chave tem 43 dígitos; falta 1.', parts: [] })
    expect(analyze(`${KEY}12`)).toMatchObject({ status: 'format', reason: 'A chave tem 46 dígitos; sobram 2.' })
    expect(analyze(`${KEY.slice(0, 30)}A${KEY.slice(31)}`).status).toBe('format')
    expect(analyze(WRONG_DIGIT).status).toBe('digit')
    expect(analyze(WRONG_DIGIT).reason).toContain('o cálculo dá 4')
  })

  it('aponta o componente inválido ou desconhecido', () => {
    const problems = (key: string) => {
      const { status, parts } = analyze(key)
      return [status, ...parts.filter(({ problem }) => problem).map(({ id }) => id)]
    }
    expect(problems(withPart(0, '99'))).toEqual(['invalid', 'uf'])
    expect(problems(withPart(4, '13'))).toEqual(['invalid', 'month'])
    expect(problems(withPart(2, '2701'))).toEqual(['invalid', 'year'])
    expect(problems(withPart(6, '11222333000182'))).toEqual(['invalid', 'issuer'])
    expect(problems(withPart(20, '57'))).toEqual(['invalid', 'model'])
    expect(problems(withPart(20, '12'))).toEqual(['invalid', 'model'])
    expect(problems(withPart(25, '000000000'))).toEqual(['invalid', 'number'])
    expect(problems(withPart(34, '8'))).toEqual(['invalid', 'emission'])
  })

  it('aceita CNPJ com letras, CPF de produtor rural e NFC-e', () => {
    expect(analyze(WITH_LETTERS).status).toBe('valid')
    const farmer = analyze(withPart(6, '00052998224725'))
    expect(farmer.status).toBe('valid')
    expect(farmer.parts[3]).toMatchObject({ label: 'CPF do emitente', meaning: '529.982.247-25' })
    expect(analyze(withPart(20, '65')).parts[4].meaning).toBe('NFC-e')
  })
})

describe('chaves em um texto qualquer', () => {
  const found = (text: string) => extractKeys(text).keys.map(({ key }) => key)
  const grouped = groupKey(KEY)

  it.each([
    KEY,
    grouped,
    `NFe${KEY}`,
    `Chave de acesso: ${grouped}.`,
    grouped.replaceAll(' ', '.'),
    grouped.replaceAll(' ', ' '),
    `${grouped.slice(0, 24)}\r\n${grouped.slice(24)}`,
    grouped.replaceAll(' ', '\n'),
    '35-2612-11.222.333/0001-81-55-001-000.001.234-1-48151623-4',
    `http://www.fazenda.gov.br/qrcode?p=${KEY}|2|1|1|ABC`,
  ])('junta a chave separada: %j', (text) => expect(found(text)).toEqual([KEY]))

  it.each(['\n', '\n\n', ' ', ', ', ';', '\t', ''])('separa duas chaves divididas por %j', (separator) => {
    expect(found(KEY + separator + OTHER)).toEqual([KEY, OTHER])
    expect(found(grouped + separator + groupKey(OTHER))).toEqual([KEY, OTHER])
  })

  it('não confunde a chave com os números em volta', () => {
    const text = `NF 1234 de 01/12/2026\n11.222.333/0001-81\n${grouped}\n1234 ${groupKey(OTHER)} 99\nProtocolo 135260000000001`
    expect(found(text)).toEqual([KEY, OTHER])
    expect(extractKeys(text).ignored).toContain('135260000000001')
  })

  it('mantém a chave incompleta separada da seguinte', () => {
    const { keys } = extractKeys(`${KEY.slice(0, 43)}\n${OTHER}\n${KEY}7`)
    expect(keys.map(({ status, line }) => [status, line])).toEqual([
      ['format', 1],
      ['valid', 2],
      ['format', 3],
    ])
  })

  it('reconhece a chave com letras no CNPJ', () => {
    expect(found(`Chave ${groupKey(WITH_LETTERS)} e ${KEY}`)).toEqual([WITH_LETTERS, KEY])
    expect(found(WITH_LETTERS.toLowerCase())).toEqual([WITH_LETTERS])
  })

  it('monta a lista sem inventar nem esconder nada', () => {
    const text = [KEY, grouped, WRONG_DIGIT, KEY.slice(0, 40)].join('\n')
    const list = formatKeys(text, { dedupe: false, onlyValid: false })
    expect(list.text).toBe([KEY, KEY, WRONG_DIGIT].join('\n'))
    expect(list.invalidLines).toEqual([3])
    expect(list.summary).toMatchObject({ items: 4, invalid: 2, invalidLines: [3, 4], duplicates: null })
    expect(list.issues.map(({ level, lines }) => [level, lines])).toEqual([
      ['success', undefined],
      ['error', [3]],
      ['error', [4]],
      ['info', [2]],
    ])
    expect(formatKeys(text, { dedupe: true, onlyValid: true }).text).toBe(KEY)
    expect(formatKeys('nada aqui', { dedupe: false, onlyValid: false }).issues[0].message).toContain('Não encontrei')
  })

  it('lê muitas chaves sem demorar', () => {
    const start = performance.now()
    expect(extractKeys(`${grouped}\n`.repeat(20_000)).keys).toHaveLength(20_000)
    expect(extractKeys('1234 '.repeat(50_000)).keys.length).toBeGreaterThan(0)
    expect(performance.now() - start).toBeLessThan(5000)
  })
})

describe('chave no XML', () => {
  const keysOf = (xml: string) => {
    const { root } = parseXml(xml)
    return findXmlKeys(root, findInvoices(root))
  }
  const results = (xml: string) => keysOf(xml)[0].comparisons.map(({ label, result }) => `${label}: ${result}`)
  const protocol = (key: string) => `<protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat></infProt></protNFe>`
  const authorized = (key: string, xml = EXAMPLE_XML) =>
    `<nfeProc>${xml.replace(/<\?xml.*?\?>/, '')}${protocol(key)}</nfeProc>`

  it('compara a chave com a nota', () => {
    expect(keysOf(EXAMPLE_XML)[0]).toMatchObject({ label: 'NF-e 1234', key: KEY, invoice: 0 })
    expect(keysOf(EXAMPLE_XML)[0].comparisons.every(({ result }) => result === 'match')).toBe(true)
    expect(results(EXAMPLE_XML.replace('<nNF>1234<', '<nNF>1235<').replace('<serie>1</serie>', ''))).toEqual([
      'CNPJ do emitente: match',
      'Modelo: match',
      'Série: missing',
      'Número: different',
      'Mês da emissão: match',
    ])
  })

  it('lê direto do texto e explica quando não há chave', () => {
    expect(readXmlKeys(`\uFEFF${EXAMPLE_XML}`).keys[0].key).toBe(KEY)
    expect(readXmlKeys(' ')).toEqual({ keys: [] })
    expect(readXmlKeys('<a/>')).toEqual({ keys: [], problem: expect.stringContaining('não traz') })
    expect(readXmlKeys('<NFe>').problem).toContain('mal escrito')
  })

  it('usa o protocolo quando falta o Id e acusa protocolo de outra nota', () => {
    expect(keysOf(authorized(KEY, EXAMPLE_XML.replace(/ Id="[^"]*"/, '')))[0].key).toBe(KEY)
    expect(results(authorized(KEY)).at(-1)).toBe('Chave no protocolo: match')
    expect(results(authorized(OTHER)).at(-1)).toBe('Chave no protocolo: different')
  })

  it('lê prefixo de namespace, leiaute antigo e retorno sem a nota', () => {
    const prefixed = EXAMPLE_XML.replace(/<(\/?)(?=[a-zA-Z])/g, '<$1n:').replace('xmlns=', 'xmlns:n=')
    expect(keysOf(prefixed)[0].comparisons.every(({ result }) => result === 'match')).toBe(true)
    const old = EXAMPLE_XML.replace(/<dhEmi>.*?<\/dhEmi>/, '<dEmi>2026-12-01</dEmi>')
    expect(results(old)).toContain('Mês da emissão: match')
    expect(keysOf(`<retConsSitNFe>${protocol(KEY)}</retConsSitNFe>`)).toEqual([
      { label: 'Chave citada no XML', key: KEY, comparisons: [] },
    ])
  })
})
