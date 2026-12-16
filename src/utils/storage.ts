/** Acesso ao localStorage que não falha quando o navegador o bloqueia. */

export function readStorage(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

export function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Sem armazenamento, o sistema funciona e só não lembra as preferências.
  }
}
