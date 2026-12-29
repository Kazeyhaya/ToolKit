import dosprinter from './icons/dosprinter.png'
import icompany from './icons/icompany.png'
import icompanyfl from './icons/icompanyfl.png'
import nfedanfe from './icons/nfedanfe.png'
import nfemonitor from './icons/nfemonitor.png'
import wcompany from './icons/wcompany.png'
import wponto from './icons/wponto.png'
import wreges from './icons/wreges.png'
import wticket from './icons/wticket.png'
import xpdv from './icons/xpdv.png'
import xport from './icons/xport.png'

/**
 * Ícone de cada sistema, pelo nome da planilha em minúsculas, só com letras e números.
 * Para incluir outro, ponha o PNG de 128px na pasta icons e acrescente aqui.
 */
const ICONS: Record<string, string> = {
  dosprinter,
  icompany,
  icompanyfl,
  icompanyflipdv: icompanyfl,
  ipdv: icompanyfl,
  nfedanfe,
  nfemonitor,
  wcompany,
  // wCompany e wCompany 3G usam o mesmo logo.
  wcompany3g: wcompany,
  wponto,
  wreges,
  // Logo provisório do wTicket (WhatsApp).
  wticket,
  xpdv,
  // xPDV Lite e xPDV Server usam o mesmo logo.
  xpdvlite: xpdv,
  xpdvserver: xpdv,
  xport,
}

export const findSystemIcon = (name: string): string | undefined => ICONS[name.toLowerCase().replace(/[^a-z\d]/g, '')]

/** Sem ícone, as iniciais: "wCompany Nuvem" vira WN, e "xBoleto", XB. */
export function initialsOf(name: string): string {
  const spaced = name.split(/[^\p{L}\d]+/u).filter(Boolean)
  if (spaced.length > 1) return (spaced[0][0] + spaced[1][0]).toUpperCase()
  // Sem espaço, a segunda letra é a próxima maiúscula: NFeDANFE vira NF.
  return (name[0] + (/\p{Lu}/u.exec(name.slice(1))?.[0] ?? '')).toUpperCase()
}
