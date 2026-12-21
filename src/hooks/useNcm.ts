import { useEffect, useState } from 'react'
import { indexNcm, type NcmIndex, type NcmTable } from '../core/ncm/ncm'

export type NcmLoad = { name: 'loading' } | { name: 'failed' } | { name: 'ready'; index: NcmIndex }

/** A tabela tem 900 KB: só é baixada quando a ferramenta abre, e uma vez só. */
let loading: Promise<NcmIndex | null> | null = null

const isTable = (value: unknown): value is NcmTable =>
  typeof (value as NcmTable | null)?.date === 'string' && Array.isArray((value as NcmTable).items)

export function useNcm(): NcmLoad {
  const [load, setLoad] = useState<NcmLoad>({ name: 'loading' })
  useEffect(() => {
    let isCurrent = true
    loading ??= fetch(new URL('ncm.json', document.baseURI))
      .then(async (response) => {
        const table: unknown = response.ok ? await response.json() : null
        return isTable(table) ? indexNcm(table) : null
      })
      .catch(() => null)
    void loading.then((index) => {
      if (!index) loading = null
      if (isCurrent) setLoad(index ? { name: 'ready', index } : { name: 'failed' })
    })
    return () => {
      isCurrent = false
    }
  }, [])
  return load
}
