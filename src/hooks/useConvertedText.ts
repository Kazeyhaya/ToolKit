import { useEffect, useState } from 'react'
import { convertText, type Conversion, type ConvertedText } from '../core/texts/convertText'

const EMPTY: ConvertedText = { text: '', issues: [] }

/** Converte o texto colado. A descompactação do navegador é assíncrona, então só vale a última resposta. */
export function useConvertedText(text: string, conversion: Conversion): ConvertedText {
  const [done, setDone] = useState({ text, conversion, result: EMPTY })

  useEffect(() => {
    let isCurrent = true
    void convertText(text, conversion).then((result) => {
      if (isCurrent) setDone({ text, conversion, result })
    })
    return () => {
      isCurrent = false
    }
  }, [text, conversion])

  // Nunca mostra o resultado de outra operação, nem de um texto que já foi apagado.
  return text && done.conversion === conversion ? done.result : EMPTY
}
