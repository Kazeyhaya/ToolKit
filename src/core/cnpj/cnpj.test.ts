import { afterEach, describe, expect, it, vi } from 'vitest'
import { findCnpj, formatCnpj, readCnpj } from './cnpj'
import { companyToText, toCompany, type ApiEstablishment } from './company'
import { fetchCompany } from './lookup'

const TAX_ID = '11444777000161'

const FULL: ApiEstablishment = {
  taxId: TAX_ID,
  updatedAt: '2026-12-16T18:49:24.000Z',
  incorporationDate: '2001-01-31',
  tradeName: 'Loja Exemplo',
  type: { code: 'HEAD', label: 'Matriz' },
  status: { code: 'ACTIVE', label: 'Ativa' },
  statusDate: '2005-11-03',
  company: {
    legalName: 'EMPRESA EXEMPLO LTDA',
    shareCapital: 1234.5,
    legalNature: { code: '2062', label: 'Sociedade Empresária Limitada' },
    size: { code: 'MICRO', label: 'Microempresa' },
    partners: [
      {
        person: { legalName: 'Fulano de Tal', taxId: '***123456**' },
        role: { code: '49', label: 'Sócio-Administrador' },
        admissionDate: '2001-01-31',
      },
    ],
  },
  address: {
    street: 'Rua Um',
    number: '10',
    details: null,
    district: 'Centro',
    city: 'São Paulo',
    state: 'SP',
    postalCode: '01452922',
    municipality: '3550308',
  },
  phones: [{ number: '+5511971564144' }, { number: '+551130974322' }, { number: '08001234567' }],
  emails: [],
  primaryActivity: { code: '4753900', label: 'Comércio de eletrodomésticos' },
  secondaryActivities: [{ code: '0600001', label: 'Extração de petróleo' }],
}

describe('leitura do CNPJ', () => {
  it('aceita com e sem pontuação, no meio de um texto, com letras e sem os zeros do começo', () => {
    for (const text of [TAX_ID, '11.444.777/0001-61', ' 11 444 777 0001 61 ', 'CNPJ: 11.444.777/0001-61 (matriz)']) {
      expect(readCnpj(text)).toEqual({ ok: true, taxId: TAX_ID })
    }
    expect(readCnpj('12.abc.345/01de-35')).toEqual({ ok: true, taxId: '12ABC34501DE35' })
    expect(readCnpj('6990590000123')).toEqual({ ok: true, taxId: '06990590000123' })
  })

  it('só reconhece sozinho o CNPJ completo e válido', () => {
    expect(findCnpj('1144477700016')).toBeNull()
    expect(findCnpj('6990590000123')).toBeNull()
    expect(findCnpj('11444777000162')).toBeNull()
    expect(findCnpj(`35${TAX_ID}${TAX_ID}${TAX_ID}`)).toBeNull()
  })

  it('explica o que está errado', () => {
    const message = (text: string) => {
      const reading = readCnpj(text)
      return reading.ok ? '' : reading.message
    }
    expect(message(' ')).toContain('Digite')
    expect(message('529.982.247-25')).toContain('CPF')
    expect(message('11.444.777/0001')).toContain('há 12 caracteres')
    expect(message('11.444.777/0001-62')).toContain('não conferem')
  })

  it('formata', () => expect(formatCnpj(TAX_ID)).toBe('11.444.777/0001-61'))
})

describe('dados da empresa', () => {
  const fieldsOf = (data: ApiEstablishment, id: string) =>
    toCompany(data).sections.find((section) => section.id === id)!.fields

  it('formata datas, dinheiro, CEP, telefones e CNAE', () => {
    expect(fieldsOf(FULL, 'register').map(({ value }) => value)).toEqual([
      'Loja Exemplo',
      TAX_ID,
      '31/01/2001',
      '03/11/2005',
      'Microempresa',
      'Sociedade Empresária Limitada',
      'R$ 1.234,50',
    ])
    expect(fieldsOf(FULL, 'address')[0].value).toBe('01452-922')
    expect(fieldsOf(FULL, 'contact').map(({ value }) => value)).toEqual([
      '(11) 97156-4144',
      '(11) 3097-4322',
      '08001234567',
      '',
    ])
    expect(fieldsOf(FULL, 'activities').map(({ label }) => label)).toEqual(['4753-9/00', '0600-0/01'])
  })

  it('avisa empresa baixada e situação especial', () => {
    expect(toCompany(FULL).alerts).toEqual([])
    const { statusLevel, alerts } = toCompany({
      ...FULL,
      status: { code: 'CLOSED', label: 'Baixada' },
      statusDate: '2014-07-31',
      statusReason: { code: '02', label: 'Incorporação' },
      specialStatus: { code: '418', label: 'Início de Recuperação Judicial' },
      specialStatusDate: '2026-10-21',
    })
    expect(statusLevel).toBe('error')
    expect(alerts).toEqual([
      {
        level: 'error',
        message: 'A situação na Receita Federal é "Baixada" desde 31/07/2014. Motivo: Incorporação.',
      },
      { level: 'warning', message: 'Situação especial: Início de Recuperação Judicial em 21/10/2026.' },
    ])
  })

  it('funciona só com o CNPJ e a razão social', () => {
    const company = toCompany({ taxId: TAX_ID, company: { legalName: 'SÓ O NOME' } })
    expect(company.alerts).toEqual([])
    expect(companyToText(company)).toBe(
      'Razão social: SÓ O NOME\nCNPJ: 11.444.777/0001-61\nSituação: Situação não informada\n\nCADASTRO\nCNPJ sem pontuação: 11444777000161',
    )
  })

  it('copia tudo em texto, sem os campos vazios', () => {
    const text = companyToText(toCompany(FULL))
    expect(text).toContain('CNPJ: 11.444.777/0001-61 (Matriz)\nSituação: Ativa\n\nCADASTRO\n')
    expect(text).toContain('Sócio-Administrador: Fulano de Tal (***123456**, desde 31/01/2001)')
    expect(text).toContain('4753-9/00: Comércio de eletrodomésticos (Principal)')
    expect(text).not.toMatch(/Complemento|E-mail/)
  })
})

describe('consulta', () => {
  afterEach(() => vi.unstubAllGlobals())

  const answer = (status: number, body: unknown) => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
    vi.stubGlobal('fetch', request)
    return request
  }
  const search = () => fetchCompany(TAX_ID, new AbortController().signal)

  it('envia só o CNPJ', async () => {
    const request = answer(200, FULL)
    expect((await search()).name).toBe('EMPRESA EXEMPLO LTDA')
    expect(request.mock.calls[0][0]).toBe(`https://api.cnpja.com/v2/establishments/${TAX_ID}`)
  })

  it('explica cada falha', async () => {
    answer(404, {})
    await expect(search()).rejects.toThrow('Nenhuma empresa encontrada')
    answer(429, {})
    await expect(search()).rejects.toThrow('Muitas consultas')
    answer(503, {})
    await expect(search()).rejects.toThrow('erro 503')
    answer(200, { outra: 'coisa' })
    await expect(search()).rejects.toThrow('formato')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(search()).rejects.toThrow('não respondeu')
  })
})
