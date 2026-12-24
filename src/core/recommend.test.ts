import { describe, expect, it } from 'vitest'
import { recommendTools, tokenize, type ToolEntry } from './recommend'

const CATALOG: ToolEntry[] = [
  {
    mode: 'csv',
    label: 'Formatar CSV',
    description: 'Confere o CSV e converte em planilha do Excel (.xlsx) ou JSON.',
    when: 'O DBeaver só exportou em CSV e você quer uma planilha.',
    needs: ['Transformar um CSV do DBeaver em planilha', 'Arrumar um CSV que não importa'],
    keywords: ['csv', 'planilha', 'xlsx', 'separador'],
  },
  {
    mode: 'documents',
    label: 'Validar documentos',
    description: 'Confere uma lista de CPF, CNPJ, Inscrição Estadual ou código de barras.',
    when: 'Você quer achar CPF, CNPJ ou código de barras errado.',
    needs: ['Achar CPF ou CNPJ errado'],
    keywords: ['cpf', 'cnpj', 'documento', 'digito verificador', 'ean'],
  },
  {
    mode: 'taxes',
    label: 'Calcular impostos',
    description: 'Calcula os impostos de um item em 2026 e 2027.',
    when: 'Você quer conferir os impostos de um item.',
    needs: ['Conferir o ICMS, a ST ou o IBS e a CBS de um item'],
    keywords: ['imposto', 'icms', 'ibs', 'cbs', 'reforma tributaria'],
  },
]

describe('tokenize', () => {
  it('tira acento, pontuação e palavras de ligação', () => {
    expect(tokenize('Quero arrumar um CSV que não importa')).toEqual(['arrumar', 'csv', 'nao', 'importa'])
  })
})

describe('recommendTools', () => {
  it('indica o CSV para "transformar csv em planilha"', () => {
    const result = recommendTools('transformar csv em planilha', CATALOG)
    expect(result[0].mode).toBe('csv')
  })

  it('indica os documentos para "validar cpf"', () => {
    const result = recommendTools('validar cpf', CATALOG)
    expect(result[0].mode).toBe('documents')
  })

  it('reconhece jargão das palavras-chave, como ICMS', () => {
    const result = recommendTools('calcular icms', CATALOG)
    expect(result[0].mode).toBe('taxes')
  })

  it('traz o motivo quando uma necessidade é escrita quase por inteiro', () => {
    const result = recommendTools('preciso arrumar um csv que não importa', CATALOG)
    expect(result[0].mode).toBe('csv')
    expect(result[0].reason).toBe('Arrumar um CSV que não importa')
  })

  it('não indica nada quando a busca não casa', () => {
    expect(recommendTools('xyzklmn', CATALOG)).toEqual([])
  })

  it('não indica nada para uma busca vazia', () => {
    expect(recommendTools('   ', CATALOG)).toEqual([])
  })
})
