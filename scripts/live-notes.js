import { Buffer } from 'node:buffer'
import { constants, createCipheriv, createDecipheriv, createPrivateKey, privateDecrypt } from 'node:crypto'
import { publicEncrypt, randomBytes } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'

/**
 * What a live test notes about single questions is locked for the owners: which of them take longest is nobody else's
 * business, and anybody can read the log. Everybody has the key that locks, scripts/live-notes.pem. Only the owners
 * have the one that opens, and it is never in the repository. `npm run which-statement` opens the notes with it.
 *
 * Each run makes a key of its own (AES-256-GCM) and locks that with the owners' (RSA-OAEP).
 */
const HOW = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }
const CIPHER = 'aes-256-gcm'
const [KEY, START, SEAL] = [32, 12, 16]
/** The log holds them in lines of this length. */
const LINE = 200
const MARK = 'locked '

/** @param {string[]} notes @param {string} publicKey @returns {string[]} lines for the log */
export function lock(notes, publicKey) {
  const [key, start] = [randomBytes(KEY), randomBytes(START)]
  const cipher = createCipheriv(CIPHER, key, start, { authTagLength: SEAL })
  const inside = Buffer.concat([cipher.update(gzipSync(JSON.stringify(notes))), cipher.final()])
  const all = Buffer.concat([publicEncrypt({ key: publicKey, ...HOW }, key), start, cipher.getAuthTag(), inside])
  return (all.toString('base64').match(new RegExp(`.{1,${LINE}}`, 'g')) ?? []).map((part) => MARK + part)
}

/** @param {string} log all of it, also as GitHub shows it with a time before each line @param {string} privateKey */
export function unlock(log, privateKey) {
  const parts = [...log.matchAll(new RegExp(`(?:^|\\s)${MARK}([A-Za-z0-9+/=]+)\\s*$`, 'gm'))].map(([, part]) => part)
  const all = Buffer.from(parts.join(''), 'base64')
  const owners = createPrivateKey(privateKey)
  let at = 0
  const take = (/** @type {number} */ length) => all.subarray(at, (at += length))
  const key = privateDecrypt({ key: owners, ...HOW }, take((owners.asymmetricKeyDetails?.modulusLength ?? 0) / 8))
  const cipher = createDecipheriv(CIPHER, key, take(START), { authTagLength: SEAL })
  cipher.setAuthTag(take(SEAL))
  const inside = Buffer.concat([cipher.update(all.subarray(at)), cipher.final()])
  return /** @type {string[]} */ (JSON.parse(gunzipSync(inside).toString()))
}
