/// <reference types="node" />
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { addToDate, dateDifference, parseDate, toIso, today } from './dates/dates'
import { checkDocuments, DEFAULT_DOCUMENT_OPTIONS, readDocument, type DocumentOptions } from './documents/checkDocuments'
import { NCMS, PRODUCT_GROUPS, PRODUCTS } from './documents/products'
import { parseInsertTargets } from './documents/insertTargets'
import { CAPITALS, columnText, DEFAULT_TEST_DATA_OPTIONS, generateTestData, type TestDataOptions } from './documents/testData'
import { cleanText, DEFAULT_CLEAN_OPTIONS, type CleanOptions } from './texts/cleanText'
import { convertText } from './texts/convertText'
import { md5, sha1, sha256 } from './texts/hashes'
import { isCnpj, isCpf, UF_CODES } from './xml/documents'
import { isGtin } from './documents/gtin'
import { readIe } from './documents/ie'

describe('Validar documentos', () => {
  const check = (text: string, options: Partial<DocumentOptions> = {}) =>
    checkDocuments(text, { ...DEFAULT_DOCUMENT_OPTIONS, ...options })

  it('separa válidos e inválidos e diz o motivo', () => {
    const { text, stats, summary, invalidLines } = check(
      'Documento\n529.982.247-25\n11222333000181\n12.ABC.345/01DE-35\n529.982.247-26\n111.111.111-11\n123',
    )
    expect(text.split('\n')).toEqual([
      '529.982.247-25\tVálido\tCPF',
      '11.222.333/0001-81\tVálido\tCNPJ',
      '12.ABC.345/01DE-35\tVálido\tCNPJ',
      '52998224726\tInválido\tos dígitos finais do CPF não conferem',
      '11111111111\tInválido\tCPF com todos os números iguais',
      '123\tInválido\t3 caracteres, mas CPF tem 11 e CNPJ tem 14',
    ])
    expect(stats).toEqual(['3 válidos', '3 inválidos'])
    expect(summary).toMatchObject({ items: 6, invalid: 3, invalidLines: [5, 6, 7] })
    expect(invalidLines).toEqual([4, 5, 6])
  })

  it('completa os zeros que o Excel apagou e avisa', () => {
    // CPF 00529982200: o Excel mostraria 529982200.
    const cpf = '005299822'
    const full = generateFrom(cpf)
    const { text, issues } = check(String(Number(full)), { punctuation: false, kind: 'cpf' })
    expect(text).toBe(`${full}\tVálido\tCPF`)
    expect(issues[0]).toMatchObject({ level: 'warning', lines: [1] })
  })

  it('não adivinha quando o número serve para CPF e para CNPJ', () => {
    let both = 0
    for (let number = 10_000_000; number < 10_100_000; number++) {
      const code = String(number)
      if (!isCpf(code.padStart(11, '0')) || !isCnpj(code.padStart(14, '0'))) continue
      both++
      expect(readDocument(code, 'auto')).toMatchObject({ ok: false, reason: expect.stringContaining('pode ser CPF ou CNPJ') })
      expect(readDocument(code, 'cpf')).toMatchObject({ ok: true, kind: 'cpf' })
    }
    expect(both).toBeGreaterThan(0)
  })

  it('acha o documento no meio da linha e não some com nenhum inválido', () => {
    expect(check('João Silva\tCPF: 529.982.247-25\t(11) 3333-4444\t01310-100').text).toBe('529.982.247-25\tVálido\tCPF')
    expect(check('Cliente 10 com CNPJ 11.222.333/0001-81 ativo').text).toContain('11.222.333/0001-81')
    expect(check('52998224725, 52998224726').stats).toEqual(['1 válido', '1 inválido'])
    expect(check('MARIA DA SILVA 12').issues[0]).toMatchObject({ level: 'error', lines: [1] })
    expect(check('nome\n529.982.247-25').issues).toMatchObject([{ level: 'success' }])
  })

  it('filtra, tira a pontuação e os repetidos', () => {
    const list = '529.982.247-25\n52998224725\n529.982.247-26'
    expect(check(list, { show: 'valid', punctuation: false, dedupe: true }).text).toBe('52998224725')
    expect(check(list, { show: 'invalid' }).text).toContain('52998224726\tInválido')
    expect(check(list).issues.some(({ message }) => message === 'Documentos repetidos')).toBe(true)
  })
})

