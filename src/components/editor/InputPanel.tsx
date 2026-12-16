import type { Ref } from 'react'
import type { InputGuide } from '../../core/modes'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { CodeArea } from './CodeArea'
import { FileButton } from './FileButton'

interface InputPanelProps {
  guide: InputGuide
  value: string
  onChange: (value: string) => void
  areaRef: Ref<HTMLTextAreaElement>
}

/** Onde os dados são colados ou carregados de um arquivo. */
export function InputPanel({ guide, value, onChange, areaRef }: InputPanelProps) {
  return (
    <Panel
      title={guide.title}
      description={guide.description}
      actions={
        <>
          {!value && <Button onClick={() => onChange(guide.example)}>Usar exemplo</Button>}
          <FileButton onLoad={onChange} />
          <Button icon="clear" disabled={!value} onClick={() => onChange('')}>
            Limpar
          </Button>
        </>
      }
    >
      <CodeArea
        ref={areaRef}
        label={guide.title}
        value={value}
        placeholder={guide.placeholder ?? guide.example}
        onChange={onChange}
      />
    </Panel>
  )
}
