import { describe, expect, it } from 'vitest'
import { checkDocuments, DEFAULT_DOCUMENT_OPTIONS, type DocumentOptions } from './checkDocuments'
import { gtinDigit, isGtin, readGtin } from './gtin'
import { readIe } from './ie'

const check = (text: string, options: Partial<DocumentOptions> = {}) =>
  checkDocuments(text, { ...DEFAULT_DOCUMENT_OPTIONS, kind: 'gtin', ...options })

describe('código de barras (GTIN)', () => {
  it('confere o dígito nos quatro tamanhos', () => {
    // Exemplos da GS1 e da Wikipedia.
    expect(['96385074', '036000291452', '4006381333931', '17891234567892'].every(isGtin)).toBe(true)
    expect(isGtin('4006381333932')).toBe(false)
    expect(isGtin('400638133393')).toBe(false)
    expect(gtinDigit('789123456789')).toBe(5)
  })

  it('completa os zeros que o Excel apagou e avisa da notação científica', () => {
    expect(readGtin('36000291452')).toMatchObject({ ok: true, code: '036000291452', wasPadded: true })
    expect(readGtin('7,89123E+12')).toMatchObject({ ok: false, reason: expect.stringMatching(/notação científica/) })
    expect(readGtin('SEM GTIN')).toMatchObject({ ok: true })
    expect(readGtin('1234567')).toMatchObject({ ok: false, reason: '7 números, mas o código de barras tem 8, 12, 13 ou 14' })
  })

  it('lista a situação de cada um, com o nome do produto ao lado', () => {
    const result = check('Produto\tEAN\nArroz\t7891234567895\nFeijão\t7891234567890\nPão\t2000123000008\nNada aqui')
    expect(result.text.split('\n')).toEqual([
      '7891234567895\tVálido\tBrasil',
      '7891234567890\tInválido\to último dígito do código de barras não confere',
      '2000123000008\tVálido\tprefixo 2: código de uso interno da loja; na NF-e use SEM GTIN',
    ])
    expect(result.issues.map(({ message, lines }) => [message, lines])).toEqual([
      ['1 inválido: o último dígito do código de barras não confere', [3]],
      ['Não achei código de barras', [5]],
      ['Código de uso interno da loja (prefixo 2): na NF-e, informe SEM GTIN', [4]],
    ])
    expect(check('7891234567895\n7891234567895', { dedupe: true, show: 'valid' }).text).toBe('7891234567895')
  })
})

describe('Inscrição Estadual', () => {
  // Números do SINTEGRA e das SEFAZ, e outros calculados à mão com a regra de cada estado.
  const VALID = `
AC 0100482300112 0101765400132 0123456789001
AL 240000048 240123450 243123450
AP 030123459 030175005 030500001 030170071
AM 041234561 049999990
BA 12345663 61234557 23456776 100000306 123456748 061234557 061234970
CE 060000015 061234567
DF 0730000100109 0741234500168
ES 999999990 081234562
GO 109876547 101100061 102000000 110944020 110944021 151234566
MA 120000385 123456789
MT 00130000019 00131234560 131234560
MS 281234566 501234560
MG 0623079040081 3131234560089 4330324560030 0623079170007
PA 159999995 750000023 151234566
PB 060000015 161234569
PR 1234567850 9012345663
PE 032141840 012345601 18100100000049 18100100123451
PI 012345679 191234567
RJ 99999993 78123451
RN 200400401 2000400400 201234564 2012345670
RS 2243658792 0961234563
RO 101625213 101234567 101123421 00000000625213 00000001234561 00000012345610
RR 240061536 240123452 240066281 240017556 240034290 240013603 240082668 240073562 240054674 240041455 240013407
SC 251040852 253456789
SE 271234563 270000011
SP 110042490114 123456785120 P011004243002 P029400016001
TO 29010227836 290227836 291234569`
    .trim()
    .split('\n')
    .flatMap((line) => {
      const [uf, ...codes] = line.split(' ')
      return codes.map((code) => [uf, code])
    })

  it('aceita os números válidos de cada estado', () => {
    const failed = VALID.filter(([uf, code]) => !readIe(code, uf).ok)
    expect(failed).toEqual([])
    expect(new Set(VALID.map(([uf]) => uf)).size).toBe(27)
  })

  it('recusa o dígito trocado e o tipo de empresa que não existe', () => {
    const invalid = 'AC 0100482300113, BA 12345664, MG 0623079040082, PR 1234567851, PE 032141841, RR 240061537, SP 110042490115, GO 109876548, RO 00000000625214, TO 29010227837, AP 030123458, TO 29040227836'
    const accepted = invalid.split(', ').filter((item) => {
      const [uf, code] = item.split(' ')
      return readIe(code, uf).ok
    })
    expect(accepted).toEqual([])
    expect(readIe('29040227836', 'TO')).toMatchObject({ reason: 'a IE de TO começa com 29 (com 11 números, o tipo 01, 02, 03 ou 99)' })
    expect(readIe('0100482300113', 'AC')).toMatchObject({ reason: 'o dígito não confere pela regra de AC' })
    expect(readIe('12345', 'SP')).toMatchObject({ reason: '5 números, mas a IE de SP tem 12 ou 13' })
  })

  it('completa os zeros que o Excel apagou, quando o estado é conhecido', () => {
    expect(readIe('623079040081', 'MG')).toMatchObject({ ok: true, code: '0623079040081', wasPadded: true })
    expect(readIe('060.000.01-5', 'CE')).toMatchObject({ ok: true, code: '060000015' })
    expect(readIe('isento', 'SP')).toMatchObject({ ok: true, note: 'isento de inscrição' })
  })

  it('sem o estado, diz em quais regras o número confere', () => {
    expect(readIe('110.042.490.114', '')).toMatchObject({ ok: true, note: expect.stringContaining('SP') })
    expect(readIe('1', '')).toMatchObject({ ok: false })
  })

  it('usa o estado da mesma linha da planilha', () => {
    const result = checkDocuments('UF\tIE\nSP\t110.042.490.114\nMG\t062.307.904/0081\nPR\t1234567851', {
      ...DEFAULT_DOCUMENT_OPTIONS,
      kind: 'ie',
    })
    expect(result.text.split('\n')).toEqual([
      '110042490114\tVálido\tSP',
      '0623079040081\tVálido\tMG',
      '1234567851\tInválido\to dígito não confere pela regra de PR',
    ])
  })
})
