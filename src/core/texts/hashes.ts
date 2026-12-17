/*
 * MD5, SHA-1 e SHA-256 de um texto. O navegador só oferece os dois últimos, e só em
 * páginas https; o ToolKit também pode ser aberto por http na rede interna.
 */

const rotateLeft = (value: number, bits: number) => (value << bits) | (value >>> (32 - bits))
const rotateRight = (value: number, bits: number) => (value >>> bits) | (value << (32 - bits))

/** Completa a mensagem até um múltiplo de 64 bytes, com o tamanho em bits no fim. */
function pad(message: Uint8Array, littleEndian: boolean): DataView {
  const size = Math.ceil((message.length + 9) / 64) * 64
  const bytes = new Uint8Array(size)
  bytes.set(message)
  bytes[message.length] = 0x80
  const view = new DataView(bytes.buffer)
  const high = Math.floor(message.length / 2 ** 29)
  const low = (message.length << 3) >>> 0
  view.setUint32(size - 8, littleEndian ? low : high, littleEndian)
  view.setUint32(size - 4, littleEndian ? high : low, littleEndian)
  return view
}

function toHex(words: number[], littleEndian: boolean): string {
  const view = new DataView(new ArrayBuffer(words.length * 4))
  words.forEach((word, i) => view.setInt32(i * 4, word, littleEndian))
  return [...new Uint8Array(view.buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const add = (state: number[], block: number[]) => state.map((value, i) => (value + block[i]) | 0)

/* ---------- MD5 ---------- */

const MD5_SHIFTS = [
  [7, 12, 17, 22],
  [5, 9, 14, 20],
  [4, 11, 16, 23],
  [6, 10, 15, 21],
]
const MD5_CONSTANTS = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0)

export function md5(message: Uint8Array): string {
  const view = pad(message, true)
  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let offset = 0; offset < view.byteLength; offset += 64) {
    let [a, b, c, d] = state
    for (let i = 0; i < 64; i++) {
      const round = i >> 4
      const mixed = [(b & c) | (~b & d), (d & b) | (~d & c), b ^ c ^ d, c ^ (b | ~d)][round]
      const index = [i, 5 * i + 1, 3 * i + 5, 7 * i][round] % 16
      const sum = (a + mixed + MD5_CONSTANTS[i] + view.getInt32(offset + index * 4, true)) | 0
      const next = (b + rotateLeft(sum, MD5_SHIFTS[round][i % 4])) | 0
      ;[a, b, c, d] = [d, next, b, c]
    }
    state = add(state, [a, b, c, d])
  }
  return toHex(state, true)
}

/* ---------- SHA-1 ---------- */

const SHA1_CONSTANTS = [0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xca62c1d6]

export function sha1(message: Uint8Array): string {
  const view = pad(message, false)
  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  for (let offset = 0; offset < view.byteLength; offset += 64) {
    const words = Array.from({ length: 16 }, (_, i) => view.getInt32(offset + i * 4))
    for (let i = 16; i < 80; i++) {
      words.push(rotateLeft(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1))
    }
    let [a, b, c, d, e] = state
    for (let i = 0; i < 80; i++) {
      const round = Math.floor(i / 20)
      const mixed = [(b & c) | (~b & d), b ^ c ^ d, (b & c) | (b & d) | (c & d), b ^ c ^ d][round]
      const next = (rotateLeft(a, 5) + mixed + e + SHA1_CONSTANTS[round] + words[i]) | 0
      ;[a, b, c, d, e] = [next, a, rotateLeft(b, 30), c, d]
    }
    state = add(state, [a, b, c, d, e])
  }
  return toHex(state, false)
}

/* ---------- SHA-256 ---------- */

const PRIMES = Array.from({ length: 312 }, (_, i) => i).filter((number) => {
  for (let i = 2; i * i <= number; i++) if (number % i === 0) return false
  return number > 1
})
/** Os 32 primeiros bits depois da vírgula. */
const fraction = (value: number) => ((value - Math.floor(value)) * 2 ** 32) | 0
const SHA256_CONSTANTS = PRIMES.slice(0, 64).map((prime) => fraction(Math.cbrt(prime)))
const SHA256_START = PRIMES.slice(0, 8).map((prime) => fraction(Math.sqrt(prime)))

export function sha256(message: Uint8Array): string {
  const view = pad(message, false)
  let state = SHA256_START
  for (let offset = 0; offset < view.byteLength; offset += 64) {
    const words = Array.from({ length: 16 }, (_, i) => view.getInt32(offset + i * 4))
    for (let i = 16; i < 64; i++) {
      const [x, y] = [words[i - 15], words[i - 2]]
      const s0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3)
      const s1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10)
      words.push((words[i - 16] + s0 + words[i - 7] + s1) | 0)
    }
    let [a, b, c, d, e, f, g, h] = state
    for (let i = 0; i < 64; i++) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25)
      const first = (h + s1 + ((e & f) ^ (~e & g)) + SHA256_CONSTANTS[i] + words[i]) | 0
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22)
      const second = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0
      ;[a, b, c, d, e, f, g, h] = [(first + second) | 0, a, b, c, (d + first) | 0, e, f, g]
    }
    state = add(state, [a, b, c, d, e, f, g, h])
  }
  return toHex(state, false)
}
