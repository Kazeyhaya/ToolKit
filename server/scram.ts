import { createHash, createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Senha por SCRAM-SHA-256, o padrão do PostgreSQL a partir da versão 14 (RFC 5802 e 7677).
 * A senha não passa pela rede: só a prova de que o serviço a conhece.
 */

const hmac = (key: Buffer, text: string) => createHmac('sha256', key).update(text).digest()
const sha256 = (data: Buffer) => createHash('sha256').update(data).digest()

export class ScramClient {
  private readonly password: string
  private readonly nonce: string
  private readonly firstBare: string
  private serverSignature: Buffer | null = null

  /** O PostgreSQL ignora o usuário daqui e usa o da conexão: por isso vai vazio. */
  constructor(password: string, nonce = randomBytes(18).toString('base64'), user = '') {
    this.password = password
    this.nonce = nonce
    this.firstBare = `n=${user},r=${nonce}`
  }

  /** "n,," diz que não há ligação com o canal TLS. */
  first(): string {
    return `n,,${this.firstBare}`
  }

  final(serverFirst: string): string {
    const fields = new Map(serverFirst.split(',').map((field) => [field[0], field.slice(2)]))
    const nonce = fields.get('r') ?? ''
    const salt = Buffer.from(fields.get('s') ?? '', 'base64')
    const iterations = Number(fields.get('i'))
    if (!nonce.startsWith(this.nonce) || !salt.length || !Number.isInteger(iterations) || iterations < 1) {
      throw new Error('O banco respondeu a senha de um jeito inesperado')
    }

    const salted = pbkdf2Sync(this.password, salt, iterations, 32, 'sha256')
    const clientKey = hmac(salted, 'Client Key')
    const withoutProof = `c=biws,r=${nonce}`
    const auth = `${this.firstBare},${serverFirst},${withoutProof}`
    const signature = hmac(sha256(clientKey), auth)
    const proof = clientKey.map((byte, index) => byte ^ signature[index])
    this.serverSignature = hmac(hmac(salted, 'Server Key'), auth)
    return `${withoutProof},p=${Buffer.from(proof).toString('base64')}`
  }

  /** Confere que quem respondeu é mesmo o banco, que também conhece a senha. */
  verify(serverFinal: string): void {
    const signature = Buffer.from(/(?:^|,)v=([^,]+)/.exec(serverFinal)?.[1] ?? '', 'base64')
    const expected = this.serverSignature
    if (!expected || signature.length !== expected.length || !timingSafeEqual(signature, expected)) {
      throw new Error('O banco não comprovou a senha')
    }
  }
}
