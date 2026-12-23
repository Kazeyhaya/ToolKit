import { describe, expect, it } from 'vitest'
import { cleanNcm, formatRate, onlyDigits, padCode, parseNumber } from './values'

describe('parseNumber', () => {
  it('lê vírgula decimal e ponto de milhar', () => {
    expect(parseNumber('10,50')).toBe(10.5)
    expect(parseNumber('1.234,56')).toBe(1234.56)
    expect(parseNumber('22.5')).toBe(22.5)
  })

  it('ignora % e espaços', () => {
    expect(parseNumber(' 0,9 % ')).toBe(0.9)
  })

  it('devolve null quando não há número', () => {
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('isento')).toBeNull()
  })
})

describe('cleanNcm', () => {
  it('completa o NCM de 7 dígitos com zero à esquerda', () => {
    expect(cleanNcm('8703090')).toBe('08703090')
  })

  it('tira a pontuação e mantém os 8 dígitos', () => {
    expect(cleanNcm('8708.30.90')).toBe('87083090')
  })
})

describe('padCode / onlyDigits', () => {
  it('completa com zeros à esquerda sem cortar o maior', () => {
    expect(padCode('389', 5)).toBe('00389')
    expect(padCode('123456', 5)).toBe('123456')
  })

  it('onlyDigits preserva zeros à esquerda', () => {
    expect(onlyDigits('00389')).toBe('00389')
  })
})

describe('formatRate', () => {
  it('escreve 4 casas decimais', () => {
    expect(formatRate(0.9)).toBe('0.9000')
    expect(formatRate(0.1)).toBe('0.1000')
  })

  it('vazio quando não há número', () => {
    expect(formatRate(null)).toBe('')
  })
})
