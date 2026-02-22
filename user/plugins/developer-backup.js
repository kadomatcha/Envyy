import fs from 'fs'
import path from 'path'
import archiver from 'archiver'
import { sendText, userManager, textOnlyMessage, botInfo } from '#helper'
const skrg = Date.now()
const ROOT = process.cwd()
const TMP_DIR = path.join(ROOT, 'tmp')
const ZIP_NAME = `${botInfo.sdn}-${skrg}.zip`
const ZIP_PATH = path.join(TMP_DIR, ZIP_NAME)

const files = [
  'LICENSE',
  'README.md',
  'index.js',
  'launcher.js',
  'package.json',
  'package-lock.json'
]

const dirs = [
  'system',
  'user'
]

async function makeBackup() {
  if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR)
  if (fs.existsSync(ZIP_PATH)) fs.unlinkSync(ZIP_PATH)

  const output = fs.createWriteStream(ZIP_PATH)
  const archive = archiver('zip', { zlib: { level: 9 } })

  archive.pipe(output)

  for (const file of files) {
    const p = path.join(ROOT, file)
    if (fs.existsSync(p)) archive.file(p, { name: file })
  }

  for (const dir of dirs) {
    const p = path.join(ROOT, dir)
    if (fs.existsSync(p)) archive.directory(p, dir)
  }

  await archive.finalize()

  return new Promise((resolve, reject) => {
    output.on('close', () => resolve(ZIP_PATH))
    archive.on('error', reject)
  })
}

/**
 * @param {import('../types/plugin.js').HandlerParams} params
 */
async function handler({ sock, m, q, text, jid }) {
  if (!userManager.trustedJids.has(m.senderId)) return
  if (!textOnlyMessage(m)) return
  if (q || text) return

  try {
    const zip = await makeBackup()
    const fileBuffer = fs.readFileSync(zip)

    // kirim backup ke private chat
    await sock.sendMessage(m.senderId, {
      document: fileBuffer,
      fileName: ZIP_NAME,
      mimetype: 'application/zip'
    })

    await sock.sendMessage(m.senderId, {
      text: 'ini backup nya yaa dev, semangat ngembangin scriptnya! ✨'
    })

    if (jid !== m.senderId) {
      await sendText(sock, jid, '*Sukses kak! backup telah dikirim di private chat!*', m)
    }

    // 🔥 HAPUS FILE ZIP
    if (fs.existsSync(ZIP_PATH)) {
      fs.unlinkSync(ZIP_PATH)
    }

    // 🔥 HAPUS FOLDER TMP
    if (fs.existsSync(TMP_DIR)) {
      fs.rmSync(TMP_DIR, { recursive: true, force: true })
    }

  } catch (e) {
    await sendText(sock, jid, e.message, m)
  }
}

handler.pluginName = 'backup'
handler.description = 'backup project ke zip'
handler.command = ['backup']
handler.category = ['developer']

handler.meta = {
  fileName: 'developer-backup.js',
  version: '1.1',
  author: botInfo.an
}

export default handler