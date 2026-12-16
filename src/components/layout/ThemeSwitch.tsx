import { useTheme } from '../../hooks/useTheme'
import { SegmentedControl } from '../ui/SegmentedControl'

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme()
  return (
    <SegmentedControl
      label="Tema"
      value={theme}
      onChange={setTheme}
      options={[
        { value: 'system', label: 'Tema do sistema', icon: 'monitor' },
        { value: 'light', label: 'Tema claro', icon: 'sun' },
        { value: 'dark', label: 'Tema escuro', icon: 'moon' },
      ]}
    />
  )
}
