/*
 * Sinal de rolagem: marca em quais lados do `host` ainda há conteúdo escondido,
 * para o CSS mostrar um degradê na borda. Observa a rolagem e a mudança de tamanho
 * do que rola e do seu conteúdo, então vale tanto para a grade quanto para o editor.
 */

/** Folga para não acender a sombra por causa de um pixel de arredondamento. */
const EDGE = 2

/**
 * Liga a observação e devolve a função que a desliga.
 * - `host`: onde ficam os atributos data-over-* e, no CSS, o degradê.
 * - `scroller`: o elemento que de fato rola (pode ser o próprio host).
 * - `content`: o conteúdo de dentro, cujo tamanho muda (tabela, texto); opcional.
 */
export function watchScrollShadows(host: HTMLElement, scroller: HTMLElement, content?: HTMLElement | null): () => void {
  const update = () => {
    host.toggleAttribute('data-over-left', scroller.scrollLeft > EDGE)
    host.toggleAttribute('data-over-right', scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - EDGE)
    host.toggleAttribute('data-over-top', scroller.scrollTop > EDGE)
    host.toggleAttribute('data-over-bottom', scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - EDGE)
  }

  scroller.addEventListener('scroll', update, { passive: true })
  // O ResizeObserver já chama uma vez ao começar, o que faz a primeira medição.
  const observer = new ResizeObserver(update)
  observer.observe(scroller)
  if (content) observer.observe(content)

  return () => {
    scroller.removeEventListener('scroll', update)
    observer.disconnect()
  }
}
