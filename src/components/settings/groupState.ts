import { createContext } from 'react'

/** Lembra quais seções o usuário abriu ou fechou em cada ferramenta. */
export interface GroupState {
  /** undefined: o usuário nunca mexeu, vale o padrão da seção. */
  isOpen: (title: string) => boolean | undefined
  setOpen: (title: string, open: boolean) => void
}

export const GroupStateContext = createContext<GroupState>({ isOpen: () => undefined, setOpen: () => {} })
