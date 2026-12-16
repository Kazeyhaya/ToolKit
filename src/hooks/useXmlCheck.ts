import { useEffect, useMemo, useState } from 'react'
import { buildReport, readXml, type XmlReading, type XmlReport, type XmlResult } from '../core/xml/checkXml'
import type { SchemaError } from '../core/xml/nfeSchema'

interface SchemaCheck {
  /** Leitura que foi conferida: se mudou, o resultado é antigo. */
  reading: XmlReading
  /** null quando o validador não pôde ser carregado. */
  errors: SchemaError[] | null
}

export type XmlCheck =
  | { status: 'empty' }
  | { status: 'malformed'; result: Extract<XmlResult, { ok: false }> }
  | { status: 'checking' | 'failed'; reading: XmlReading }
  | { status: 'done'; reading: XmlReading; report: XmlReport }

/** Formata na hora e confere em seguida: o validador de esquema só é baixado quando há um XML. */
export function useXmlCheck(source: string, indent: string, checkRules: boolean): XmlCheck {
  const result = useMemo(() => (source.trim() ? readXml(source, indent) : null), [source, indent])
  const reading = result?.ok ? result.reading : null
  const [check, setCheck] = useState<SchemaCheck | null>(null)

  useEffect(() => {
    if (!reading) return
    let isCurrent = true
    import('../core/xml/nfeSchema')
      .then(({ validateXml }) => isCurrent && validateXml(reading.formatted.text, reading.hasSchema))
      .catch((error: unknown) => {
        console.error(error)
        return null
      })
      .then((errors) => {
        if (isCurrent && errors !== false) setCheck({ reading, errors })
      })
    return () => {
      isCurrent = false
    }
  }, [reading])

  return useMemo(() => {
    if (!result) return { status: 'empty' }
    if (!result.ok) return { status: 'malformed', result }
    if (check?.reading !== result.reading) return { status: 'checking', reading: result.reading }
    if (!check.errors) return { status: 'failed', reading: result.reading }
    return { status: 'done', reading: result.reading, report: buildReport(result.reading, check.errors, checkRules) }
  }, [result, check, checkRules])
}
