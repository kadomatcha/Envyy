// tools-resize.js

import sharp from 'sharp'
import { sendText, getBuff, react, botInfo } from '#helper'

/**
 * hitung resize (fit, maintain ratio)
 */
const resizeCalc = (width, height, maxW = 100, maxH = maxW) => {
  width = Number(width)
  height = Number(height)
  maxW = Number(maxW)
  maxH = Number(maxH)

  if (!width || !height) return { width: 0, height: 0 }

  const ratio = Math.min(maxW / width, maxH / height)

  return {
    width: Math.round(width * ratio),
    height: Math.round(height * ratio)
  }
}

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, q, jid, sock, text }) {
  const args = (text || '').trim().split(/\s+/)
  const maxW = Number(args[0])
  const maxH = Number(args[1] || args[0])

  if (!maxW)
    return sendText(sock, jid, 'contoh: rz 400 400', m)

  const target = q || m
  const msg = target.message

  const isImage = msg?.imageMessage
  const isSticker = msg?.stickerMessage

  if (!isImage && !isSticker)
    return sendText(sock, jid, 'reply/kirim gambar atau stiker dengan caption rz 400 400', m)

  try {
    await react(sock, m, '🕒')

    const buffer = await getBuff(target)
    if (!buffer) throw new Error('gagal ambil media')

    const meta = await sharp(buffer).metadata()
    const { width, height } = resizeCalc(meta.width, meta.height, maxW, maxH)

    const output = await sharp(buffer)
      .resize(width, height)
      .toBuffer()

    await sock.sendMessage(
      jid,
      {
        image: output,
        caption: `📐 resized\n🖼 ${meta.width}x${meta.height} → ${width}x${height}`
      },
      { quoted: m }
    )

    await react(sock, m, '✅')

  } catch (e) {
    console.error(e)
    await react(sock, m, '❌')
    await sendText(sock, jid, `❌ Gagal: ${e.message}`, m)
  }
}

handler.pluginName = 'tools resize'
handler.description = 'Resize gambar/stiker (rz 400 400)'
handler.command = ['rz', 'resize']
handler.category = ['tools']

handler.meta = {
  fileName: 'tools-resize.js',
  version: '1.0.0',
  author: 'Kado'
}

export default handler