import { useRef } from 'react'
import { readTextFile } from '../../utils/files'
import { Button } from '../ui/Button'

interface FileButtonProps {
  /** Tipos mostrados na janela de abrir. */
  accept?: string
  onLoad: (text: string) => void
}

/** Abre um arquivo de texto do computador. O conteúdo não sai do navegador. */
export function FileButton({ accept = '.sql,.txt,.csv,.tsv,text/plain,text/csv', onLoad }: FileButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (file) onLoad(await readTextFile(file))
    input.value = '' // permite abrir o mesmo arquivo de novo
  }

  return (
    <>
      <Button icon="upload" onClick={() => inputRef.current?.click()}>
        Abrir arquivo
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => void handleFile(event.currentTarget)}
      />
    </>
  )
}
