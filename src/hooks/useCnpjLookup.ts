import { useRef, useState } from 'react'
import { findCnpj, formatCnpj, readCnpj } from '../core/cnpj/cnpj'
import type { Company } from '../core/cnpj/company'
import { fetchCompany, LookupError } from '../core/cnpj/lookup'

const MAX_RECENT = 6

export type CnpjLookup =
  | { status: 'idle' }
  /** O texto digitado não é um CNPJ. */
  | { status: 'invalid'; message: string }
  | { status: 'loading'; taxId: string }
  | { status: 'failed'; taxId: string; message: string }
  | { status: 'done'; company: Company }

/** Consulta de empresas. As últimas ficam só na memória, até a página ser fechada. */
export function useCnpjLookup() {
  const [text, setText] = useState('')
  const [lookup, setLookup] = useState<CnpjLookup>({ status: 'idle' })
  const [recent, setRecent] = useState<Company[]>([])
  const request = useRef<AbortController>(null)

  const show = (company: Company) => {
    setLookup({ status: 'done', company })
    setRecent((current) =>
      [company, ...current.filter(({ taxId }) => taxId !== company.taxId)].slice(0, MAX_RECENT),
    )
  }

  const search = async (source: string) => {
    request.current?.abort()
    const reading = readCnpj(source)
    if (!reading.ok) {
      setLookup({ status: 'invalid', message: reading.message })
      return
    }
    const { taxId } = reading
    setText(formatCnpj(taxId))
    const known = recent.find((company) => company.taxId === taxId)
    if (known) {
      show(known)
      return
    }

    const controller = new AbortController()
    request.current = controller
    setLookup({ status: 'loading', taxId })
    try {
      const company = await fetchCompany(taxId, controller.signal)
      if (!controller.signal.aborted) show(company)
    } catch (error) {
      if (controller.signal.aborted) return
      if (!(error instanceof LookupError)) console.error(error)
      const message = error instanceof LookupError ? error.message : 'Algo deu errado ao ler os dados da empresa.'
      setLookup({ status: 'failed', taxId, message })
    }
  }

  /** Ao completar um CNPJ válido, a consulta começa sem precisar do botão. */
  const change = (next: string) => {
    const taxId = findCnpj(next)
    if (taxId && taxId !== findCnpj(text)) {
      void search(next)
      return
    }
    setText(next)
    if (lookup.status === 'invalid') setLookup({ status: 'idle' })
  }

  const clear = () => {
    request.current?.abort()
    setText('')
    setLookup({ status: 'idle' })
  }

  return { text, lookup, recent, change, search: (source: string) => void search(source), clear }
}
