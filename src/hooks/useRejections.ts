import { useEffect, useState } from 'react'
import { indexRejections, type RejectionIndex, type RejectionTable } from '../core/xml/rejections'

export type RejectionLoad = { name: 'loading' } | { name: 'failed' } | { name: 'ready'; index: RejectionIndex }

/** A lista tem 150 KB: vem em um arquivo à parte, só quando a aba abre. */
let loading: Promise<RejectionIndex | null> | null = null

export function useRejections(): RejectionLoad {
  const [load, setLoad] = useState<RejectionLoad>({ name: 'loading' })
  useEffect(() => {
    let isCurrent = true
    loading ??= import('../core/xml/cstat.json')
      .then(({ default: table }) => indexRejections(table as RejectionTable))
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
