import { useRef } from 'react'
import { readTextFile } from '../../utils/files'
import { Button } from '../ui/Button'

interface FileButtonProps {
  label?: string
  variant?: 'quiet' | 'outline'
  /** Mostra só o ícone quando falta espaço. */
  compact?: boolean
  /** Tipos mostrados na janela de abrir. */
  accept?: string
  onLoad: (text: string, fileName: string) => void
}

/** Abre um arquivo de texto do computador. O conteúdo não sai do navegador. */
export function FileButton({
  label = 'Abrir arquivo',
  variant,
  compact,
  accept = '.sql,.txt,.csv,.tsv,text/plain,text/csv',
  onLoad,
}: FileButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (file) onLoad(await readTextFile(file), file.name)
    input.value = '' // permite abrir o mesmo arquivo de novo
  }

  return (
    <>
      <Button icon="upload" variant={variant} compact={compact} onClick={() => inputRef.current?.click()}>
        {label}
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
