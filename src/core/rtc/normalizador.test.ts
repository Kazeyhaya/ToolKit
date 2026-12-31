import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { readWorkbook } from '../spreadsheet/readWorkbook'
import { cabecalhos, detectarCabecalho, sugerirMapeamento } from './mapeamento'
import { preencherModelo } from './modelo'
import { normalizar } from './normalizador'
import { lerListasOficiais, type ListasOficiais } from './oficiais'

const MODELO = 'src/core/rtc/RTC_modelo.xlsx'
const bytesModelo = () => new Uint8Array(readFileSync(MODELO))

let oficiais: ListasOficiais

beforeAll(async () => {
  const wb = await readWorkbook(bytesModelo())
  oficiais = lerListasOficiais(wb.sheets.find((a) => a.name === 'Listas')!.rows)
})

/** Reabre o .xlsx gerado para conferir as células (tudo volta como texto). */
async function reabrir(saida: Blob) {
  return readWorkbook(new Uint8Array(await saida.arrayBuffer()))
}

function processar(linhas: unknown[][]) {
  const cab = detectarCabecalho(linhas)
  const cabs = cabecalhos(linhas, cab)
  const mapeamento = sugerirMapeamento(cabs, linhas.slice(cab + 1))
  return { mapeamento, cabs, resultado: normalizar({ linhas, primeiraLinha: 1, linhaCabecalho: cab, mapeamento, oficiais }) }
}

