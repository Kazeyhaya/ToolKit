/** Traduz as mensagens do validador de esquema (libxml2) para o que a pessoa precisa corrigir. */

const tag = (name: string) => `<${name.replace(/\{[^}]*\}/g, '').trim()}>`

/** "{ns}cEAN, {ns}xProd" vira "<cEAN> ou <xProd>". Listas longas são resumidas. */
function tagList(text: string, limit = 6): string {
  const names = text.split(',').map(tag)
  const shown = names.slice(0, limit)
  if (names.length > limit) return `${shown.join(', ')} ou outras ${names.length - limit}`
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} ou ${shown.at(-1)}` : shown[0]
}

/** Formatos da NF-e que aparecem muito e são ilegíveis como expressão regular. */
const KNOWN_PATTERNS: Record<string, string> = {
  '[0-9A-Z]{12}[0-9]{2}': 'Use os 14 caracteres do CNPJ, sem pontos, barra ou traço.',
  '[0-9]{0}|[0-9A-Z]{12}[0-9]{2}': 'Use os 14 caracteres do CNPJ, sem pontos, barra ou traço.',
  '[0-9]{6}[0-9A-Z]{12}[0-9]{26}': 'Use os 44 caracteres da chave de acesso, sem espaços.',
  'NFe[0-9]{6}[0-9A-Z]{12}[0-9]{26}': 'Use "NFe" seguido dos 44 caracteres da chave de acesso.',
  'SEM GTIN|[0-9]{0}|[0-9]{8}|[0-9]{12,14}': 'Use SEM GTIN ou os 8, 12, 13 ou 14 números do código de barras.',
  '0|[1-9]{1}[0-9]{0,2}': 'Use um número de 0 a 999, sem zeros à esquerda.',
  '[1-9]{1}[0-9]{0,8}': 'Use um número de 1 a 999999999, sem zeros à esquerda.',
  '[1,2,3,5,6,7]{1}[0-9]{3}': 'Use os 4 números do CFOP, sem ponto.',
  '[A-Z0-9]+': 'Use só letras maiúsculas e números.',
}

/** Diz como o valor deve ser escrito. Vazio quando o formato é raro e longo demais para explicar. */
function describePattern(pattern: string): string {
  if (KNOWN_PATTERNS[pattern]) return KNOWN_PATTERNS[pattern]
  if (pattern.includes('T(20|21|22|23')) return 'Use data, hora e fuso: 2026-01-31T14:30:00-03:00.'
  if (pattern.startsWith('(((20(([02468]')) return 'Use a data como ano-mês-dia: 2026-01-31.'
  if (pattern.startsWith('[!-ÿ]')) return 'Não pode ter espaço no começo ou no fim, nem quebra de linha.'

  const decimals = /^0(?:\|0)?\\\.\[0-9\]\{(\d+)(?:,(\d+))?\}/.exec(pattern)
  if (decimals) {
    const [, first, max] = decimals
    const acceptsZero = pattern.startsWith('0|')
    const places = acceptsZero ? Number(first) : 2
    const range = max ? `de ${first} a ${max}` : places
    return `Use ponto, sem separador de milhar, e ${range} casas decimais: ${(1234.5).toFixed(places)}.${acceptsZero ? '' : ' Se o valor for zero, retire a tag.'}`
  }

  const sizes = pattern.split('|').map((part) => /^\[0-9\]\{(\d+)(?:,(\d+))?\}$/.exec(part))
  if (sizes.every((size) => size !== null)) {
    const list = sizes.map(([, min, max]) => (max ? `de ${min} a ${max}` : min)).join(' ou ')
    return `Use só números: ${list} ${list === '1' ? 'dígito' : 'dígitos'}.`
  }
  return pattern.length <= 40 ? `Formato esperado: ${pattern.replace(/\\(\W)/g, '$1')}` : ''
}

type Translation = [pattern: RegExp, translate: (...groups: string[]) => string]

const TRANSLATIONS: Translation[] = [
  [
    /^This element is not expected\. Expected is (?:one of )?\( (.*) \)\.$/s,
    (expected) => `não pode ficar aqui. Esperado neste ponto: ${tagList(expected)}.`,
  ],
  [/^This element is not expected\.$/, () => 'não pode ficar aqui.'],
  [
    /^Missing child element\(s\)\. Expected is (?:one of )?\( (.*) \)\.$/s,
    (expected) => `está incompleto. Falta ${tagList(expected)}.`,
  ],
  [/^Missing child element\(s\)\.$/, () => 'está incompleto.'],
  [
    /^\[facet 'enumeration'\] The value '(.*)' is not an element of the set \{(.*)\}\.$/s,
    (value, options) => {
      const list = options.replace(/'/g, '').split(', ')
      const shown = list.length > 12 ? `${list.slice(0, 12).join(', ')}...` : list.join(', ')
      return `tem o valor "${value}", que não é aceito. Valores possíveis: ${shown}.`
    },
  ],
  [
    /^\[facet 'pattern'\] The value '(.*)' is not accepted by the pattern '(.*)'\.$/s,
    (value, pattern) =>
      `${value ? `tem o valor "${shorten(value)}", fora do formato` : 'está vazio'}. ${describePattern(pattern)}`.trim(),
  ],
  [
    /^\[facet '(?:maxLength|minLength|length)'\] The value (?:'.*' )?has a length of '(\d+)'; this (exceeds the allowed maximum|underruns the allowed minimum|differs from the allowed) length of '(\d+)'\.$/s,
    (length, kind, limit) => {
      const limitLabel = kind.startsWith('exceeds') ? 'máximo' : kind.startsWith('underruns') ? 'mínimo' : 'exigido'
      return `tem ${length} caracteres; o ${limitLabel} é ${limit}.`
    },
  ],
  [/^The attribute '(.*)' is required but missing\.$/, (name) => `está sem o atributo ${name}.`],
  [/^The attribute '(.*)' is not allowed\.$/, (name) => `não aceita o atributo ${name}.`],
  [
    /^No matching global declaration available for the validation root\.$/,
    () => 'não é reconhecido. Confira se xmlns="http://www.portalfiscal.inf.br/nfe" está na tag principal.',
  ],
  [
    /^Character content other than whitespace is not allowed because the content type is 'element-only'\.$/,
    () => 'tem um texto solto entre as tags.',
  ],
  [/^Element content is not allowed,/, () => 'deveria ter só texto, mas tem outras tags dentro.'],
  [/^Duplicate key-sequence \['(.*)'\]/, (value) => `repete o número ${value}, que não pode se repetir.`],
  [/^'(.*)' is not a valid value of /s, (value) => `tem o valor "${shorten(value)}", que não é aceito.`],
]

const shorten = (value: string) => (value.length > 60 ? `${value.slice(0, 60)}...` : value)

export function translateSchemaMessage(original: string): string {
  const message = original.trim()
  const subject = /^Element '([^']*)'(?:, attribute '([^']*)')?: (.*)$/s.exec(message)
  if (!subject) return message
  const [, element, attribute, detail] = subject
  const where = attribute ? `O atributo ${attribute.replace(/\{[^}]*\}/g, '')} de ${tag(element)}` : tag(element)
  for (const [pattern, translate] of TRANSLATIONS) {
    const match = pattern.exec(detail)
    if (match) return `${where} ${translate(...match.slice(1))}`
  }
  return `${where}: ${detail}`
}
