import { useEffect, useRef } from 'react'
import { APP_VERSION } from '../../appVersion'
import type { Mode } from '../../core/types'
import { Icon } from '../ui/Icon'
import styles from './SideMenu.module.css'
import { HELP_OPTION, HOME_OPTION, TOOL_GROUPS, type ToolOption } from './tools'

export const MENU_ID = 'menu'

interface SideMenuProps {
  mode: Mode
  isCollapsed: boolean
  openGroups: Record<string, boolean>
  onModeChange: (mode: Mode) => void
  onCollapse: (isCollapsed: boolean) => void
  onToggleGroup: (group: string, open: boolean) => void
}

/** Guarda quais grupos o usuário fechou, com uma chave que não bate com as seções das ferramentas. */
const groupKey = (title: string) => `menu:${title}`

/**
 * Ferramentas agrupadas por assunto. No celular o mesmo menu vira uma gaveta,
 * aberta pelo botão do cabeçalho; por isso ele é um popover.
 */
export function SideMenu({ mode, isCollapsed, openGroups, onModeChange, onCollapse, onToggleGroup }: SideMenuProps) {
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
        <span className={styles.version}>v{APP_VERSION}</span>
      </p>
      <div className={styles.groups}>
        <div className={styles.home}>
          <MenuItem option={HOME_OPTION} isCurrent={mode === 'home'} onChoose={choose} />
        </div>
        {TOOL_GROUPS.map(({ title, tools }, index) => {
          // Recolhido só com ícones, não há cabeçalho para fechar: a lista fica sempre à vista.
          const isOpen = openGroups[groupKey(title)] !== false
          const showTools = isCollapsed || isOpen
          const listId = `menu-group-${index}`
          return (
            <section key={title} aria-label={title}>
              <h2 className={styles.heading}>
                <button
                  type="button"
                  className={styles.group}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  onClick={() => onToggleGroup(groupKey(title), !isOpen)}
                >
                  <span className={styles.chevron}>
                    <Icon name="chevron" size={16} />
                  </span>
                  <span>{title}</span>
                </button>
              </h2>
              {showTools && (
                <ul id={listId}>
                  {tools.map((tool) => (
                    <li key={tool.value}>
                      <MenuItem option={tool} isCurrent={tool.value === mode} onChoose={choose} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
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
