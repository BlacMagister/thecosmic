import { writeFile, rm } from 'node:fs/promises'
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto'

const file = 'public/welcome.json'
await rm(file, {force:true})
const password = process.env.COSMIC_PASSWORD
if (!password || password.length < 16) {
  console.warn('COSMIC_PASSWORD belum siap. Hanya halaman terkunci yang diterbitkan.')
} else {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = pbkdf2Sync(password, salt, 600000, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const message = process.env.COSMIC_MESSAGE || 'Selamat datang di semestamu.'
  const data = Buffer.concat([cipher.update(message,'utf8'), cipher.final(), cipher.getAuthTag()])
  await writeFile(file, JSON.stringify([salt,iv,data].map(b => b.toString('base64'))))
}