/** Completa um CPF testando os dígitos finais, sem usar o cálculo que está em teste. */
function generateFrom(base: string): string {
  for (let i = 0; i < 100; i++) {
    const cpf = base + String(i).padStart(2, '0')
    if (isCpf(cpf)) return cpf
  }
  throw new Error('CPF sem dígitos')
}

describe('Dados de teste', () => {
  const generate = (options: Partial<TestDataOptions> = {}) =>
    generateTestData({ ...DEFAULT_TEST_DATA_OPTIONS, seed: 7, ...options }).text.split('\n')

  it('gera documentos válidos e sem repetir', () => {
    const cpfs = generate({ kind: 'cpf', amount: 1000, punctuation: false })
    expect(cpfs.every(isCpf)).toBe(true)
    expect(new Set(cpfs).size).toBe(1000)
    expect(generate({ kind: 'cnpj', amount: 500, punctuation: false }).every(isCnpj)).toBe(true)
    const withLetters = generate({ kind: 'cnpj', amount: 500, punctuation: false, letters: true })
    expect(withLetters.every(isCnpj)).toBe(true)
    expect(withLetters.some((cnpj) => /[A-Z]/.test(cnpj))).toBe(true)
    expect(generate({ kind: 'cpf', amount: 1 })[0]).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/)
  })

  it('repete os dados com a mesma semente', () => {
    expect(generate()).toEqual(generate())
    expect(generate()).not.toEqual(generate({ seed: 8 }))
  })

  it('monta colunas para o Excel e INSERT', () => {
    const [header, ...rows] = generate({ kind: 'company', amount: 20, uf: 'MG' })
    expect(rows).toHaveLength(20)
    for (const row of rows) expect(row.split('\t')).toHaveLength(header.split('\t').length)
    expect(rows[0]).toContain('\tBelo Horizonte\tMG\t3106200')
    const ie = header.split('\t').indexOf('inscricao_estadual')
    expect(rows.every((row) => readIe(row.split('\t')[ie], 'MG').ok)).toBe(true)
    const all = generate({ kind: 'company', amount: 300 })
      .slice(1)
      .map((row) => row.split('\t'))
    const ufColumn = header.split('\t').indexOf('uf')
    expect(all.filter((row) => !readIe(row[ie], row[ufColumn]).ok)).toEqual([])

    const inserts = generate({ format: 'insert', amount: 200, targets: { person: { table: 'a_client', columns: {} } } })
    expect(inserts[0]).toMatch(/^INSERT INTO a_client \(nome, cpf, nascimento, .*\) VALUES \('/)
    const withApostrophe = inserts.filter((line) => line.includes('Ávila'))
    expect(withApostrophe.length).toBeGreaterThan(0)
    expect(withApostrophe.every((line) => !/[^']'Ávila/.test(line))).toBe(true)
  })

  it('tem as capitais com o código do IBGE certo', () => {
    expect(Object.keys(CAPITALS).toSorted()).toEqual(Object.keys(UF_CODES).toSorted())
    for (const [uf, { ibge }] of Object.entries(CAPITALS)) {
      expect(ibge.slice(0, 2)).toBe(UF_CODES[uf])
      // O último número do código do IBGE é um dígito verificador.
      const sum = [...ibge.slice(0, 6)].reduce((total, digit, i) => {
        const product = Number(digit) * (i % 2 ? 2 : 1)
        return total + (product > 9 ? product - 9 : product)
      }, 0)
      expect([uf, Number(ibge[6])]).toEqual([uf, (10 - (sum % 10)) % 10])
    }
  })
})

describe('Produtos e NCM de teste', () => {
  const generate = (options: Partial<TestDataOptions>) => generateTestData({ ...DEFAULT_TEST_DATA_OPTIONS, seed: 7, ...options })

  it('usa NCMs de 8 dígitos, sem repetir produto na lista', () => {
    expect(PRODUCTS.every(({ ncm, price: [from, to] }) => /^\d{8}$/.test(ncm) && from < to)).toBe(true)
    expect(new Set(PRODUCTS.map(({ name }) => name)).size).toBe(PRODUCTS.length)
    expect(PRODUCTS.length).toBeGreaterThan(500)
    expect(new Set(NCMS.map(({ ncm }) => ncm)).size).toBe(NCMS.length)
    expect(new Set(NCMS.map(({ ncm }) => ncm))).toEqual(new Set(PRODUCTS.map(({ ncm }) => ncm)))
    // Todo grupo tem produtos.
    expect(PRODUCT_GROUPS.every((group) => PRODUCTS.some((product) => product.group === group))).toBe(true)
  })

  it('não repete produto até a lista acabar', () => {
    const descriptions = (options: Partial<TestDataOptions>) =>
      columnText(generate({ kind: 'product', ...options }).data, 'descricao').split('\n')
    expect(new Set(descriptions({ amount: PRODUCTS.length })).size).toBe(PRODUCTS.length)
    const drinks = PRODUCTS.filter(({ group }) => group === 'Bebidas')
    const { data } = generate({ kind: 'product', amount: drinks.length, group: 'Bebidas' })
    expect(data.every((row) => row.grupo === 'Bebidas')).toBe(true)
    expect(new Set(data.map((row) => row.descricao)).size).toBe(drinks.length)
  })

  it('gera produtos com código, NCM e preço', () => {
    const { text, rows } = generate({ kind: 'product', amount: 200 })
    const [header, ...lines] = text.split('\n').map((line) => line.split('\t'))
    expect(header).toEqual(['codigo', 'descricao', 'ean', 'ncm', 'unidade', 'preco', 'grupo'])
    expect(rows).toBe(200)
    expect(new Set(lines.map(([code]) => code)).size).toBe(200)
    expect(lines.every(([code, , , ncm, , price]) => /^\d{5}$/.test(code) && /^\d{8}$/.test(ncm) && /^\d+,\d{2}$/.test(price))).toBe(
      true,
    )
    expect(lines.every((line) => (PRODUCT_GROUPS as readonly string[]).includes(line[6]))).toBe(true)
    expect(lines.every((line) => isGtin(line[2]) && line[2].startsWith('789'))).toBe(true)
    expect(generate({ kind: 'product', amount: 1, format: 'insert' }).text).toMatch(/'\d+\.\d{2}'\);$/)
  })

  it('usa a tabela e as colunas escolhidas, e tira as que ficam em branco', () => {
    const columns = { codigo: 'c_codigo', ncm: ' c_codncm ', unidade: '', preco: ' ' }
    const options: Partial<TestDataOptions> = {
      kind: 'product',
      amount: 1,
      format: 'insert',
      targets: { product: { table: 'a_produt', columns } },
    }
    const { text, columns: names } = generate(options)
    expect(text).toMatch(/^INSERT INTO a_produt \(c_codigo, descricao, c_codncm\) VALUES \('\d{5}', '[^']+', '\d{8}'\);$/)
    expect(names).toEqual(['codigo', 'descricao', 'ean', 'ncm', 'unidade', 'preco', 'grupo'])
    // A lista para o Excel e os outros tipos continuam com os nomes padrão.
    expect(generate({ ...options, format: 'table' }).text).toMatch(/^codigo\tdescricao\tean\tncm\tunidade\tpreco\tgrupo\n/)
    // O grupo só entra no INSERT quando ganha um nome.
    const withGroup = { product: { table: 'a_produt', columns: { ...columns, grupo: 'c_grupo' } } }
    expect(generate({ ...options, targets: withGroup }).text).toMatch(
      /^INSERT INTO a_produt \(c_codigo, descricao, c_codncm, c_grupo\)/,
    )
    expect(generate({ ...options, kind: 'ncm' }).text).toMatch(/^INSERT INTO tabela_teste \(ncm, descricao\)/)
    const empty = { ncm: '', descricao: '' }
    expect(generate({ ...options, kind: 'ncm', targets: { ncm: { table: 't', columns: empty } } }).text).toBe('')
  })

  it('copia uma coluna só, sem o cabeçalho', () => {
    const { data } = generate({ kind: 'product', amount: 3 })
    const codes = columnText(data, 'codigo').split('\n')
    expect(codes).toHaveLength(3)
    expect(codes.every((code) => /^\d{5}$/.test(code))).toBe(true)
  })

  it('recupera as colunas salvas e ignora o que não serve', () => {
    const saved = { product: { table: 'a_produt', columns: { codigo: 'c_codigo', ncm: 5 } }, person: 'x', outro: {} }
    expect(parseInsertTargets(saved)).toEqual({ product: { table: 'a_produt', columns: { codigo: 'c_codigo' } } })
    expect(parseInsertTargets(null)).toEqual({})
  })

  it('gera NCMs diferentes, com ou sem pontos', () => {
    const { text, rows } = generate({ kind: 'ncm', amount: 1000 })
    expect(rows).toBe(NCMS.length)
    expect(new Set(text.split('\n')).size).toBe(NCMS.length + 1)
    const tools = generate({ kind: 'ncm', amount: 1000, group: 'Ferramentas e ferragens' })
    expect(tools.rows).toBe(NCMS.filter(({ group }) => group === 'Ferramentas e ferragens').length)
    expect(tools.text.split('\n')[0]).toBe('ncm\tdescricao\tgrupo')
    expect(generate({ kind: 'ncm', amount: 1, ncmDots: true }).text).toMatch(/\n\d{4}\.\d{2}\.\d{2}\t/)
  })
})

describe('Limpar texto', () => {
  const clean = (text: string, options: Partial<CleanOptions> = {}) => cleanText(text, { ...DEFAULT_CLEAN_OPTIONS, ...options })

  it('arruma espaços, acentos e maiúsculas', () => {
    expect(clean('  João   da Silva \n\n AÇÚCAR').text).toBe('João da Silva\nAÇÚCAR')
    expect(clean('  a  b ', { trim: false }).text).toBe('  a  b ')
    expect(clean('Pão de Açúcar', { accents: true, letterCase: 'upper' }).text).toBe('PAO DE ACUCAR')
    expect(clean("MARIA DAS DORES E D'ÁVILA", { letterCase: 'title' }).text).toBe("Maria das Dores e D'Ávila")
  })

  it('trata listas', () => {
    expect(clean('b\na\nb', { dedupe: true, sort: true, lineBreaks: 'comma' }).text).toBe('a, b')
    expect(clean('10\n9\n100', { sort: true }).text).toBe('9\n10\n100')
    expect(clean('CEP 01310-100\nsem', { onlyNumbers: true }).text).toBe('01310100')
  })

  it('aponta o que não cabe no campo', () => {
    const { longLines, stats, issues } = clean('abc\nabcdef\nação', { maxLength: 4 })
    expect(longLines).toEqual([2])
    expect(stats).toEqual(['13 caracteres', '3 palavras', '3 linhas', 'maior linha: 6'])
    expect(issues[0].level).toBe('warning')
    expect(clean('ã', { maxLength: 1 }).longLines).toEqual([])
  })
})

describe('Codificar e decodificar', () => {
  const bytes = (text: string) => new TextEncoder().encode(text)

  it('calcula os mesmos hashes do Node', () => {
    for (const length of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 1000]) {
      const text = 'ação€ '.repeat(length).slice(0, length)
      const expected = (name: string) => createHash(name).update(text).digest('hex')
      expect([md5(bytes(text)), sha1(bytes(text)), sha256(bytes(text))]).toEqual([
        expected('md5'),
        expected('sha1'),
        expected('sha256'),
      ])
    }
  })

  it('vai e volta do Base64', async () => {
    const text = 'Olá, 5 € 😀\n<nfe/>'.repeat(3000)
    const encoded = await convertText(text, 'base64-encode')
    expect(encoded.text).toBe(Buffer.from(text).toString('base64'))
    expect((await convertText(encoded.text, 'base64-decode')).text).toBe(text)
    const inUrl = Buffer.from('??>>ã').toString('base64url')
    expect((await convertText(`data:text/plain;base64,${inUrl}`, 'base64-decode')).text).toBe('??>>ã')
    expect((await convertText(Buffer.from('ação', 'latin1').toString('base64'), 'base64-decode')).text).toBe('ação')
  })

  it('abre o docZip da SEFAZ e reconhece arquivos', async () => {
    const zipped = gzipSync('<nfeProc/>').toString('base64')
    expect(await convertText(zipped, 'base64-decode')).toMatchObject({ text: '<nfeProc/>' })
    expect((await convertText(zipped.slice(0, 20), 'base64-decode')).issues[0].level).toBe('error')
    const pdf = await convertText(Buffer.from('%PDF-1.4 x').toString('base64'), 'base64-decode')
    expect(pdf).toMatchObject({ text: '', file: { extension: 'pdf' } })
    expect((await convertText('AAEC', 'base64-decode')).file?.extension).toBe('bin')
  })

  it('explica um Base64 errado', async () => {
    expect((await convertText('abc$', 'base64-decode')).issues[0].message).toContain('"$"')
    expect((await convertText('abcde', 'base64-decode')).issues[0].message).toContain('incompleto')
  })

  it('codifica e decodifica URL', async () => {
    expect((await convertText('São Paulo & 10%', 'url-encode')).text).toBe('S%C3%A3o%20Paulo%20%26%2010%25')
    expect(await convertText('S%C3%A3o+Paulo\n10%', 'url-decode')).toMatchObject({
      text: 'São Paulo\n10%',
      issues: [{ level: 'error', lines: [2] }, { level: 'info' }],
    })
    expect((await convertText('x\ud83d', 'url-encode')).text).toBe('x%EF%BF%BD')
  })

  it('avisa da quebra de linha no fim do hash', async () => {
    expect((await convertText('a\n', 'md5')).issues[0].level).toBe('warning')
    expect(await convertText('a', 'md5')).toEqual({ text: '0cc175b9c0f1b6a831c399e269772661', issues: [] })
  })

  it('confere se um texto gera o hash informado', async () => {
    // Hash do próprio 'a', em MD5, SHA-1 e SHA-256.
    const md5 = '0cc175b9c0f1b6a831c399e269772661'
    const sha1 = '86f7e437faa5a7fce15d1ddcb9eaeaea377667b8'
    const sha256 = 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb'
    // Mostra os três hashes do texto, mesmo sem nada a conferir.
    const todos = await convertText('a', 'hash-check')
    expect(todos.text).toContain(md5)
    expect(todos.text).toContain(sha256)
    expect(todos.issues[0].level).toBe('info')
    // Reconhece cada hash pelo tamanho e confirma quando bate, ignorando espaços e maiúsculas.
    expect((await convertText('a', 'hash-check', md5)).issues[0]).toMatchObject({ level: 'success' })
    expect((await convertText('a', 'hash-check', ` ${sha1.toUpperCase()} `)).issues[0]).toMatchObject({ level: 'success' })
    expect((await convertText('a', 'hash-check', sha256)).issues[0].message).toContain('SHA-256')
    // Avisa quando não bate e quando o hash está malformado.
    expect((await convertText('b', 'hash-check', md5)).issues[0]).toMatchObject({ level: 'warning' })
    expect((await convertText('a', 'hash-check', 'xyz')).issues[0]).toMatchObject({ level: 'error' })
    expect((await convertText('a', 'hash-check', md5.replace('0', 'z'))).issues[0].message).toContain('hexadecimais')
  })
})

describe('Calcular datas', () => {
  const date = (text: string) => parseDate(text)!

  it('conta os dias entre datas', () => {
    // 17/12/2026 é uma quinta-feira.
    expect(dateDifference(date('2026-12-17'), date('2026-12-21'))).toEqual({ days: 4, weekdays: 2 })
    expect(dateDifference(date('2026-12-21'), date('2026-12-17'))).toEqual({ days: 4, weekdays: 2 })
    expect(dateDifference(date('2026-12-17'), date('2026-12-17'))).toEqual({ days: 0, weekdays: 0 })
    expect(dateDifference(date('2024-01-01'), date('2025-01-01')).days).toBe(366)
  })

  it('soma e subtrai, e as duas contas combinam', () => {
    const add = (text: string, amount: number, unit: 'days' | 'weekdays' | 'months') => toIso(addToDate(date(text), amount, unit))
    expect(add('2026-12-17', 30, 'days')).toBe('2027-01-16')
    expect(add('2026-12-18', 1, 'weekdays')).toBe('2026-12-21')
    expect(add('2026-12-21', -1, 'weekdays')).toBe('2026-12-18')
    expect(add('2026-01-31', 1, 'months')).toBe('2026-02-28')
    expect(add('2024-03-31', -1, 'months')).toBe('2024-02-29')
    expect(add('2026-12-17', 2, 'months')).toBe('2027-02-17')
    for (let i = 1; i < 60; i++) {
      const start = date('2026-12-17')
      expect(dateDifference(start, addToDate(start, i, 'weekdays')).weekdays).toBe(i)
    }
  })

  it('recusa datas que não existem', () => {
    expect(parseDate('2026-02-30')).toBeNull()
    expect(parseDate('')).toBeNull()
    expect(today(new Date(2026, 11, 17, 23, 30))).toBe('2026-12-17')
  })
})
