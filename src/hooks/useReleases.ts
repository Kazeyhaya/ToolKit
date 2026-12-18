import { useEffect, useState } from 'react'
import { parseSavedReleases, ReleasesError } from '../core/releases/releases'
import { fetchReleases } from '../core/releases/source'
import { useStored } from './useStored'

type Status = { name: 'loading' } | { name: 'done' } | { name: 'failed'; message: string }

/** Lê a planilha ao abrir a tela. Enquanto isso, ou sem internet, vale a última lista lida. */
export function useReleases() {
  const [saved, setSaved] = useStored('sqlformater:releases:v1', parseSavedReleases)
  const [status, setStatus] = useState<Status>({ name: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchReleases(controller.signal)
      .then((releases) => {
        if (controller.signal.aborted) return
        setSaved({ releases, readAt: Date.now() })
        setStatus({ name: 'done' })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (!(error instanceof ReleasesError)) console.error(error)
        const message = error instanceof ReleasesError ? error.message : 'Algo deu errado ao ler a planilha.'
        setStatus({ name: 'failed', message })
      })
    return () => controller.abort()
  }, [attempt, setSaved])

  const reload = () => {
    setStatus({ name: 'loading' })
    setAttempt((count) => count + 1)
  }
  return { saved, status, reload }
}
