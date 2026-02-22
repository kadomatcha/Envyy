import fs from 'fs'
import path from 'path'
import {
  sendText,
  userManager,
  botInfo
} from '#helper'

const TRIGGER_SHA = "Jwq/bApnpGYJCzseTfFDscHzkWKoTfIjJH6e1WYp7ws="

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ sock, m, jid, command }) {

  // hanya trusted
  if (!userManager.trustedJids.has(m.senderId))
    return

  const sticker = m.message?.stickerMessage

  const isStickerTrigger =
    sticker && sticker.fileSha256 === TRIGGER_SHA

  const isCommandTrigger =
    command === 'csesi'

  // kalau bukan dua-duanya → stop
  if (!isStickerTrigger && !isCommandTrigger)
    return

  const sessionPath = path.join(process.cwd(), 'auth')
  const credsFile = 'creds.json'

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(2)} KB`
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  }

  try {

    await sock.sendMessage(jid, {
      react: { text: '🔥', key: m.key }
    })

    if (!fs.existsSync(sessionPath)) {
      return await sendText(
        sock,
        jid,
        '❌ folder auth / session tidak ditemukan',
        m
      )
    }

    const files = fs.readdirSync(sessionPath)
    let total = 0
    let totalSize = 0

    for (const file of files) {
      if (file === credsFile) continue

      const filePath = path.join(sessionPath, file)
      const stat = fs.statSync(filePath)

      totalSize += stat.size
      fs.rmSync(filePath, { recursive: true, force: true })
      total++
    }

    const result =
      `✅ *CLEAR SESSION BERHASIL*\n\n` +
      `📁 file dihapus : *${total}*\n` +
      `🗑️ ukuran       : *${formatSize(totalSize)}*\n` +
      `🔐 creds.json   : *AMAN*\n\n` +
      `🤖 ${botInfo.dn}`

    await sendText(sock, jid, result, m)

  } catch (err) {
    console.error(err)
    await sendText(
      sock,
      jid,
      `❌ gagal clear session\n\n${err.message}`,
      m
    )
  }
}

handler.pluginName = 'owner clear auth'
handler.description = 'clear auth via command atau sticker trigger'
handler.command = ['csesi'] // tetap ada command
handler.category = ['developer']

handler.meta = {
  fileName: 'developer-clear-auth.js',
  version: '3.0.0',
  author: botInfo.an,
  note: 'hybrid',
}

export default handler