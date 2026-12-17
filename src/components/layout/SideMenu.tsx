import { useEffect, useRef } from 'react'
import type { Mode } from '../../core/types'
import { Icon } from '../ui/Icon'
import styles from './SideMenu.module.css'
import { HELP_OPTION, TOOL_GROUPS, type ToolOption } from './tools'

export const MENU_ID = 'menu'

interface SideMenuProps {
  mode: Mode
  isCollapsed: boolean
  onModeChange: (mode: Mode) => void
  onCollapse: (isCollapsed: boolean) => void
}

/**
 * Ferramentas agrupadas por assunto. No celular o mesmo menu vira uma gaveta,
 * aberta pelo botão do cabeçalho; por isso ele é um popover.
 */
export function SideMenu({ mode, isCollapsed, onModeChange, onCollapse }: SideMenuProps) {
  const choose = (next: Mode) => {
    const menu = document.getElementById(MENU_ID)
    if (menu?.matches(':popover-open')) menu.hidePopover()
    onModeChange(next)
  }

  return (
    <nav id={MENU_ID} popover="auto" className={styles.menu} aria-label="Ferramentas">
      <p className={styles.brand}>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={32} height={32} />
        <span>ToolKit</span>
      </p>
      <div className={styles.groups}>
        {TOOL_GROUPS.map(({ title, tools }) => (
          <section key={title} aria-label={title}>
            <h2 className={styles.group}>
              <span>{title}</span>
            </h2>
            <ul>
              {tools.map((tool) => (
                <li key={tool.value}>
                  <MenuItem option={tool} isCurrent={tool.value === mode} onChoose={choose} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className={styles.help}>
        <MenuItem option={HELP_OPTION} isCurrent={mode === 'help'} onChoose={choose} />
      </div>
      <button
        type="button"
        className={styles.collapse}
        aria-expanded={!isCollapsed}
        title={isCollapsed ? 'Abrir o menu' : 'Recolher o menu'}
        onClick={() => onCollapse(!isCollapsed)}
      >
        <Icon name="sidebar" size={20} />
        <span>{isCollapsed ? 'Abrir o menu' : 'Recolher o menu'}</span>
      </button>
    </nav>
  )
}

interface MenuItemProps {
  option: ToolOption<Mode>
  isCurrent: boolean
  onChoose: (mode: Mode) => void
}

function MenuItem({ option: { value, label, icon }, isCurrent, onChoose }: MenuItemProps) {
  const ref = useRef<HTMLButtonElement>(null)

  // Em telas baixas a lista rola: a ferramenta aberta fica sempre à vista.
  useEffect(() => {
    if (isCurrent) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [isCurrent])

  return (
    <button
      ref={ref}
      type="button"
      className={styles.item}
      aria-current={isCurrent ? 'page' : undefined}
      title={label}
      onClick={() => onChoose(value)}
    >
      <Icon name={icon} size={20} />
      <span>{label}</span>
    </button>
  )
}