describe('normalizador', () => {
  it('agrupa por tributação, recupera zeros e trata redução em fração', () => {
    const linhas: unknown[][] = [
      ['Relatório de produtos'],
      [],
      ['Código', 'Produto', 'NCM', 'CST', 'cClassTrib', 'Aliq IBS', 'Aliq CBS', 'Red (%)'],
      [10, 'Dipirona', 30049099, 200, 200032, 0.1, 0.9, 0.6],
      [11, 'Paracetamol', '30049099', '200', '200032', '0,1', '0,9', '60%'],
      [12, 'Cosmético', 33049990, 0, 1, 0.1, 0.9, 0],
      [13, 'Kit diferente', 30049099, 0, 1, 0.1, 0.9, 0],
      [14, 'Sem NCM', null, 0, 1, 0.1, 0.9, 0],
      [15, 'Errado', 1012900, 0, 200034, 0.1, 0.9, 0],
      [],
    ]
    const { mapeamento, resultado } = processar(linhas)

    expect(mapeamento.ncm).toEqual({ tipo: 'coluna', coluna: 2, fracao: false })
    expect(mapeamento.cbsRed).toMatchObject({ tipo: 'coluna', coluna: 7 })
    expect(mapeamento.ibsMunAliq).toEqual({ tipo: 'fixo', valor: '0' })

    // "0,6" (fração) e "60%" (texto) viram 60; Red (%) vale para CBS e IBS
    expect(resultado.regras.map((r) => [r.id, r.cst, r.cclasstrib, r.cbsRed, r.ibsUfRed, r.ibsMunRed, r.produtos])).toEqual([
      ['R001', '200', '200032', 60, 60, 60, 2],
      ['R002', '000', '000001', 0, 0, 0, 2],
    ])
    expect(resultado.ncms.map((n) => [n.ncm, n.regra, n.divergentes])).toEqual([
      ['30049099', 'R001', 1],
      ['33049990', 'R002', 0],
    ])
    expect(resultado.excecoes).toEqual([
      { id: 'E001', descricao: 'Produtos R002 diferente do NCM', regra: 'R002', produtos: ['00013'], ncms: ['30049099'] },
    ])
    expect(resultado.erros.map((e) => e.linha)).toEqual([8, 9])
    expect(resultado.erros[1].mensagem).toContain('não pertence ao CST')
    expect(resultado.linhasLidas).toBe(6)
  })

  it('sem coluna de produto, divergência de NCM vira erro', () => {
    const { resultado } = processar([
      ['NCM', 'CST', 'cClassTrib', 'Aliquota CBS', 'Aliquota IBS'],
      ['30049099', '200', '200032', 0.9, 0.1],
      ['30049099', '000', '000001', 0.9, 0.1],
      ['30049099', '200', '200032', 0.9, 0.1],
    ])
    expect(resultado.excecoes).toEqual([])
    expect(resultado.erros).toHaveLength(1)
    expect(resultado.erros[0].mensagem).toContain('não há código de produto')
  })

  it('linhas sem NCM com CFOP na descrição viram regra por CFOP', async () => {
    const { mapeamento, resultado: r } = processar([
      [
        'DESCRIÇÃO DO PRODUTO/OPERAÇÃO',
        'NCM',
        '% DE REDUÇÃO DA ALIQUOTA (pRedAliq)',
        'CST IBS/CBS',
        'CCLASSTRIB - Código de Classificação Tributária',
        'ALIQ. CBS 2027',
        'ALIQ. IBS ESTADUAL 2027',
        'ALIQ. IBS MUNICIPAL 2027',
        'ALIQ. EFETIVA CBS 2027',
      ],
      ['Adubo', '3101.00.00', 60, 200, 200038, 8.4, 0.05, 0.05, 3.36],
      ['Extrato', '1302.19.9', 60, 200, 200038, 8.4, 0.05, 0.05, 3.36],
      ['Meios', '3002.49 3821.00.00', 60, 200, 200038, 8.4, 0.05, 0.05, 3.36],
      ['Demais produtos (CFOP 5102,6102)', '-', 0, '000', '000001', 8.4, 0.05, 0.05, 8.4],
      ['Devolução (CFOP: 1201, 1202)', '-', '-', '-', '-', '-', '-', null, '-'],
      ['Bonificações (5910, 6910)', '-', '-', '410', '410001', 0, 0, null, 0],
      ['Transferências (CFOP: 5151, 6151)', '-', '-', '410', '410002', 0, 0, null, 0],
      ['Doações (CFOP: 5910)', '-', '-', '410', '410003', 0, 0, null, 0],
      ['Perda (CFOP: 5927) - Grupo (gEstornoCred) - 07=Perda', '-', '-', '410', '410030', '-', '-', null, '-'],
    ])
    expect(mapeamento).toMatchObject({
      cbsRed: { coluna: 2 },
      ibsUfRed: { coluna: 2 },
      ibsMunRed: { coluna: 2 },
      cbsAliq: { coluna: 5 },
      ibsUfAliq: { coluna: 6 },
      ibsMunAliq: { coluna: 7 },
    })
    expect(r.ncms.map((n) => n.ncm)).toEqual(['31010000', '38210000'])
    expect(r.cfops.map((c) => [c.cfop, r.regras.find((x) => x.id === c.regra)!.cclasstrib])).toEqual([
      ['5151', '410002'],
      ['5910', '410001'],
      ['5927', '410030'],
      ['6151', '410002'],
      ['6910', '410001'],
    ])
    expect(r.erros.map((e) => e.linha)).toEqual([3, 4])
    expect(r.avisos.some((a) => a.linha === 9 && a.mensagem.includes('CFOP 5910'))).toBe(true)
    expect(r.avisos.some((a) => a.linha === 5 && a.mensagem.includes('5102'))).toBe(true)
    expect(r.avisos.some((a) => a.linha === 6 && a.mensagem.includes('1201'))).toBe(true)

    const saida = await reabrir(await preencherModelo(bytesModelo(), { ...r, lojas: ['00', '01'], tabelas: ['01'] }))
    const linhas = saida.sheets
      .find((a) => a.name === 'ICMS_CFOP')!
      .rows.slice(3)
      .filter((l) => l[2])
    expect(linhas).toHaveLength(10)
    expect(linhas[5].slice(0, 3)).toEqual(['01', '01', '5151'])
  })
})

describe('modelo com mais linhas que as 500 preparadas', () => {
  it('cria as linhas que faltam com estilo e fórmulas', async () => {
    const linhas: unknown[][] = [['Código', 'NCM', 'CST', 'cClassTrib', 'Aliq CBS', 'Aliq IBS']]
    for (let i = 0; i < 700; i++) {
      linhas.push([i + 1, String(10000000 + i), '000', '000001', 0.9, 0.1])
    }
    const { resultado } = processar(linhas)
    expect(resultado.ncms).toHaveLength(700)
    const saida = await reabrir(await preencherModelo(bytesModelo(), resultado))
    const ncm = saida.sheets.find((a) => a.name === 'NCM')!
    const ultima = ncm.rows[ncm.rows.length - 1]
    expect(ultima.slice(0, 3)).toEqual(['10000699', '1 produto(s)', 'R001'])
  })
})
