import { useState, type FormEvent } from 'react'
import { findPreset, isPresetActive, removePreset, savePreset, type Preset } from '../../core/presets'
import type { UpdateSettings } from '../../core/settings'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import styles from './PresetsGroup.module.css'

interface PresetsGroupProps {
  presets: Preset[]
  options: UpdateSettings
  onPresetsChange: (presets: Preset[]) => void
  onLoad: (changes: Partial<UpdateSettings>) => void
}

/** Destinos de UPDATE guardados com nome. Clicar em um deles preenche os campos. */
export function PresetsGroup({ presets, options, onPresetsChange, onLoad }: PresetsGroupProps) {
  const [name, setName] = useState('')
  const exists = Boolean(findPreset(presets, name))

  const handleSave = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    onPresetsChange(savePreset(presets, name, options))
    setName('')
  }

  return (
    <section className={styles.presets} aria-label="Presets">
      <h3 className={styles.title}>Presets</h3>
      {presets.length > 0 ? (
        <ul className={styles.list}>
          {presets.map((preset) => (
            <PresetItem
              key={preset.name}
              preset={preset}
              isActive={isPresetActive(preset, options)}
              onLoad={() => onLoad(preset.values)}
              onRemove={() => onPresetsChange(removePreset(presets, preset.name))}
            />
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>
          Preencha o destino abaixo e salve com um nome para reutilizar tabela, campos, SET, WHERE e tipo do valor.
        </p>
      )}
      <form className={styles.form} onSubmit={handleSave}>
        <TextField label="Nome do preset" placeholder="ex.: Descrição do produto" value={name} onChange={setName} />
        <Button type="submit" variant="outline" disabled={!name.trim()}>
          {exists ? 'Atualizar' : 'Salvar'}
        </Button>
      </form>
    </section>
  )
}

interface PresetItemProps {
  preset: Preset
  isActive: boolean
  onLoad: () => void
  onRemove: () => void
}

function PresetItem({ preset, isActive, onLoad, onRemove }: PresetItemProps) {
  // Excluir não tem volta: o primeiro clique só pede a confirmação.
  const [isConfirming, setConfirming] = useState(false)
  const { source, table, ncmField, valueField } = preset.values
  const field = source === 'ncm' ? ncmField : valueField
  return (
    <li className={styles.item}>
      <button type="button" className={styles.load} aria-pressed={isActive} title="Carregar preset" onClick={onLoad}>
        <span className={styles.name}>{preset.name}</span>
        <span className={styles.target}>{field ? `${table}.${field}` : table}</span>
      </button>
      {isConfirming ? (
        <Button autoFocus className={styles.confirm} onBlur={() => setConfirming(false)} onClick={onRemove}>
          Excluir?
        </Button>
      ) : (
        <Button
          icon="trash"
          iconOnly
          aria-label={`Excluir o preset ${preset.name}`}
          title="Excluir"
          onClick={() => setConfirming(true)}
        />
      )}
    </li>
  )
}
