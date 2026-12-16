import { formatCnpj } from './cnpj'

/*
 * Resposta da CNPJá (GET /v2/establishments/:cnpj) transformada no que a tela mostra.
 * Só o CNPJ e a razão social são garantidos; o resto pode faltar.
 */

interface Coded {
  code: string
  label: string
}

export interface ApiEstablishment {
  taxId: string
  updatedAt?: string | null
  incorporationDate?: string | null
  tradeName?: string | null
  type?: Coded | null
  status?: Coded | null
  statusDate?: string | null
  statusReason?: Coded | null
  specialStatus?: Coded | null
  specialStatusDate?: string | null
  company: {
    legalName: string
    shareCapital?: number | null
    legalNature?: Coded | null
    size?: Coded | null
    partners?: ApiPartner[] | null
  }
  address?: {
    street?: string | null
    number?: string | null
    details?: string | null
    district?: string | null
    city?: string | null
    state?: string | null
    postalCode?: string | null
    municipality?: string | null
  } | null
  phones?: { number: string }[] | null
  emails?: { address: string }[] | null
  primaryActivity?: Coded | null
  secondaryActivities?: Coded[] | null
}

interface ApiPartner {
  person: { legalName: string; taxId?: string | null }
  role?: Coded | null
  admissionDate?: string | null
}

/** Linha de uma seção. Valor vazio aparece como "Não informado" e não é copiado. */
export interface CompanyField {
  label: string
  value: string
  /** Complemento em texto menor, que não entra na cópia do campo. */
  detail?: string
  /** O que o botão copia é o rótulo, como no código do CNAE. */
  copiesLabel?: boolean
}

export interface CompanySection {
  id: 'register' | 'address' | 'contact' | 'partners' | 'activities'
  title: string
  /** Quantidade ao lado do título, nas seções que são listas. */
  count?: number
  fields: CompanyField[]
}

export interface Company {
  taxId: string
  formattedTaxId: string
  name: string
  /** "Matriz" ou "Filial". */
  type: string
  status: string
  statusLevel: 'success' | 'warning' | 'error'
  /** O que quem atende precisa saber antes de usar o cadastro. */
  alerts: { level: 'error' | 'warning'; message: string }[]
  /** Endereço em uma linha, para o mapa. */
  mapQuery: string
  updatedAt: string
  sections: CompanySection[]
}

/** "2014-07-31" → "31/07/2014". Sem passar por Date, que mudaria o dia conforme o fuso. */
function formatDate(date?: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? '')
  return match ? `${match[3]}/${match[2]}/${match[1]}` : ''
}

// O espaço do Intl é invisível e atrapalharia quem cola o valor em outro sistema.
const formatMoney = (value?: number | null) =>
  value == null ? '' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ')

/** "+5511971564144" → "(11) 97156-4144". Números de outro formato ficam como vieram. */
const formatPhone = (number: string) => number.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')

const formatZip = (zip?: string | null) => (zip ?? '').replace(/^(\d{5})(\d{3})$/, '$1-$2')
const formatActivity = (code: string) => code.replace(/^(\d{4})(\d)(\d{2})$/, '$1-$2/$3')

const onDate = (date?: string | null) => (formatDate(date) ? ` em ${formatDate(date)}` : '')

/** Uma linha por item; sem itens, uma linha vazia para mostrar que não há. */
const listFields = (label: string, values: string[]): CompanyField[] =>
  (values.length ? values : ['']).map((value) => ({ label, value }))

