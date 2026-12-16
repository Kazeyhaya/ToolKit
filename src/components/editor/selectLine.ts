/** Seleciona uma linha (a partir de 1) da área de texto e rola até ela. */
export function selectLine(area: HTMLTextAreaElement, line: number): void {
  const lines = area.value.split('\n')
  const start = lines.slice(0, line - 1).reduce((total, text) => total + text.length + 1, 0)
  const lineHeight = Number.parseFloat(getComputedStyle(area).lineHeight)

  area.focus()
  area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0))
  area.scrollTop = (line - 3) * lineHeight
  area.scrollLeft = 0
}
