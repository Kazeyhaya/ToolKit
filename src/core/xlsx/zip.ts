/** Escrita de arquivo .zip, o formato por fora de um .xlsx. A compactação é a do próprio navegador. */

export interface ZipEntry {
  path: string
  /** Em partes, para não montar um texto enorme de uma vez. */
  content: Iterable<string>
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value
})

const DEFLATE = 8
/** Nomes e textos em UTF-8. */
const UTF8_FLAG = 0x0800
const VERSION = 20
/** 01/01/1980, a data mais antiga do formato: o mesmo conteúdo gera sempre o mesmo arquivo. */
const FIXED_DATE = 0x0021

export async function writeZip(entries: ZipEntry[]): Promise<Blob> {
  const encoder = new TextEncoder()
  const body: BlobPart[] = []
  const directory: BlobPart[] = []
  let offset = 0
  let directorySize = 0

  for (const { path, content } of entries) {
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let crc = 0xffffffff
    let size = 0
    for (const text of content) {
      const bytes = encoder.encode(text)
      for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
      size += bytes.length
      chunks.push(bytes)
    }
    const packed = await new Response(
      new Blob(chunks).stream().pipeThrough(new CompressionStream('deflate-raw')),
    ).blob()

    const name = encoder.encode(path)
    // Os mesmos campos aparecem antes do conteúdo e no índice do fim.
    const common = fields(
      [2, VERSION], [2, UTF8_FLAG], [2, DEFLATE], [2, 0], [2, FIXED_DATE],
      [4, (crc ^ 0xffffffff) >>> 0], [4, packed.size], [4, size], [2, name.length], [2, 0],
    )
    const local = [fields([4, 0x04034b50]), common, name, packed]
    const listed = [fields([4, 0x02014b50], [2, VERSION]), common, fields([2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name]
    body.push(...local)
    directory.push(...listed)
    offset += sizeOf(local)
    directorySize += sizeOf(listed)
  }

  const end = fields(
    [4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length],
    [4, directorySize], [4, offset], [2, 0],
  )
  return new Blob([...body, ...directory, end])
}

const sizeOf = (parts: (Uint8Array | Blob)[]) =>
  parts.reduce((total, part) => total + (part instanceof Blob ? part.size : part.length), 0)

/** Números em sequência, cada um com a sua quantidade de bytes, do menor para o maior. */
function fields(...values: [bytes: 2 | 4, value: number][]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(values.reduce((total, [bytes]) => total + bytes, 0)))
  let position = 0
  for (const [bytes, value] of values) {
    if (bytes === 2) view.setUint16(position, value, true)
    else view.setUint32(position, value, true)
    position += bytes
  }
  return new Uint8Array(view.buffer)
}