export function toCompany(data: ApiEstablishment): Company {
  const { company, address, status, statusReason, specialStatus } = data
  const isActive = status?.code === 'ACTIVE'
  const partners = company.partners ?? []
  const activities = [
    ...(data.primaryActivity ? [{ ...data.primaryActivity, detail: 'Principal' }] : []),
    ...(data.secondaryActivities ?? []).map((activity) => ({ ...activity, detail: undefined })),
  ]

  const alerts: Company['alerts'] = []
  if (status && !isActive) {
    const reason = statusReason ? ` Motivo: ${statusReason.label}.` : ''
    alerts.push({
      level: 'error',
      message: `A situação na Receita Federal é "${status.label}"${onDate(data.statusDate).replace(' em ', ' desde ')}.${reason}`,
    })
  }
  if (specialStatus) {
    alerts.push({
      level: 'warning',
      message: `Situação especial: ${specialStatus.label}${onDate(data.specialStatusDate)}.`,
    })
  }

  return {
    taxId: data.taxId,
    formattedTaxId: formatCnpj(data.taxId),
    name: company.legalName,
    type: data.type?.label ?? '',
    status: status?.label ?? 'Situação não informada',
    statusLevel: isActive ? 'success' : status ? 'error' : 'warning',
    alerts,
    mapQuery: [address?.street, address?.number, address?.city, address?.state, formatZip(address?.postalCode)]
      .filter(Boolean)
      .join(', '),
    updatedAt: data.updatedAt ?? '',
    sections: [
      {
        id: 'register',
        title: 'Cadastro',
        fields: [
          { label: 'Nome fantasia', value: data.tradeName ?? '' },
          { label: 'CNPJ sem pontuação', value: data.taxId },
          { label: 'Abertura', value: formatDate(data.incorporationDate) },
          { label: 'Situação desde', value: formatDate(data.statusDate) },
          { label: 'Porte', value: company.size?.label ?? '' },
          { label: 'Natureza jurídica', value: company.legalNature?.label ?? '' },
          { label: 'Capital social', value: formatMoney(company.shareCapital) },
        ],
      },
      {
        id: 'address',
        title: 'Endereço',
        fields: [
          { label: 'CEP', value: formatZip(address?.postalCode) },
          { label: 'Logradouro', value: address?.street ?? '' },
          { label: 'Número', value: address?.number ?? '' },
          { label: 'Complemento', value: address?.details ?? '' },
          { label: 'Bairro', value: address?.district ?? '' },
          { label: 'Município', value: address?.city ?? '' },
          { label: 'UF', value: address?.state ?? '' },
          { label: 'Código IBGE', value: address?.municipality ?? '' },
        ],
      },
      {
        id: 'contact',
        title: 'Contato',
        fields: [
          ...listFields('Telefone', (data.phones ?? []).map(({ number }) => formatPhone(number))),
          ...listFields('E-mail', (data.emails ?? []).map((email) => email.address)),
        ],
      },
      {
        id: 'partners',
        title: 'Sócios e administradores',
        count: partners.length,
        fields: partners.map(({ person, role, admissionDate }) => ({
          label: role?.label ?? 'Sócio',
          value: person.legalName,
          detail: [person.taxId, admissionDate && `desde ${formatDate(admissionDate)}`].filter(Boolean).join(', '),
        })),
      },
      {
        id: 'activities',
        title: 'Atividades (CNAE)',
        count: activities.length,
        fields: activities.map(({ code, label, detail }) => ({
          label: formatActivity(code),
          value: label,
          detail,
          copiesLabel: true,
        })),
      },
    ],
  }
}

/** Todos os dados em texto, uma linha por campo, para colar em um chamado ou cadastro. */
export function companyToText(company: Company): string {
  const line = ({ label, value, detail }: CompanyField) => `${label}: ${value}${detail ? ` (${detail})` : ''}`
  const head = [
    { label: 'Razão social', value: company.name },
    { label: 'CNPJ', value: company.formattedTaxId, detail: company.type },
    { label: 'Situação', value: company.status },
  ]
  const blocks = company.sections.map(({ title, fields }) => {
    const filled = fields.filter(({ value }) => value)
    return filled.length ? [title.toUpperCase(), ...filled.map(line)].join('\n') : ''
  })
  const alerts = company.alerts.map(({ message }) => message)
  return [[...head.map(line), ...alerts].join('\n'), ...blocks.filter(Boolean)].join('\n\n')
}
