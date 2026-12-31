import { describe, expect, it } from 'vitest'
import {
  isDownload,
  sheetCsvUrl,
  sheetViewUrl,
  describeAge,
  filterReleases,
  isNew,
  listReleases,
  parseSavedReleases,
  readReleases,
  ReleasesError,
} from './releases'

const SHEET = [
  'Sistema,Versão,Atualizado em,Link',
  'Caixa,1.2.3,03/11/2026,https://exemplo.com/caixa.exe',
  '"Loja, nuvem",v2.0,2026-12-10,',
  ',9.9,,',
  'Boleto,,31/02/2026,\\\\servidor\\pasta',
].join('\r\n')

describe('Versões', () => {
  it('lê a planilha publicada', () => {
    expect(readReleases(SHEET)).toEqual([
      { name: 'Caixa', version: '1.2.3', date: '2026-11-03', link: 'https://exemplo.com/caixa.exe', hasBadLink: false, address: '' },
      { name: 'Loja, nuvem', version: 'v2.0', date: '2026-12-10', link: '', hasBadLink: false, address: '' },
      { name: 'Boleto', version: '', date: '', link: '', hasBadLink: true, address: '' },
    ])
    expect(readReleases('Download;VERSAO;Sistema\nhttp://a.com/;3.6;X')[0]).toMatchObject({ name: 'X', version: '3.6', link: 'http://a.com/' })
  })

  it('recusa links perigosos ou com senha', () => {
    for (const link of ['javascript:alert(1)', 'ftp://a.com/x', 'https://ana:123@a.com/x', 'a.com/x']) {
      expect(readReleases(`Sistema,Versão,Link\nX,1,${link}`)[0], link).toMatchObject({ link: '', hasBadLink: true, address: '' })
    }
  })

  it('explica quando não é uma lista de versões', () => {
    expect(() => readReleases('<!DOCTYPE html><html></html>')).toThrow('publicada na web')
    expect(() => readReleases('a,b\n1,2')).toThrow(ReleasesError)
    expect(() => readReleases('')).toThrow('Sistema e Versão')
  })

  it('marca as novas e conta os dias', () => {
    const [box, shop, ticket] = readReleases(SHEET)
    const today = '2026-12-17'
    expect([box, shop, ticket].map((release) => isNew(release, today))).toEqual([false, true, false])
    expect(isNew(shop, '2026-12-01')).toBe(false)
    expect(['2026-12-17', '2026-12-16', '2026-12-10', '2026-01-01', '2027-01-01'].map((date) => describeAge(date, today))).toEqual([
      'hoje',
      'ontem',
      'há 7 dias',
      '',
      '',
    ])
  })

  it('filtra sem acento e copia em colunas', () => {
    const releases = readReleases(SHEET)
    expect(filterReleases(releases, ' BOLÉTO').map(({ name }) => name)).toEqual(['Boleto'])
    expect(listReleases(releases)).toBe('Caixa        1.2.3\nLoja, nuvem  v2.0\nBoleto       não informada')
  })

  it('recupera a última lista e ignora o que não serve', () => {
    const releases = readReleases(SHEET)
    expect(parseSavedReleases({ releases, readAt: 5 })).toEqual({ releases, readAt: 5 })
    expect(parseSavedReleases({ releases: [{ name: 'x' }], readAt: 5 })).toBeNull()
    expect(parseSavedReleases(null)).toBeNull()
  })

  it('lê a planilha como ela está: colunas vazias no meio e Download no lugar de Link', () => {
    const sheet = 'Sistema,,Versão,,Download\nLoja,,3.1.R100,,\nCaixa,,2.8,,https://mega.nz/file/abc#chave\nNuvem,,1.6,,https://nuvem.*cliente*.empresa.com.br/'
    const [first, second, third] = readReleases(sheet)
    expect(first).toMatchObject({ name: 'Loja', version: '3.1.R100', link: '', hasBadLink: false })
    expect(second).toMatchObject({ name: 'Caixa', version: '2.8', link: 'https://mega.nz/file/abc#chave' })
    expect(third).toMatchObject({ link: '', hasBadLink: false, address: 'https://nuvem.*cliente*.empresa.com.br/' })
  })

  it('separa o que é para baixar do que abre no navegador', () => {
    expect(isDownload('https://mega.nz/file/abc#chave')).toBe(true)
    expect(isDownload('https://exemplo.com/instalador.EXE')).toBe(true)
    expect(isDownload('https://suporte.apps.empresa.com.br/')).toBe(false)
  })

  it('o link de compartilhar vira o endereço do CSV', () => {
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/abc123_x-Z/edit?usp=sharing')).toBe(
      'https://docs.google.com/spreadsheets/d/abc123_x-Z/export?format=csv',
    )
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/abc/edit#gid=42')).toBe(
      'https://docs.google.com/spreadsheets/d/abc/export?format=csv&gid=42',
    )
    const published = 'https://docs.google.com/spreadsheets/d/e/2PACX-1v/pub?output=csv'
    expect(sheetCsvUrl(published)).toBe(published)
    expect(sheetCsvUrl('')).toBe('')
  })

  it('o endereço de visualização abre a planilha no navegador', () => {
    expect(sheetViewUrl('https://docs.google.com/spreadsheets/d/abc123_x-Z/export?format=csv')).toBe(
      'https://docs.google.com/spreadsheets/d/abc123_x-Z/edit',
    )
    expect(sheetViewUrl('https://docs.google.com/spreadsheets/d/abc/edit#gid=42')).toBe(
      'https://docs.google.com/spreadsheets/d/abc/edit#gid=42',
    )
    expect(sheetViewUrl('https://docs.google.com/spreadsheets/d/e/2PACX-1v/pub?output=csv&gid=7')).toBe(
      'https://docs.google.com/spreadsheets/d/e/2PACX-1v/pubhtml#gid=7',
    )
    expect(sheetViewUrl('')).toBe('')
  })
})
