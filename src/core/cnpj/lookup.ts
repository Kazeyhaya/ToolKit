import { toCompany, type ApiEstablishment, type Company } from './company'

/*
 * Consulta pública da CNPJá, sem chave: até 5 consultas por segundo em cada IP.
 * Simples Nacional, inscrição estadual e Suframa (parâmetro "expand") exigem uma chave paga.
 * Documentação: https://cnpja.com/docs/api/public-access
 */
const ENDPOINT = 'https://api.cnpja.com/v2/establishments/'
const TIMEOUT_MS = 20_000

/** Falha já explicada em português, pronta para a tela. */
export class LookupError extends Error {}

function explainStatus(status: number): string {
  if (status === 404) {
    return 'Nenhuma empresa encontrada com este CNPJ. Se ela foi aberta há poucos dias, pode ainda não constar na base da CNPJá.'
  }
  if (status === 400) return 'A CNPJá não aceitou este CNPJ. Confira o número.'
  if (status === 429) return 'Muitas consultas seguidas. Espere alguns segundos e tente de novo.'
  return `A CNPJá não conseguiu responder agora (erro ${status}). Tente de novo em instantes.`
}

const isEstablishment = (data: unknown): data is ApiEstablishment => {
  const { taxId, company } = (data ?? {}) as Partial<ApiEstablishment>
  return typeof taxId === 'string' && typeof company?.legalName === 'string'
}

/** Busca a empresa. Só o CNPJ é enviado. */
export async function fetchCompany(taxId: string, signal: AbortSignal): Promise<Company> {
  let response: Response
  let data: unknown
  try {
    response = await fetch(ENDPOINT + taxId, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      referrerPolicy: 'no-referrer',
    })
    data = response.ok ? await response.json() : null
  } catch (cause) {
    throw new LookupError('A CNPJá não respondeu. Confira a internet e tente de novo.', { cause })
  }
  if (!response.ok) throw new LookupError(explainStatus(response.status))
  if (!isEstablishment(data)) throw new LookupError('A CNPJá respondeu em um formato que o sistema não reconhece.')
  return toCompany(data)
}
